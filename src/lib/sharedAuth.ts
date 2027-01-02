/**
 * Xác thực dùng chung cho toàn bộ workspace (các nhánh dùng chung 1 phiên Firebase Auth).
 * Sử dụng cùng project & cơ chế lưu phiên IndexedDB với Sổ chi tiêu để đồng bộ mượt mà.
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

export interface SharedUser {
  uid: string;
  email: string | null;
  username: string;
}

interface FirebaseCompatAuthUser {
  uid: string;
  email: string | null;
  delete: () => Promise<void>;
  reauthenticateWithCredential: (credential: unknown) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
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
  set: (data: Record<string, unknown>) => Promise<void>;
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

export function usernameToInternalEmail(username: string): string {
  return `${normalizeUsername(username)}@${USERNAME_EMAIL_DOMAIN}`;
}

export function extractUsername(user: { email?: string | null } | null): string {
  if (!user?.email) return 'Tài khoản';
  return user.email.split('@')[0] || 'Tài khoản';
}

export function toSharedUser(user: FirebaseCompatAuthUser | null): SharedUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    username: extractUsername(user),
  };
}

export function mapAuthError(error: unknown): string {
  const err = error as { code?: string; message?: string } | null;
  const code = err?.code || '';
  const messages: Record<string, string> = {
    'app/username-taken': 'Username này đã được sử dụng. Hãy chọn tên khác.',
    'app/account-not-found': 'Không tìm thấy tài khoản. Kiểm tra lại username.',
    'auth/email-already-in-use': 'Username này đã được sử dụng.',
    'auth/invalid-email': 'Không tạo được định danh nội bộ. Hãy kiểm tra cấu hình.',
    'auth/weak-password': 'Mật khẩu quá yếu. Hãy dùng ít nhất 6 ký tự.',
    'auth/user-not-found': 'Không tìm thấy tài khoản này.',
    'auth/wrong-password': 'Username hoặc mật khẩu không đúng.',
    'auth/invalid-credential': 'Username hoặc mật khẩu không đúng.',
    'auth/requires-recent-login': 'Phiên đăng nhập đã cũ. Hãy đăng xuất rồi đăng nhập lại.',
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

async function claimUsername(
  fb: FirebaseCompatNamespace,
  username: string,
  uid: string,
): Promise<void> {
  const db = fb.firestore();
  const ref = db.collection('usernames').doc(username);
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
      createdAt: fb.firestore.FieldValue.serverTimestamp(),
    });
  });
}

export async function signInWithUsername(rawUsername: string, password: string): Promise<SharedUser> {
  const username = normalizeUsername(rawUsername);
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    throw { message: 'Username phải dài 3–20 ký tự, chỉ gồm chữ không dấu, số và dấu gạch dưới.' };
  }
  if (!password) {
    throw { message: 'Vui lòng nhập mật khẩu.' };
  }

  const fb = await ensureFirebase();
  const db = fb.firestore();
  const usernameDoc = await db.collection('usernames').doc(username).get();
  if (!usernameDoc.exists) {
    const err = new Error('ACCOUNT_NOT_FOUND') as Error & { code?: string };
    err.code = 'app/account-not-found';
    throw err;
  }

  const cred = await fb.auth().signInWithEmailAndPassword(usernameToInternalEmail(username), password);
  return toSharedUser(cred.user)!;
}

export async function registerWithUsername(
  rawUsername: string,
  password: string,
  confirmPassword: string,
): Promise<SharedUser> {
  const username = normalizeUsername(rawUsername);
  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    throw { message: 'Username phải dài 3–20 ký tự, chỉ gồm chữ không dấu, số và dấu gạch dưới.' };
  }
  if (password.length < 6) {
    throw { message: 'Mật khẩu cần có ít nhất 6 ký tự.' };
  }
  if (password !== confirmPassword) {
    throw { message: 'Hai mật khẩu không khớp.' };
  }

  const fb = await ensureFirebase();
  const auth = fb.auth();
  const credential = await auth.createUserWithEmailAndPassword(
    usernameToInternalEmail(username),
    password,
  );
  try {
    await claimUsername(fb, username, credential.user.uid);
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
  if (newPassword === oldPassword) {
    throw { message: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
  }
  if (newPassword !== confirmPassword) {
    throw { message: 'Hai mật khẩu mới không khớp.' };
  }

  const fb = await ensureFirebase();
  const currentUser = fb.auth().currentUser;
  if (!currentUser?.email) {
    throw { message: 'Bạn chưa đăng nhập.' };
  }

  const cred = fb.auth.EmailAuthProvider.credential(currentUser.email, oldPassword);
  await currentUser.reauthenticateWithCredential(cred);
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
    onUserChange(toSharedUser(user));
  });
}
