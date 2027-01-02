import { SO_NO_STORAGE_KEY } from '../modules/dataReaders';
import { ensureFirebase, type FirebaseCompatDocRef, type SharedUser } from './sharedAuth';
import { clearWindowTimer, isBrowserOffline, isPermissionDeniedError } from './syncHelpers';

/**
 * Đồng bộ dữ liệu Sổ nợ đặt hộ lên Firebase Firestore cùng dự án với Sổ chi tiêu.
 * Lưu tại: users/{uid}/book/debt_book
 * (Không xung đột với Sổ chi tiêu vì Sổ chi tiêu chỉ đọc các doc id: cfg, e*, nYYYY)
 */
const DEBT_DOC_ID = 'debt_book';
const UID_STORAGE_KEY = `${SO_NO_STORAGE_KEY}_uid`;
const BACKUP_STORAGE_KEY = `${SO_NO_STORAGE_KEY}_bak`;

export type SyncState = 'out' | 'conn' | 'syncing' | 'ok' | 'offline' | 'err' | 'ro';

export interface SoNoPayload {
  people: string[];
  tx: unknown[];
  drafts: unknown[];
  bank: string;
  acc: string;
  owner: string;
}

interface RemoteSoNoDoc extends SoNoPayload {
  v: number;
  updatedAt: number;
}

function emptyPayload(): SoNoPayload {
  return {
    people: [],
    tx: [],
    drafts: [],
    bank: '',
    acc: '',
    owner: '',
  };
}

function normalizePayload(raw: unknown): SoNoPayload {
  if (!raw || typeof raw !== 'object') return emptyPayload();
  const obj = raw as Partial<SoNoPayload>;
  return {
    people: Array.isArray(obj.people) ? obj.people.map((p) => String(p)) : [],
    tx: Array.isArray(obj.tx) ? obj.tx : [],
    drafts: Array.isArray(obj.drafts) ? obj.drafts : [],
    bank: typeof obj.bank === 'string' ? obj.bank : '',
    acc: typeof obj.acc === 'string' ? obj.acc : '',
    owner: typeof obj.owner === 'string' ? obj.owner : '',
  };
}

function hasAnyData(p: SoNoPayload): boolean {
  return (
    p.people.length > 0 ||
    p.tx.length > 0 ||
    p.drafts.length > 0 ||
    Boolean(p.bank || p.acc || p.owner)
  );
}

function canonicalOf(p: SoNoPayload): string {
  return JSON.stringify(normalizePayload(p));
}

function readLocalPayload(): SoNoPayload {
  try {
    const raw = localStorage.getItem(SO_NO_STORAGE_KEY);
    if (!raw) return emptyPayload();
    return normalizePayload(JSON.parse(raw));
  } catch {
    return emptyPayload();
  }
}

function writeLocalPayload(p: SoNoPayload): void {
  try {
    localStorage.setItem(SO_NO_STORAGE_KEY, JSON.stringify(p));
  } catch {
    // Ignore storage quota errors
  }
}

export interface SoNoSyncCallbacks {
  onStatusChange: (status: SyncState) => void;
  onRemoteApplied: () => void;
}

class SoNoSyncController {
  private docRef: FirebaseCompatDocRef | null = null;
  private unsub: (() => void) | null = null;
  private ready = false;
  private flushing = false;
  private dirty = false;
  private restoring = false;
  private pendingJson: string | null = null;
  private lastSyncedCanonical = '';
  private flushTimer: number | null = null;
  private retryTimer: number | null = null;
  private callbacks: SoNoSyncCallbacks | null = null;

  private setStatus(next: SyncState) {
    this.callbacks?.onStatusChange(next);
  }

  public detach(): void {
    this.flushTimer = clearWindowTimer(this.flushTimer);
    this.retryTimer = clearWindowTimer(this.retryTimer);
    if (this.unsub) {
      this.unsub();
      this.unsub = null;
    }
    this.docRef = null;
    this.ready = false;
    this.flushing = false;
    this.dirty = false;
    this.pendingJson = null;
    this.lastSyncedCanonical = '';
    this.setStatus('out');
  }

