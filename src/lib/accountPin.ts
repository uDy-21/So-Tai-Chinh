import { ensureFirebase, type FirebaseCompatDocRef, type SharedUser } from './sharedAuth';

/**
 * Lưu trữ và đồng bộ mã PIN bảo vệ dùng chung cho tài khoản:
 * - Firestore: `users/{uid}/book/security_pin` (độc lập với Sổ chi tiêu, Sổ nợ, Lịch & Việc)
 * - localStorage: `stc_security_pin_{uid}` (chỉ lưu bản băm PBKDF2 kèm salt ngẫu nhiên, KHÔNG BAO GIỜ lưu mã PIN gốc)
 */
const PIN_DOC_ID = 'security_pin';
const PIN_STORAGE_PREFIX = 'stc_security_pin_';
const PIN_ATTEMPT_PREFIX = 'stc_pin_attempts_';

const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const DERIVED_KEY_BITS = 256;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;

export const MIN_PIN_LENGTH = 4;
export const MAX_PIN_LENGTH = 6;

export interface StoredPinRecord {
  version: 1;
  salt: string;
  hash: string;
  length: number;
  iterations: number;
  updatedAt: number;
}

interface RemotePinDoc {
  version?: number;
  disabled?: boolean;
  salt?: string;
  hash?: string;
  length?: number;
  iterations?: number;
  updatedAt?: number;
}

interface PinAttemptState {
  count: number;
  lockedUntil: number;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim().toLowerCase();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-f]+$/.test(clean)) {
    return new Uint8Array(new ArrayBuffer(0));
  }
  const buffer = new ArrayBuffer(clean.length / 2);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  if (left.length !== right.length || left.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return diff === 0;
}

function requireSubtleCrypto(): SubtleCrypto {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('Trình duyệt không hỗ trợ mã hóa an toàn để tạo mã PIN.');
  }
  return crypto.subtle;
}

async function derivePinHash(pin: string, saltHex: string, iterations: number): Promise<string> {
  const subtle = requireSubtleCrypto();
  const salt = hexToBytes(saltHex);
  if (salt.length < 8) {
    throw new Error('Dữ liệu mã PIN không hợp lệ.');
  }
  const encoded = new TextEncoder().encode(pin);
  const keyMaterial = await subtle.importKey('raw', encoded, 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    DERIVED_KEY_BITS,
  );
  return bytesToHex(new Uint8Array(bits));
}

export function sanitizePinInput(value: string, maxLen = MAX_PIN_LENGTH): string {
  return value.replace(/\D/g, '').slice(0, maxLen);
}

export function validatePinFormat(pin: string): { ok: boolean; error?: string } {
  if (!/^\d+$/.test(pin)) {
    return { ok: false, error: 'Mã PIN chỉ được gồm chữ số (0–9).' };
  }
  if (pin.length < MIN_PIN_LENGTH || pin.length > MAX_PIN_LENGTH) {
    return {
      ok: false,
      error: `Mã PIN phải gồm ${MIN_PIN_LENGTH}–${MAX_PIN_LENGTH} chữ số.`,
    };
  }
  return { ok: true };
}

export async function createPinRecord(pin: string): Promise<StoredPinRecord> {
  const check = validatePinFormat(pin);
  if (!check.ok) throw new Error(check.error);

  const saltBytes = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const hash = await derivePinHash(pin, salt, PBKDF2_ITERATIONS);

  return {
    version: 1,
    salt,
    hash,
    length: pin.length,
    iterations: PBKDF2_ITERATIONS,
    updatedAt: Date.now(),
  };
}

export async function verifyPinAgainstRecord(
  pin: string,
  record: StoredPinRecord | null,
): Promise<boolean> {
  if (!record || !/^\d+$/.test(pin)) return false;
  if (!record.salt || !record.hash) return false;
  const iterations =
    Number.isFinite(record.iterations) && record.iterations >= 10_000
      ? Math.min(record.iterations, 500_000)
      : PBKDF2_ITERATIONS;
  const candidate = await derivePinHash(pin, record.salt, iterations);
  return timingSafeEqualHex(candidate, record.hash);
}

function normalizeRemotePinDoc(raw: unknown): StoredPinRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const doc = raw as RemotePinDoc;
  if (doc.disabled === true) return null;
  if (
    typeof doc.salt !== 'string' ||
    typeof doc.hash !== 'string' ||
    !doc.salt ||
    !doc.hash ||
    typeof doc.length !== 'number' ||
    doc.length < MIN_PIN_LENGTH ||
    doc.length > MAX_PIN_LENGTH
  ) {
    return null;
  }
  const iterations =
    typeof doc.iterations === 'number' && Number.isFinite(doc.iterations) && doc.iterations >= 10_000
      ? Math.min(Math.floor(doc.iterations), 500_000)
      : PBKDF2_ITERATIONS;
  return {
    version: 1,
    salt: doc.salt,
    hash: doc.hash,
    length: Math.floor(doc.length),
    iterations,
    updatedAt: typeof doc.updatedAt === 'number' ? doc.updatedAt : 0,
  };
}

function pinStorageKey(uid: string): string {
  return `${PIN_STORAGE_PREFIX}${uid}`;
}

