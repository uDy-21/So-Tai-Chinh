/**
 * Xác thực dùng chung cho toàn bộ workspace (các nhánh dùng chung 1 phiên Firebase Auth).
 * - Tài khoản mới: đăng ký bằng Email thật + Username + Mật khẩu.
 * - Tài khoản cũ: vẫn đăng nhập được bằng Username cũ (`@bcdkt-6b7a8.firebaseapp.com`)
 *   và có thể gắn thêm Email thật để dùng chức năng Quên mật khẩu.
 */

const FALLBACK_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCT8ZwIWKe50cgh_dKhx5KKHUVu6HmrNvk',
  authDomain: 'bcdkt-6b7a8.firebaseapp.com',
  projectId: 'bcdkt-6b7a8',
  storageBucket: 'bcdkt-6b7a8.firebasestorage.app',
  messagingSenderId: '849117260269',
  appId: '1:849117260269:web:9e39af5cf7c9161c245fe4',
  measurementId: 'G-ZY15T3YGH1',
};

export function getFirebaseConfig() {
  return (typeof window !== 'undefined' && window.FIREBASE_CONFIG) || FALLBACK_FIREBASE_CONFIG;
}

export const FIREBASE_CONFIG = getFirebaseConfig();

const USERNAME_EMAIL_DOMAIN = FIREBASE_CONFIG.authDomain || 'bcdkt-6b7a8.firebaseapp.com';
const FB_SDK_VERSION = '10.12.2';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-z0-9_]{3,20}$/;

export interface SharedUser {
  uid: string;
  email: string | null;
  username: string;
  displayName?: string | null;
  isLegacyEmail: boolean;
}

interface FirebaseCompatAuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  delete: () => Promise<void>;
  reauthenticateWithCredential: (credential: unknown) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  updateProfile: (profile: { displayName?: string | null }) => Promise<void>;
  verifyBeforeUpdateEmail: (
    newEmail: string,
    actionCodeSettings?: { url: string },
  ) => Promise<void>;
  reload: () => Promise<void>;
}

interface FirebaseCompatAuth {
  onAuthStateChanged: (cb: (user: FirebaseCompatAuthUser | null) => void) => () => void;
  createUserWithEmailAndPassword: (
    email: string,
    password: string,
  ) => Promise<{ user: FirebaseCompatAuthUser }>;
  signInWithEmailAndPassword: (
    email: string,
    password: string,
  ) => Promise<{ user: FirebaseCompatAuthUser }>;
  sendPasswordResetEmail: (
    email: string,
    actionCodeSettings?: { url: string },
  ) => Promise<void>;
  verifyPasswordResetCode: (code: string) => Promise<string>;
  confirmPasswordReset: (code: string, newPassword: string) => Promise<void>;
  applyActionCode: (code: string) => Promise<void>;
  signOut: () => Promise<void>;
  currentUser: FirebaseCompatAuthUser | null;
}

export interface FirebaseCompatDocSnap {
  exists: boolean;
  metadata: { fromCache: boolean; hasPendingWrites: boolean };
  data: () => Record<string, unknown> | undefined;
}

export interface FirebaseCompatDocRef {
  get: () => Promise<FirebaseCompatDocSnap>;
  set: (data: Record<string, unknown>, options?: { merge?: boolean }) => Promise<void>;
  onSnapshot: (
    options: { includeMetadataChanges: boolean },
    onNext: (snap: FirebaseCompatDocSnap) => void,
    onError: (err: unknown) => void,
  ) => () => void;
}

export interface FirebaseCompatQuerySnap {
  docs: Array<{ id: string; data: () => Record<string, unknown> | undefined }>;
}

export interface FirebaseCompatWriteBatch {
  set: (ref: FirebaseCompatDocRef, data: Record<string, unknown>) => void;
  delete: (ref: FirebaseCompatDocRef) => void;
  commit: () => Promise<void>;
}

interface FirebaseCompatFirestore {
  collection: (path: string) => {
    doc: (id: string) => FirebaseCompatDocRef;
    get: () => Promise<FirebaseCompatQuerySnap>;
  };
  batch: () => FirebaseCompatWriteBatch;
  runTransaction: (
    fn: (tx: {
      get: (ref: FirebaseCompatDocRef) => Promise<FirebaseCompatDocSnap>;
      set: (ref: FirebaseCompatDocRef, data: Record<string, unknown>) => void;
    }) => Promise<void>,
  ) => Promise<void>;
}

