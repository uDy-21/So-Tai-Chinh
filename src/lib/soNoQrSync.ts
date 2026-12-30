import { ensureFirebase, type FirebaseCompatDocRef, type SharedUser } from './sharedAuth';

/**
 * Lưu trữ và đồng bộ ảnh QR nhận tiền của Sổ nợ riêng biệt tại:
 * - localStorage: `so-no-qr-img` (tách khỏi `so-no-v1` để không bị ghi đè khi sửa giao dịch)
 * - Firestore: `users/{uid}/book/debt_qr` (tách khỏi `debt_book` để đồng bộ nợ hằng ngày không phải tải lại ảnh)
 */
export const SO_NO_QR_STORAGE_KEY = 'so-no-qr-img';
const QR_DOC_ID = 'debt_qr';
const QR_UID_STORAGE_KEY = `${SO_NO_QR_STORAGE_KEY}_uid`;
const MAX_QR_DIMENSION = 640;
const MAX_QR_DATA_URL_BYTES = 180_000;

interface RemoteQrDoc {
  dataUrl: string;
  updatedAt: number;
}

export function readLocalQrImage(): string {
  try {
    return localStorage.getItem(SO_NO_QR_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function writeLocalQrImage(dataUrl: string): void {
  try {
    if (dataUrl) {
      localStorage.setItem(SO_NO_QR_STORAGE_KEY, dataUrl);
    } else {
      localStorage.removeItem(SO_NO_QR_STORAGE_KEY);
    }
  } catch {
    // Ignore quota errors
  }
}

function approxBytesOfDataUrl(dataUrl: string): number {
  return dataUrl.length;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không đọc được ảnh này.'));
    img.src = src;
  });
}

function encodeCanvasJpeg(
  img: HTMLImageElement,
  maxDim: number,
  quality: number,
): string {
  const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const width = Math.max(1, Math.round((img.naturalWidth || 1) * ratio));
  const height = Math.max(1, Math.round((img.naturalHeight || 1) * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');

  // Nền trắng để ảnh PNG trong suốt không bị nền đen khi nén JPEG
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Nén ảnh QR trước khi lưu localStorage & đồng bộ Firebase.
 * Ảnh QR sau khi nén thường chỉ khoảng 25–70 KB, vẫn rất sắc nét để quét.
 */
export async function compressQrImage(file: File): Promise<{ dataUrl: string; sizeKb: number }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn file ảnh (PNG, JPG, WebP...).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);

    let dataUrl = encodeCanvasJpeg(img, MAX_QR_DIMENSION, 0.84);
    if (approxBytesOfDataUrl(dataUrl) > MAX_QR_DATA_URL_BYTES) {
      dataUrl = encodeCanvasJpeg(img, 500, 0.74);
    }
    if (approxBytesOfDataUrl(dataUrl) > MAX_QR_DATA_URL_BYTES) {
      dataUrl = encodeCanvasJpeg(img, 380, 0.65);
    }

    const sizeKb = Math.max(1, Math.round((dataUrl.length * 0.75) / 1024));
    return { dataUrl, sizeKb };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Chuyển dataUrl sang PNG Blob để sao chép vào clipboard (ClipboardItem yêu cầu image/png).
 */
export async function copyQrImageToClipboard(
  dataUrl: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!dataUrl) return { ok: false, error: 'Chưa có ảnh QR.' };
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    return { ok: false, error: 'Trình duyệt không hỗ trợ copy ảnh trực tiếp.' };
  }

  try {
    const img = await loadImageElement(dataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 400;
    canvas.height = img.naturalHeight || 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, error: 'Không tạo được ảnh để copy.' };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), 'image/png'),
    );
    if (!pngBlob) return { ok: false, error: 'Không chuyển đổi được ảnh PNG.' };

    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Không copy được ảnh QR. Hãy thử chuột phải chọn Sao chép hình ảnh.' };
  }
}

class SoNoQrSyncController {
  private docRef: FirebaseCompatDocRef | null = null;
  private unsub: (() => void) | null = null;
  private onChange: ((dataUrl: string) => void) | null = null;
  private lastSyncedDataUrl = '';
  private ready = false;
  private restoring = false;

  public detach(): void {
    if (this.unsub) {
      this.unsub();
      this.unsub = null;
    }
    this.docRef = null;
    this.ready = false;
    this.lastSyncedDataUrl = '';
  }

  public async attach(
    user: SharedUser | null,
    onChange: (dataUrl: string) => void,
  ): Promise<void> {
    this.onChange = onChange;
    this.detach();

    if (!user) {
      return;
    }

    try {
      const prevUid = localStorage.getItem(QR_UID_STORAGE_KEY);
      if (prevUid && prevUid !== user.uid) {
        localStorage.removeItem(SO_NO_QR_STORAGE_KEY);
        onChange('');
      }
      localStorage.setItem(QR_UID_STORAGE_KEY, user.uid);
    } catch {
      // Ignore storage errors
    }

    try {
      const fb = await ensureFirebase();
      const db = fb.firestore();
      const ref = db.collection(`users/${user.uid}/book`).doc(QR_DOC_ID);
      this.docRef = ref;

      this.unsub = ref.onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          if (this.docRef !== ref || this.restoring) return;
          if (!this.ready && snap.metadata.fromCache) return;

          const localImg = readLocalQrImage();

          if (!snap.exists) {
            this.ready = true;
            if (localImg) {
              this.lastSyncedDataUrl = localImg;
              void ref.set({ dataUrl: localImg, updatedAt: Date.now() } as unknown as Record<string, unknown>);
            }
            return;
          }

          const remoteData = snap.data() as Partial<RemoteQrDoc> | undefined;
          const remoteImg = typeof remoteData?.dataUrl === 'string' ? remoteData.dataUrl : '';
          const firstSync = !this.ready;
          this.ready = true;

          if (snap.metadata.hasPendingWrites) return;

          if (firstSync && !remoteImg && localImg && !remoteData?.updatedAt) {
            this.lastSyncedDataUrl = localImg;
            void ref.set({ dataUrl: localImg, updatedAt: Date.now() } as unknown as Record<string, unknown>);
            return;
          }

          if (remoteImg !== localImg && (firstSync || remoteImg !== this.lastSyncedDataUrl)) {
            this.lastSyncedDataUrl = remoteImg;
            writeLocalQrImage(remoteImg);
            this.onChange?.(remoteImg);
          } else {
            this.lastSyncedDataUrl = remoteImg;
          }
        },
        () => {
          // Bỏ qua lỗi nền để không ảnh hưởng luồng đồng bộ giao dịch chính
        },
      );
    } catch {
      // Ignore init error
    }
  }

  public async saveQr(user: SharedUser | null, dataUrl: string): Promise<void> {
    this.lastSyncedDataUrl = dataUrl;
    writeLocalQrImage(dataUrl);
    this.onChange?.(dataUrl);

    if (!user) return;
    const fb = await ensureFirebase();
    const db = fb.firestore();
    const ref = this.docRef || db.collection(`users/${user.uid}/book`).doc(QR_DOC_ID);
    await ref.set({ dataUrl, updatedAt: Date.now() } as unknown as Record<string, unknown>);
  }

  public async removeQr(user: SharedUser | null): Promise<void> {
    await this.saveQr(user, '');
  }

  public async forcePushRestore(user: SharedUser | null, dataUrl: string): Promise<void> {
    this.restoring = true;
    try {
      await this.saveQr(user, dataUrl);
    } finally {
      this.restoring = false;
    }
  }
}

export const soNoQrSync = new SoNoQrSyncController();