export function readLocalPinRecord(uid: string): StoredPinRecord | null {
  if (!uid) return null;
  try {
    const raw = localStorage.getItem(pinStorageKey(uid));
    if (!raw) return null;
    return normalizeRemotePinDoc(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalPinRecord(uid: string, record: StoredPinRecord | null): void {
  if (!uid) return;
  try {
    if (record) {
      localStorage.setItem(pinStorageKey(uid), JSON.stringify(record));
    } else {
      localStorage.removeItem(pinStorageKey(uid));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function attemptKey(uid: string): string {
  return `${PIN_ATTEMPT_PREFIX}${uid}`;
}

function readAttemptState(uid: string): PinAttemptState {
  if (!uid) return { count: 0, lockedUntil: 0 };
  try {
    const raw = sessionStorage.getItem(attemptKey(uid));
    if (!raw) return { count: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as Partial<PinAttemptState>;
    return {
      count: typeof parsed.count === 'number' ? Math.max(0, parsed.count) : 0,
      lockedUntil: typeof parsed.lockedUntil === 'number' ? Math.max(0, parsed.lockedUntil) : 0,
    };
  } catch {
    return { count: 0, lockedUntil: 0 };
  }
}

function writeAttemptState(uid: string, state: PinAttemptState): void {
  if (!uid) return;
  try {
    sessionStorage.setItem(attemptKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function getPinCooldownSeconds(uid: string): number {
  const state = readAttemptState(uid);
  const remaining = state.lockedUntil - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}

export function recordFailedPinAttempt(uid: string): {
  remainingTries: number;
  cooldownSeconds: number;
} {
  const current = readAttemptState(uid);
  const now = Date.now();
  const baseCount = current.lockedUntil > 0 && current.lockedUntil <= now ? 0 : current.count;
  const nextCount = baseCount + 1;
  if (nextCount >= MAX_FAILED_ATTEMPTS) {
    writeAttemptState(uid, { count: 0, lockedUntil: now + LOCKOUT_DURATION_MS });
    return { remainingTries: 0, cooldownSeconds: Math.ceil(LOCKOUT_DURATION_MS / 1000) };
  }
  writeAttemptState(uid, { count: nextCount, lockedUntil: 0 });
  return { remainingTries: MAX_FAILED_ATTEMPTS - nextCount, cooldownSeconds: 0 };
}

export function resetPinAttempts(uid: string): void {
  if (!uid) return;
  try {
    sessionStorage.removeItem(attemptKey(uid));
  } catch {
    // Ignore storage errors
  }
}

class AccountPinSyncController {
  private docRef: FirebaseCompatDocRef | null = null;
  private unsub: (() => void) | null = null;
  private activeUid: string | null = null;
  private ready = false;

  public detach(): void {
    if (this.unsub) {
      this.unsub();
      this.unsub = null;
    }
    this.docRef = null;
    this.activeUid = null;
    this.ready = false;
  }

  public async attach(
    user: SharedUser | null,
    onChange: (record: StoredPinRecord | null, ready: boolean) => void,
  ): Promise<void> {
    this.detach();

    if (!user) {
      onChange(null, true);
      return;
    }

    const uid = user.uid;
    this.activeUid = uid;
    const localRecord = readLocalPinRecord(uid);
    onChange(localRecord, false);

    try {
      const fb = await ensureFirebase();
      if (this.activeUid !== uid) return;
      const db = fb.firestore();
      const ref = db.collection(`users/${uid}/book`).doc(PIN_DOC_ID);
      this.docRef = ref;

      this.unsub = ref.onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          if (this.docRef !== ref || this.activeUid !== uid) return;
          if (!this.ready && snap.metadata.fromCache) {
            return;
          }

          if (!snap.exists) {
            this.ready = true;
            const currentLocal = readLocalPinRecord(uid);
            // Không tự đẩy ngược nếu user chưa từng lưu hoặc đã xóa ở nơi khác
            if (currentLocal) {
              writeLocalPinRecord(uid, null);
            }
            onChange(null, true);
            return;
          }

          if (snap.metadata.hasPendingWrites) return;

          this.ready = true;
          const remoteRecord = normalizeRemotePinDoc(snap.data());
          writeLocalPinRecord(uid, remoteRecord);
          onChange(remoteRecord, true);
        },
        () => {
          if (this.activeUid !== uid) return;
          this.ready = true;
          onChange(readLocalPinRecord(uid), true);
        },
      );
    } catch {
      if (this.activeUid === uid) {
        this.ready = true;
        onChange(localRecord, true);
      }
    }
  }

  public async savePinRecord(user: SharedUser, record: StoredPinRecord): Promise<void> {
    const fb = await ensureFirebase();
    const db = fb.firestore();
    const ref = this.docRef || db.collection(`users/${user.uid}/book`).doc(PIN_DOC_ID);
    await ref.set(record as unknown as Record<string, unknown>);
    writeLocalPinRecord(user.uid, record);
  }

  public async removePinRecord(user: SharedUser): Promise<void> {
    const fb = await ensureFirebase();
    const db = fb.firestore();
    const ref = this.docRef || db.collection(`users/${user.uid}/book`).doc(PIN_DOC_ID);
    await ref.set({
      version: 1,
      disabled: true,
      updatedAt: Date.now(),
    });
    writeLocalPinRecord(user.uid, null);
    resetPinAttempts(user.uid);
  }
}

export const accountPinSync = new AccountPinSyncController();