interface FirebaseCompatNamespace {
  apps: unknown[];
  initializeApp: (config: typeof FIREBASE_CONFIG) => unknown;
  auth: (() => FirebaseCompatAuth) & {
    EmailAuthProvider: { credential: (email: string, password: string) => unknown };
  };
  firestore: (() => FirebaseCompatFirestore) & {
    FieldValue: { serverTimestamp: () => unknown };
  };
}

declare global {
  interface Window {
    firebase?: FirebaseCompatNamespace;
    FIREBASE_CONFIG?: typeof FALLBACK_FIREBASE_CONFIG;
  }
}

let sdkLoadPromise: Promise<FirebaseCompatNamespace> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === '1') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`load ${src}`)), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = '1';
      resolve();
    };
    script.onerror = () => reject(new Error(`load ${src}`));
    document.head.appendChild(script);
  });
}

export async function ensureFirebase(): Promise<FirebaseCompatNamespace> {
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = (async () => {
    for (const moduleName of ['app', 'auth', 'firestore']) {
      await loadScript(
        `https://www.gstatic.com/firebasejs/${FB_SDK_VERSION}/firebase-${moduleName}-compat.js`,
      );
    }
    const fb = window.firebase;
    if (!fb) throw new Error('Không tải được Firebase SDK.');
    if (!fb.apps || fb.apps.length === 0) {
      fb.initializeApp(getFirebaseConfig());
    }
    return fb;
  })();

  try {
    return await sdkLoadPromise;
  } catch (err) {
    sdkLoadPromise = null;
    throw err;
  }
}

export function normalizeUsername(value: string): string {
  return String(value || '').trim().toLowerCase();
}

export function normalizeEmail(value: string): string {
  return String(value || '').trim().toLowerCase();
}

export function isLegacyAuthEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase().endsWith(`@${USERNAME_EMAIL_DOMAIN.toLowerCase()}`);
}

export function usernameToInternalEmail(username: string): string {
  return `${normalizeUsername(username)}@${USERNAME_EMAIL_DOMAIN}`;
}

export function extractUsername(user: {
  email?: string | null;
  displayName?: string | null;
} | null): string {
  const display = user?.displayName?.trim();
  if (display) return display;
  if (!user?.email) return 'Tài khoản';
  return user.email.split('@')[0] || 'Tài khoản';
}

const REMEMBERED_ACCOUNTS_KEY = 'stc_remembered_accounts';