  public async attach(user: SharedUser | null, callbacks: SoNoSyncCallbacks): Promise<void> {
    this.callbacks = callbacks;
    this.detach();

    if (!user) {
      this.setStatus('out');
      return;
    }

    // Nếu dữ liệu trên máy thuộc tài khoản khác, sao lưu tạm và xóa để tránh lẫn giữa 2 tài khoản
    try {
      const prevUid = localStorage.getItem(UID_STORAGE_KEY);
      if (prevUid && prevUid !== user.uid) {
        const curRaw = localStorage.getItem(SO_NO_STORAGE_KEY);
        if (curRaw) {
          localStorage.setItem(BACKUP_STORAGE_KEY, curRaw);
        }
        localStorage.removeItem(SO_NO_STORAGE_KEY);
        callbacks.onRemoteApplied();
      }
      localStorage.setItem(UID_STORAGE_KEY, user.uid);
    } catch {
      // Ignore storage access errors
    }

    this.setStatus(isBrowserOffline() ? 'offline' : 'conn');

    try {
      const fb = await ensureFirebase();
      const db = fb.firestore();
      const ref = db.collection(`users/${user.uid}/book`).doc(DEBT_DOC_ID);
      this.docRef = ref;

      this.unsub = ref.onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          if (this.docRef !== ref) return;
          this.handleSnapshot(snap);
        },
        (err) => {
          if (this.docRef !== ref) return;
          if (isPermissionDeniedError(err)) {
            this.docRef = null;
            this.dirty = false;
            this.setStatus('ro');
            return;
          }
          this.setStatus(isBrowserOffline() ? 'offline' : 'err');
        },
      );
    } catch {
      this.setStatus('err');
    }
  }

  private handleSnapshot(snap: {
    exists: boolean;
    metadata: { fromCache: boolean; hasPendingWrites: boolean };
    data: () => Record<string, unknown> | undefined;
  }): void {
    const localPayload = readLocalPayload();
    const localCanonical = canonicalOf(localPayload);

    // Đang ép đẩy bản khôi phục JSON lên Firebase -> không cho snapshot cũ ghi đè lại
    if (this.restoring) {
      return;
    }

    if (!this.ready) {
      if (snap.metadata.fromCache) {
        this.setStatus(isBrowserOffline() ? 'offline' : 'conn');
        return;
      }

      if (!snap.exists) {
        this.ready = true;
        if (hasAnyData(localPayload)) {
          this.lastSyncedCanonical = '';
          this.dirty = true;
          this.pendingJson = localCanonical;
          this.scheduleFlush(250);
        } else {
          this.lastSyncedCanonical = localCanonical;
          this.setStatus('ok');
        }
        return;
      }

      const remote = normalizePayload(snap.data());
      const remoteCanonical = canonicalOf(remote);
      this.ready = true;

      if (!hasAnyData(remote) && hasAnyData(localPayload)) {
        // Cloud đang trống nhưng máy có dữ liệu -> đẩy dữ liệu máy lên Firebase
        this.lastSyncedCanonical = remoteCanonical;
        this.dirty = true;
        this.pendingJson = localCanonical;
        this.scheduleFlush(250);
        return;
      }

      if (remoteCanonical !== localCanonical) {
        try {
          if (hasAnyData(localPayload)) {
            localStorage.setItem(BACKUP_STORAGE_KEY, JSON.stringify(localPayload));
          }
        } catch {
          // Ignore backup error
        }
        this.lastSyncedCanonical = remoteCanonical;
        writeLocalPayload(remote);
        this.setStatus('ok');
        this.callbacks?.onRemoteApplied();
      } else {
        this.lastSyncedCanonical = remoteCanonical;
        this.setStatus('ok');
      }
      return;
    }

    // Bỏ qua echo khi đang ghi cục bộ
    if (snap.metadata.hasPendingWrites || this.flushing || this.dirty) {
      return;
    }

    if (!snap.exists) return;

    const remote = normalizePayload(snap.data());
    const remoteCanonical = canonicalOf(remote);
    if (remoteCanonical !== localCanonical && remoteCanonical !== this.lastSyncedCanonical) {
      this.lastSyncedCanonical = remoteCanonical;
      writeLocalPayload(remote);
      this.setStatus('ok');
      this.callbacks?.onRemoteApplied();
    } else if (remoteCanonical === localCanonical) {
      this.lastSyncedCanonical = remoteCanonical;
      this.setStatus('ok');
    }
  }

  public notifyLocalWrite(rawJson: string): void {
    if (!this.docRef || !this.ready) return;

    let normalized: SoNoPayload;
    try {
      normalized = normalizePayload(JSON.parse(rawJson));
    } catch {
      return;
    }

    const canonical = canonicalOf(normalized);
    if (canonical === this.lastSyncedCanonical) return;

    this.pendingJson = canonical;
    this.dirty = true;

    if (isBrowserOffline()) {
      this.setStatus('offline');
      return;
    }

    this.scheduleFlush(550);
  }

  /**
   * Ép ghi bản sao lưu Sổ nợ vừa khôi phục lên Firebase ngay lập tức (kể cả khi snapshot chưa kịp ready)
   * và chờ hoàn tất trước khi reload iframe.
   */
  public async forcePushRestore(user: SharedUser | null, rawPayload: unknown): Promise<void> {
    const normalized = normalizePayload(rawPayload);
    const canonical = canonicalOf(normalized);

    this.flushTimer = clearWindowTimer(this.flushTimer);

    this.restoring = true;
    this.dirty = true;
    this.pendingJson = canonical;
    this.lastSyncedCanonical = canonical;
    writeLocalPayload(normalized);

    if (!user) {
      this.restoring = false;
      this.dirty = false;
      return;
    }

    this.setStatus('syncing');
    try {
      const fb = await ensureFirebase();
      const db = fb.firestore();
      const ref = this.docRef || db.collection(`users/${user.uid}/book`).doc(DEBT_DOC_ID);
      const docBody: RemoteSoNoDoc = {
        v: 1,
        updatedAt: Date.now(),
        ...normalized,
      };
      await ref.set(docBody as unknown as Record<string, unknown>);
      this.dirty = false;
      this.ready = true;
      this.setStatus('ok');
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        this.dirty = false;
        this.setStatus('ro');
      } else {
        this.dirty = true;
        this.setStatus(isBrowserOffline() ? 'offline' : 'err');
      }
      throw err;
    } finally {
      this.restoring = false;
    }
  }

  public handleOnline(): void {
    if (!this.docRef || !this.ready) return;
    if (this.dirty) {
      this.scheduleFlush(300);
    } else {
      this.setStatus('ok');
    }
  }

  public handleOffline(): void {
    if (!this.docRef) return;
    this.setStatus('offline');
  }

  private scheduleFlush(delayMs: number): void {
    this.flushTimer = clearWindowTimer(this.flushTimer);
    this.setStatus('syncing');
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, delayMs);
  }

  private async flush(): Promise<void> {
    if (this.flushing || !this.docRef || !this.ready || !this.dirty) return;
    if (isBrowserOffline()) {
      this.setStatus('offline');
      return;
    }

    this.flushing = true;
    this.setStatus('syncing');

    try {
      while (this.dirty && this.docRef) {
        this.dirty = false;
        const json = this.pendingJson || canonicalOf(readLocalPayload());
        const payload = normalizePayload(JSON.parse(json));
        const docBody: RemoteSoNoDoc = {
          v: 1,
          updatedAt: Date.now(),
          ...payload,
        };
        await this.docRef.set(docBody as unknown as Record<string, unknown>);
        this.lastSyncedCanonical = json;
      }
      this.flushing = false;
      this.setStatus('ok');
    } catch (err) {
      this.flushing = false;
      if (isPermissionDeniedError(err)) {
        this.docRef = null;
        this.dirty = false;
        this.setStatus('ro');
        return;
      }
      this.dirty = true;
      this.setStatus(isBrowserOffline() ? 'offline' : 'err');
      this.retryTimer = clearWindowTimer(this.retryTimer);
      this.retryTimer = window.setTimeout(() => {
        this.retryTimer = null;
        if (this.dirty && this.docRef) void this.flush();
      }, 6000);
    }
  }
}

export const soNoSync = new SoNoSyncController();