function readRememberedAccounts(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(REMEMBERED_ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && EMAIL_REGEX.test(v) && !isLegacyAuthEmail(v)) {
        out[normalizeUsername(k)] = normalizeEmail(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function rememberUsernameEmail(username: string, email: string | null | undefined): void {
  if (typeof window === 'undefined' || !email) return;
  const cleanUser = normalizeUsername(username);
  const cleanEmail = normalizeEmail(email);
  if (!USERNAME_REGEX.test(cleanUser) || !EMAIL_REGEX.test(cleanEmail)) return;
  if (isLegacyAuthEmail(cleanEmail)) return;
  try {
    const map = readRememberedAccounts();
    if (map[cleanUser] === cleanEmail) return;
    map[cleanUser] = cleanEmail;
    window.localStorage.setItem(REMEMBERED_ACCOUNTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

function getRememberedEmail(username: string): string | null {
  const map = readRememberedAccounts();
  return map[normalizeUsername(username)] || null;
}

function forgetRememberedUsername(username: string): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readRememberedAccounts();
    const key = normalizeUsername(username);
    if (!(key in map)) return;
    delete map[key];
    window.localStorage.setItem(REMEMBERED_ACCOUNTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function toSharedUser(user: FirebaseCompatAuthUser | null): SharedUser | null {
  if (!user) return null;
  const shared: SharedUser = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    username: extractUsername(user),
    isLegacyEmail: isLegacyAuthEmail(user.email),
  };
  if (!shared.isLegacyEmail && user.displayName?.trim()) {
    rememberUsernameEmail(user.displayName, user.email);
  }
  return shared;
}

function getActionContinueUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export function mapAuthError(error: unknown): string {
  const err = error as { code?: string; message?: string } | null;
  const code = err?.code || '';
  const messages: Record<string, string> = {
    'app/username-taken': 'Tên đăng nhập này đã được sử dụng. Hãy chọn tên khác.',
    'app/account-not-found':
      'Không tìm thấy tài khoản cũ này. Nếu đã gắn email, hãy đăng nhập bằng email.',
    'auth/email-already-in-use': 'Email này đã được sử dụng cho tài khoản khác.',
    'auth/invalid-email': 'Email không đúng định dạng.',
    'auth/weak-password': 'Mật khẩu quá yếu. Hãy dùng ít nhất 6 ký tự.',
    'auth/user-not-found': 'Không tìm thấy tài khoản này.',
    'auth/wrong-password':
      'Thông tin đăng nhập hoặc mật khẩu không đúng. Nếu tài khoản đã gắn email (hoặc trên thiết bị mới), hãy đăng nhập bằng email.',
    'auth/invalid-credential':
      'Thông tin đăng nhập hoặc mật khẩu không đúng. Nếu tài khoản đã gắn email (hoặc trên thiết bị mới), hãy đăng nhập bằng email.',
    'auth/user-disabled': 'Tài khoản này đã bị vô hiệu hóa.',
    'auth/user-token-expired':
      'Phiên đăng nhập đã hết hạn hoặc tài khoản đã bị xóa trên Firebase. Vui lòng đăng nhập lại.',
    'auth/requires-recent-login': 'Phiên đăng nhập đã cũ. Hãy đăng xuất rồi đăng nhập lại.',
    'auth/expired-action-code': 'Liên kết xác thực đã hết hạn. Vui lòng gửi yêu cầu mới.',
    'auth/invalid-action-code': 'Liên kết xác thực không hợp lệ hoặc đã được sử dụng.',
    'auth/operation-not-allowed': 'Thao tác này chưa được bật trong Firebase Authentication.',
    'auth/unauthorized-continue-uri':
      'Domain hiện tại chưa được thêm vào Authorized domains trên Firebase Console.',
    'auth/invalid-continue-uri': 'Đường dẫn quay lại không hợp lệ.',
    'auth/too-many-requests': 'Có quá nhiều lần thử. Hãy đợi rồi thử lại.',
    'auth/network-request-failed': 'Không có kết nối mạng. Hãy thử lại.',
    'permission-denied':
      'Firestore chưa cho phép thao tác username. Hãy kiểm tra lại Security Rules.',
    'firestore/permission-denied':
      'Firestore chưa cho phép thao tác username. Hãy kiểm tra lại Security Rules.',
  };
  return messages[code] || `Không thực hiện được: ${code || err?.message || 'lỗi không xác định'}`;
}

export function resolveAuthErrorMessage(error: unknown): string {
  const custom = (error as { code?: string; message?: string } | null) || {};
  if (custom.code) return mapAuthError(error);
  return custom.message || mapAuthError(error);
}

let lastSyncedUsernameEmail = '';

async function syncUsernameEmailMapping(
  fb: FirebaseCompatNamespace,
  user: FirebaseCompatAuthUser | null,
): Promise<void> {
  if (!user?.email || isLegacyAuthEmail(user.email)) return;
  const rawName = user.displayName?.trim();
  if (!rawName) return;
  const username = normalizeUsername(rawName);
  const email = normalizeEmail(user.email);
  if (!USERNAME_REGEX.test(username) || !EMAIL_REGEX.test(email)) return;

  const syncKey = `${user.uid}:${username}:${email}`;
  if (lastSyncedUsernameEmail === syncKey) return;

  try {
    const ref = fb.firestore().collection('usernames').doc(username);
    const snap = await ref.get();
    if (snap.exists) {
      const data = snap.data() || {};
      if (data.uid !== user.uid) return;
      if (normalizeEmail(String(data.email || '')) === email) {
        lastSyncedUsernameEmail = syncKey;
        return;
      }
      await ref.set({ email }, { merge: true });
      lastSyncedUsernameEmail = syncKey;
      return;
    }
    await ref.set({
      username,
      uid: user.uid,
      email,
      createdAt: fb.firestore.FieldValue.serverTimestamp(),
    });
    lastSyncedUsernameEmail = syncKey;
  } catch (err) {
    console.warn('[auth] Không đồng bộ được email vào usernames/', username, err);
  }
}

async function claimUsername(
  fb: FirebaseCompatNamespace,
  username: string,
  uid: string,
  email: string,
): Promise<void> {
  const db = fb.firestore();
  const ref = db.collection('usernames').doc(username);
  const normalizedEmail = normalizeEmail(email);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      const err = new Error('USERNAME_TAKEN') as Error & { code?: string };
      err.code = 'app/username-taken';
      throw err;
    }
    tx.set(ref, {
      username,
      uid,
      email: normalizedEmail,
      createdAt: fb.firestore.FieldValue.serverTimestamp(),
    });
  });
  lastSyncedUsernameEmail = `${uid}:${username}:${normalizedEmail}`;
}

export async function signInWithIdentifier(
  rawIdentifier: string,
  password: string,
): Promise<SharedUser> {
  const identifier = String(rawIdentifier || '').trim();
  if (!identifier) {
    throw { message: 'Vui lòng nhập email hoặc tên đăng nhập.' };
  }
  if (!password) {
    throw { message: 'Vui lòng nhập mật khẩu.' };
  }

  const fb = await ensureFirebase();

  // Đăng nhập trực tiếp bằng Email thật (không cần tra cứu Firestore, không lộ email người dùng)
  if (identifier.includes('@')) {
    const email = normalizeEmail(identifier);
    if (!EMAIL_REGEX.test(email)) {
      throw { message: 'Email không đúng định dạng.' };
    }
    const cred = await fb.auth().signInWithEmailAndPassword(email, password);
    await syncUsernameEmailMapping(fb, cred.user);
    return toSharedUser(cred.user)!;
  }

  // Đăng nhập bằng tên đăng nhập: tra email trong Firestore `usernames/{username}` trước để dùng được trên mọi thiết bị
  const username = normalizeUsername(identifier);
  if (!USERNAME_REGEX.test(username)) {
    throw {
      message: 'Nhập email hợp lệ hoặc tên đăng nhập (3–20 ký tự, chữ không dấu, số, dấu _).',
    };
  }

  let mappedEmail: string | null = null;
  let usernameDocExistsWithoutEmail = false;
  try {
    const docSnap = await fb.firestore().collection('usernames').doc(username).get();
    if (docSnap.exists) {
      const rawEmail = docSnap.data()?.email;
      if (
        typeof rawEmail === 'string' &&
        EMAIL_REGEX.test(rawEmail) &&
        !isLegacyAuthEmail(rawEmail)
      ) {
        mappedEmail = normalizeEmail(rawEmail);
      } else {
        usernameDocExistsWithoutEmail = true;
      }
    }
  } catch {
    // Fallback to local cache or legacy domain if Firestore lookup fails
  }

  const candidateEmail = mappedEmail || getRememberedEmail(username);
  if (candidateEmail) {
    try {
      const cred = await fb.auth().signInWithEmailAndPassword(candidateEmail, password);
      return toSharedUser(cred.user)!;
    } catch (err) {
      const code = (err as { code?: string } | null)?.code || '';
      if (code !== 'auth/user-not-found') throw err;
      if (!mappedEmail) forgetRememberedUsername(username);
    }
  }

  try {
    const cred = await fb
      .auth()
      .signInWithEmailAndPassword(usernameToInternalEmail(username), password);
    return toSharedUser(cred.user)!;
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (
      usernameDocExistsWithoutEmail &&
      (code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found')
    ) {
      throw {
        message: `Không đăng nhập được bằng "${username}". Hãy kiểm tra lại mật khẩu; nếu tài khoản này đã gắn email hoặc đã bị xóa trên Firebase, hãy kiểm tra trong Firebase Console.`,
      };
    }
    throw err;
  }
}

export async function registerWithEmailAndUsername(
  rawUsername: string,
  rawEmail: string,
  password: string,
  confirmPassword: string,
): Promise<SharedUser> {
  const username = normalizeUsername(rawUsername);
  const email = normalizeEmail(rawEmail);

  if (!USERNAME_REGEX.test(username)) {
    throw { message: 'Username phải dài 3–20 ký tự, chỉ gồm chữ không dấu, số và dấu gạch dưới.' };
  }
  if (!EMAIL_REGEX.test(email)) {
    throw { message: 'Vui lòng nhập email thật đúng định dạng.' };
  }
  if (isLegacyAuthEmail(email)) {
    throw { message: 'Vui lòng dùng địa chỉ email thật của bạn (Gmail, Outlook...).' };
  }
  if (password.length < 6) {
    throw { message: 'Mật khẩu cần có ít nhất 6 ký tự.' };
  }
  if (password !== confirmPassword) {
    throw { message: 'Hai mật khẩu không khớp.' };
  }

  const fb = await ensureFirebase();

  // Kiểm tra tên tài khoản TRƯỚC khi tạo Auth user để tránh đăng nhập thoáng qua hoặc bỏ lại tài khoản rác nếu trùng tên
  try {
    const existing = await fb.firestore().collection('usernames').doc(username).get();
    if (existing.exists) {
      const err = new Error('USERNAME_TAKEN') as Error & { code?: string };
      err.code = 'app/username-taken';
      throw err;
    }
  } catch (preCheckErr) {
    if ((preCheckErr as { code?: string } | null)?.code === 'app/username-taken') {
      throw preCheckErr;
    }
    // Bỏ qua lỗi đọc trước (VD rules chặt) để transaction bên dưới vẫn đảm bảo an toàn
  }

  const auth = fb.auth();
  const credential = await auth.createUserWithEmailAndPassword(email, password);
  try {
    await credential.user.updateProfile({ displayName: username });
    await claimUsername(fb, username, credential.user.uid, email);
  } catch (claimErr) {
    try {
      await credential.user.delete();
    } catch {
      // Ignore cleanup failure
    }
    try {
      await auth.signOut();
    } catch {
      // Ignore signout failure
    }
    throw claimErr;
  }
  return toSharedUser(credential.user)!;
}

export async function requestPasswordReset(rawEmail: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_REGEX.test(email)) {
    throw { message: 'Vui lòng nhập địa chỉ email hợp lệ.' };
  }
  if (isLegacyAuthEmail(email)) {
    throw { message: 'Tài khoản này chưa gắn email thật nên không nhận được mail khôi phục.' };
  }

  const fb = await ensureFirebase();
  const continueUrl = getActionContinueUrl();
  try {
    await fb
      .auth()
      .sendPasswordResetEmail(email, continueUrl ? { url: continueUrl } : undefined);
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    // Chống dò email (anti-enumeration): không báo khác biệt khi email không tồn tại
    if (code === 'auth/user-not-found') return;
    // Nếu domain hiện tại (VD preview) chưa nằm trong Authorized domains thì gửi bằng URL mặc định
    if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
      await fb.auth().sendPasswordResetEmail(email);
      return;
    }
    throw err;
  }
}

export async function checkPasswordResetCode(code: string): Promise<string> {
  const fb = await ensureFirebase();
  return fb.auth().verifyPasswordResetCode(code);
}

export async function completePasswordReset(
  code: string,
  newPassword: string,
  confirmPassword: string,
): Promise<void> {
  if (newPassword.length < 6) {
    throw { message: 'Mật khẩu mới cần có ít nhất 6 ký tự.' };
  }
  if (newPassword !== confirmPassword) {
    throw { message: 'Hai mật khẩu mới không khớp.' };
  }
  const fb = await ensureFirebase();
  await fb.auth().confirmPasswordReset(code, newPassword);
}

export async function applyEmailActionCode(code: string): Promise<void> {
  const fb = await ensureFirebase();
  await fb.auth().applyActionCode(code);
}

export async function requestLinkOrChangeEmail(
  currentPassword: string,
  rawNewEmail: string,
): Promise<string> {
  if (!currentPassword) {
    throw { message: 'Vui lòng nhập mật khẩu hiện tại.' };
  }
  const newEmail = normalizeEmail(rawNewEmail);
  if (!EMAIL_REGEX.test(newEmail)) {
    throw { message: 'Vui lòng nhập email thật đúng định dạng.' };
  }
  if (isLegacyAuthEmail(newEmail)) {
    throw { message: 'Vui lòng dùng địa chỉ email thật của bạn (Gmail, Outlook...).' };
  }

  const fb = await ensureFirebase();
  const currentUser = fb.auth().currentUser;
  if (!currentUser?.email) {
    throw { message: 'Bạn chưa đăng nhập.' };
  }
  if (normalizeEmail(currentUser.email) === newEmail) {
    throw { message: 'Email mới phải khác email hiện tại.' };
  }

  const cred = fb.auth.EmailAuthProvider.credential(currentUser.email, currentPassword);
  await currentUser.reauthenticateWithCredential(cred);

  // Giữ lại username cũ vào displayName trước khi chuyển sang email thật
  if (!currentUser.displayName?.trim()) {
    const legacyName = extractUsername(currentUser);
    if (legacyName && legacyName !== 'Tài khoản') {
      await currentUser.updateProfile({ displayName: legacyName });
    }
  }

  const continueUrl = getActionContinueUrl();
  try {
    await currentUser.verifyBeforeUpdateEmail(
      newEmail,
      continueUrl ? { url: continueUrl } : undefined,
    );
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
      await currentUser.verifyBeforeUpdateEmail(newEmail);
    } else {
      throw err;
    }
  }
  return newEmail;
}

export async function refreshCurrentSharedUser(): Promise<SharedUser | null> {
  const fb = await ensureFirebase();
  const currentUser = fb.auth().currentUser;
  if (!currentUser) return null;
  try {
    await currentUser.reload();
  } catch (err) {
    const code = (err as { code?: string } | null)?.code || '';
    if (
      code === 'auth/user-not-found' ||
      code === 'auth/user-token-expired' ||
      code === 'auth/user-disabled'
    ) {
      await fb.auth().signOut().catch(() => {});
      return null;
    }
  }
  const refreshedUser = fb.auth().currentUser;
  if (refreshedUser) void syncUsernameEmailMapping(fb, refreshedUser);
  return toSharedUser(refreshedUser);
}

export async function changeSharedPassword(
  oldPassword: string,
  newPassword: string,
  confirmPassword: string,
): Promise<void> {
  if (!oldPassword) {
    throw { message: 'Vui lòng nhập mật khẩu hiện tại.' };
  }
  if (newPassword.length < 6) {
    throw { message: 'Mật khẩu mới cần có ít nhất 6 ký tự.' };
  }
  if (newPassword !== confirmPassword) {
    throw { message: 'Hai mật khẩu mới không khớp.' };
  }

  const fb = await ensureFirebase();
  const currentUser = fb.auth().currentUser;
  if (!currentUser?.email) {
    throw { message: 'Bạn chưa đăng nhập.' };
  }

  // Xác thực với Firebase trước để tránh báo nhầm "trùng mật khẩu" khi phiên đã cũ/bị xóa hoặc nhập sai mk cũ
  const cred = fb.auth.EmailAuthProvider.credential(currentUser.email, oldPassword);
  await currentUser.reauthenticateWithCredential(cred);

  if (newPassword === oldPassword) {
    throw { message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
  }
  await currentUser.updatePassword(newPassword);
}

export async function verifyCurrentUserPassword(password: string): Promise<void> {
  if (!password) {
    throw { message: 'Vui lòng nhập mật khẩu tài khoản.' };
  }
  const fb = await ensureFirebase();
  const currentUser = fb.auth().currentUser;
  if (!currentUser?.email) {
    throw { message: 'Bạn chưa đăng nhập.' };
  }
  const cred = fb.auth.EmailAuthProvider.credential(currentUser.email, password);
  await currentUser.reauthenticateWithCredential(cred);
}

export async function signOutShared(): Promise<void> {
  const fb = await ensureFirebase();
  await fb.auth().signOut();
}

export async function subscribeSharedAuth(
  onUserChange: (user: SharedUser | null) => void,
): Promise<() => void> {
  const fb = await ensureFirebase();
  return fb.auth().onAuthStateChanged((user) => {
    if (user) void syncUsernameEmailMapping(fb, user);
    onUserChange(toSharedUser(user));
  });
}
