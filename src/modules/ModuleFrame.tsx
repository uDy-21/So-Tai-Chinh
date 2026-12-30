import { useEffect, useRef, useState } from 'react';
import { syncThemeToIframe } from './theme';
import type { ThemeMode } from './types';

interface ModuleFrameProps {
  src: string;
  title: string;
  theme: ThemeMode;
  isActive: boolean;
  reloadKey?: number;
  variant: 'chi-tieu' | 'so-no' | 'custom';
  qrImage?: string;
  onDataChange: () => void;
  onStorageWrite?: (key: string, value: string) => void;
  onSyTextChange?: (text: string, cls: string) => void;
  onQrUpload?: (file: File) => Promise<{ sizeKb: number } | void>;
  onQrDelete?: () => Promise<void>;
  onQrCopy?: () => Promise<{ ok: boolean; error?: string }>;
}

const SHARED_FONT_URL =
  'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap';

function injectHarmonizationStyles(doc: Document, variant: ModuleFrameProps['variant']): void {
  if (!doc.head) return;

  // Ensure Be Vietnam Pro & IBM Plex Mono fonts are available inside same-origin module
  if (!doc.getElementById('workspace-font-link')) {
    const link = doc.createElement('link');
    link.id = 'workspace-font-link';
    link.rel = 'stylesheet';
    link.href = SHARED_FONT_URL;
    doc.head.appendChild(link);
  }

  let style = doc.getElementById('workspace-shell-harmony') as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement('style');
    style.id = 'workspace-shell-harmony';
    doc.head.appendChild(style);
  }

  if (variant === 'chi-tieu') {
    style.textContent = `
      :root {
        --bg: #eef3ef;
        --card: #ffffff;
        --tx: #162e28;
        --mu: #566e66;
        --ln: #d1ddd7;
        --ac: #0f6b52;
        --acx: #ffffff;
        --neg: #b9382c;
        --pos: #187a46;
      }
      :root[data-theme="dark"] {
        --bg: #0f1916;
        --card: #172521;
        --tx: #e4f0ea;
        --mu: #98b0a7;
        --ln: #2a3f38;
        --ac: #4ec4a0;
        --acx: #072219;
        --neg: #f27c70;
        --pos: #57c886;
      }
      body {
        font-family: "Be Vietnam Pro", system-ui, -apple-system, sans-serif !important;
        -webkit-font-smoothing: antialiased;
      }
      .w {
        max-width: 1120px !important;
        padding: 20px 24px 48px !important;
      }
      @media (max-width: 640px) {
        .w {
          padding: 14px 12px 48px !important;
        }
      }
      .hero, .amt, .kv, td:last-child, .st-tbl td:not(:first-child) {
        font-variant-numeric: tabular-nums;
      }
      /* Hide redundant inner theme switch, auth controls, and sync banner; owned by shared shell */
      .theme-switch,
      #authActions,
      .hd-right,
      #authModal,
      #pwModal,
      #gout,
      #sy {
        display: none !important;
      }
      /* Hide per-module backup/restore buttons; use unified backup in top account menu */
      .row:has(#bx),
      #bx,
      #bi {
        display: none !important;
      }
      #rs {
        margin-top: 0 !important;
      }
      .hd h1 {
        font-size: 22px !important;
        letter-spacing: -0.015em;
      }
      .tabs {
        max-width: 520px !important;
      }
      .card, .ok, .kpi {
        border-radius: 14px !important;
      }
    `;
  } else if (variant === 'so-no') {
    style.textContent = `
      :root {
        --bg: #eef3ef;
        --paper: #ffffff;
        --paper-soft: #f5f8f6;
        --ink: #162e28;
        --muted: #566e66;
        --line: #d1ddd7;
        --accent: #0f6b52;
        --accent-hover: #0b5642;
        --on-accent: #ffffff;
      }
      :root[data-theme="dark"] {
        --bg: #0f1916;
        --paper: #172521;
        --paper-soft: #1d2e29;
        --ink: #e4f0ea;
        --muted: #98b0a7;
        --line: #2a3f38;
        --accent: #4ec4a0;
        --accent-hover: #67d1b0;
        --on-accent: #072219;
      }
      .page {
        max-width: 1120px !important;
      }
      @media (min-width: 900px) {
        .page {
          padding: 20px 24px 48px !important;
        }
      }
      @media (max-width: 640px) {
        .page {
          padding: 14px 12px 48px !important;
        }
      }
      /* Hide redundant inner theme button, bank owner field, and per-module backup/restore controls */
      #theme-toggle,
      label[for="bank-owner"],
      #bank-owner,
      .actions:has(#backup-button),
      #backup-button,
      #restore-button,
      #restore-file-input,
      #restore-confirm {
        display: none !important;
      }
      /* Custom QR image uploader at bottom corner of Thông tin nhận tiền */
      .stc-qr-section {
        margin-top: 14px;
        padding-top: 12px;
        border-top: 1px solid var(--line);
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 12px;
      }
      .stc-qr-meta {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }
      .stc-qr-label {
        font-size: 0.84rem;
        font-weight: 500;
        color: var(--ink);
      }
      .stc-qr-status {
        font-size: 0.76rem;
        color: var(--accent);
        min-height: 1.1em;
      }
      .stc-qr-status.is-err {
        color: #d9534f;
      }
      .stc-qr-upload-btn {
        width: 112px;
        height: 112px;
        flex-shrink: 0;
        border-radius: 12px;
        border: 1.5px dashed var(--line);
        background: var(--paper-soft);
        color: var(--muted);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        padding: 8px;
        font-size: 0.76rem;
        font-weight: 500;
        text-align: center;
        line-height: 1.25;
        cursor: pointer;
        transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
      }
      .stc-qr-upload-btn:hover {
        border-color: var(--accent);
        color: var(--accent);
      }
      .stc-qr-upload-btn svg {
        width: 22px;
        height: 22px;
      }
      .stc-qr-preview {
        position: relative;
        width: 128px;
        height: 128px;
        flex-shrink: 0;
        border-radius: 12px;
        border: 1px solid var(--line);
        background: #ffffff;
        padding: 6px;
        overflow: hidden;
        box-sizing: border-box;
      }
      .stc-qr-preview img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
        border-radius: 6px;
      }
      .stc-qr-overlay {
        position: absolute;
        inset: 0;
        background: rgba(12, 22, 19, 0.74);
        backdrop-filter: blur(2px);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.16s ease;
      }
      .stc-qr-preview:hover .stc-qr-overlay,
      .stc-qr-preview:focus-within .stc-qr-overlay {
        opacity: 1;
        pointer-events: auto;
      }
      .stc-qr-action-btn {
        min-width: 82px;
        padding: 6px 10px;
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.24);
        background: rgba(255, 255, 255, 0.16);
        color: #ffffff;
        font-size: 0.76rem;
        font-weight: 600;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        transition: background 0.14s ease, border-color 0.14s ease;
      }
      .stc-qr-action-btn svg {
        width: 13px;
        height: 13px;
      }
      .stc-qr-action-btn.is-copy:hover {
        background: #0f6b52;
        border-color: #4ec4a0;
      }
      .stc-qr-action-btn.is-del:hover {
        background: #b9382c;
        border-color: #f27c70;
      }
    `;
  }
}

const UPLOAD_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>';
const COPY_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
const TRASH_ICON_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';

export function ModuleFrame({
  src,
  title,
  theme,
  isActive,
  reloadKey = 0,
  variant,
  qrImage = '',
  onDataChange,
  onStorageWrite,
  onSyTextChange,
  onQrUpload,
  onQrDelete,
  onQrCopy,
}: ModuleFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const notifyTimerRef = useRef<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const qrStatusTimerRef = useRef<number | null>(null);
  const onStorageWriteRef = useRef(onStorageWrite);
  onStorageWriteRef.current = onStorageWrite;
  const onSyTextChangeRef = useRef(onSyTextChange);
  onSyTextChangeRef.current = onSyTextChange;
  const qrImageRef = useRef(qrImage);
  qrImageRef.current = qrImage;
  const onQrUploadRef = useRef(onQrUpload);
  onQrUploadRef.current = onQrUpload;
  const onQrDeleteRef = useRef(onQrDelete);
  onQrDeleteRef.current = onQrDelete;
  const onQrCopyRef = useRef(onQrCopy);
  onQrCopyRef.current = onQrCopy;

  const updateQrWidgetContent = (doc: Document, currentImg: string) => {
    const slot = doc.getElementById('stc-qr-slot');
    if (!slot) return;
    slot.replaceChildren();

    const setStatus = (text: string, isErr = false) => {
      const statusEl = doc.getElementById('stc-qr-status');
      if (!statusEl) return;
      statusEl.textContent = text;
      statusEl.className = isErr ? 'stc-qr-status is-err' : 'stc-qr-status';
      if (qrStatusTimerRef.current !== null) {
        window.clearTimeout(qrStatusTimerRef.current);
      }
      if (text) {
        qrStatusTimerRef.current = window.setTimeout(() => {
          const el = doc.getElementById('stc-qr-status');
          if (el && el.textContent === text) el.textContent = '';
        }, 2800);
      }
    };

    const fileInput = doc.getElementById('stc-qr-file-input') as HTMLInputElement | null;

    if (!currentImg) {
      const uploadBtn = doc.createElement('button');
      uploadBtn.type = 'button';
      uploadBtn.className = 'stc-qr-upload-btn';
      uploadBtn.innerHTML = UPLOAD_ICON_SVG;
      const text = doc.createElement('span');
      text.textContent = 'Tải ảnh QR';
      uploadBtn.appendChild(text);
      uploadBtn.addEventListener('click', () => {
        fileInput?.click();
      });
      slot.appendChild(uploadBtn);
      return;
    }

    const preview = doc.createElement('div');
    preview.className = 'stc-qr-preview';
    preview.tabIndex = 0;

    const img = doc.createElement('img');
    img.src = currentImg;
    img.alt = 'Ảnh QR nhận tiền';
    preview.appendChild(img);

    const overlay = doc.createElement('div');
    overlay.className = 'stc-qr-overlay';

    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'stc-qr-action-btn is-copy';
    copyBtn.innerHTML = `${COPY_ICON_SVG}<span>Copy</span>`;
    copyBtn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const handler = onQrCopyRef.current;
      if (!handler) return;
      const res = await handler();
      if (res.ok) {
        setStatus('Đã sao chép ảnh QR ✓');
      } else {
        setStatus(res.error || 'Không copy được ảnh QR.', true);
      }
    });

    const delBtn = doc.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'stc-qr-action-btn is-del';
    delBtn.innerHTML = `${TRASH_ICON_SVG}<span>Xóa</span>`;
    delBtn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const handler = onQrDeleteRef.current;
      if (!handler) return;
      try {
        await handler();
        setStatus('Đã xóa ảnh QR.');
      } catch {
        setStatus('Không xóa được ảnh QR.', true);
      }
    });

    overlay.appendChild(copyBtn);
    overlay.appendChild(delBtn);
    preview.appendChild(overlay);
    slot.appendChild(preview);
  };

  useEffect(() => {
    setLoaded(false);
  }, [src, reloadKey]);

  useEffect(() => {
    if (loaded) {
      syncThemeToIframe(iframeRef.current, theme);
    }
  }, [theme, loaded]);

  useEffect(() => {
    if (loaded && variant === 'so-no') {
      const doc = iframeRef.current?.contentDocument;
      if (doc) updateQrWidgetContent(doc, qrImage);
    }
  }, [qrImage, loaded, variant]);

  useEffect(() => {
    return () => {
      if (notifyTimerRef.current !== null) {
        window.clearTimeout(notifyTimerRef.current);
      }
      if (qrStatusTimerRef.current !== null) {
        window.clearTimeout(qrStatusTimerRef.current);
      }
      cleanupRef.current?.();
    };
  }, []);

  const scheduleNotify = () => {
    if (notifyTimerRef.current !== null) {
      window.clearTimeout(notifyTimerRef.current);
    }
    notifyTimerRef.current = window.setTimeout(() => {
      onDataChange();
    }, 280);
  };

  const handleLoad = () => {
    const iframe = iframeRef.current;
    cleanupRef.current?.();
    cleanupRef.current = null;

    try {
      const doc = iframe?.contentDocument;
      if (doc) {
        injectHarmonizationStyles(doc, variant);
        syncThemeToIframe(iframe, theme);

        // Customize Sổ nợ "Thông tin nhận tiền" section:
        // - Remove "(VietQR)" suffix
        // - Rename "Mã ngân hàng..." label to "Tên ngân hàng"
        // - Mount custom QR image uploader at bottom corner with hover Copy / Delete actions
        if (variant === 'so-no') {
          const backupBtn = doc.getElementById('backup-button');
          const detailsBox = backupBtn?.closest('details');
          const summary = detailsBox?.querySelector('summary');
          if (summary) {
            summary.textContent = 'Thông tin nhận tiền';
          }

          const bankLabel = doc.querySelector('label[for="bank-code"]');
          if (bankLabel) {
            bankLabel.textContent = 'Tên ngân hàng';
          }
          const bankInput = doc.getElementById('bank-code') as HTMLInputElement | null;
          if (bankInput) {
            bankInput.placeholder = 'VD: Vietcombank, MB, Techcombank';
          }

          const boxBody = detailsBox?.querySelector('.box-body');
          if (boxBody && !doc.getElementById('stc-qr-section')) {
            const section = doc.createElement('div');
            section.id = 'stc-qr-section';
            section.className = 'stc-qr-section';

            const meta = doc.createElement('div');
            meta.className = 'stc-qr-meta';

            const label = doc.createElement('div');
            label.className = 'stc-qr-label';
            label.textContent = 'Ảnh mã QR';

            const status = doc.createElement('div');
            status.id = 'stc-qr-status';
            status.className = 'stc-qr-status';

            meta.appendChild(label);
            meta.appendChild(status);

            const slot = doc.createElement('div');
            slot.id = 'stc-qr-slot';

            const fileInput = doc.createElement('input');
            fileInput.id = 'stc-qr-file-input';
            fileInput.type = 'file';
            fileInput.accept = 'image/*';
            fileInput.hidden = true;
            fileInput.addEventListener('change', async () => {
              const file = fileInput.files?.[0];
              fileInput.value = '';
              if (!file || !onQrUploadRef.current) return;
              status.textContent = 'Đang nén và lưu…';
              status.className = 'stc-qr-status';
              try {
                const res = await onQrUploadRef.current(file);
                status.textContent = res?.sizeKb
                  ? `Đã lưu ảnh QR (~${res.sizeKb} KB) ✓`
                  : 'Đã lưu ảnh QR ✓';
                status.className = 'stc-qr-status';
                if (qrStatusTimerRef.current !== null) {
                  window.clearTimeout(qrStatusTimerRef.current);
                }
                qrStatusTimerRef.current = window.setTimeout(() => {
                  const el = doc.getElementById('stc-qr-status');
                  if (el) el.textContent = '';
                }, 3000);
              } catch (err) {
                status.textContent =
                  err instanceof Error ? err.message : 'Không tải được ảnh QR.';
                status.className = 'stc-qr-status is-err';
              }
            });

            section.appendChild(meta);
            section.appendChild(slot);
            section.appendChild(fileInput);
            boxBody.appendChild(section);
          }

          updateQrWidgetContent(doc, qrImageRef.current);
        }

        // Listen for user interactions & localStorage writes inside the module
        // so the shell's overview metrics stay fresh automatically.
        const win = iframe?.contentWindow;
        const onInteraction = () => scheduleNotify();
        doc.addEventListener('click', onInteraction, true);
        doc.addEventListener('change', onInteraction, true);
        doc.addEventListener('input', onInteraction, true);

        // Observe #sy sync banner in Sổ chi tiêu so the global header mirrors its exact real status
        let syObserver: MutationObserver | null = null;
        if (variant === 'chi-tieu') {
          const syEl = doc.getElementById('sy');
          if (syEl) {
            const emitSy = () => {
              onSyTextChangeRef.current?.(syEl.textContent || '', syEl.className || '');
            };
            emitSy();
            syObserver = new MutationObserver(emitSy);
            syObserver.observe(syEl, {
              childList: true,
              subtree: true,
              characterData: true,
              attributes: true,
              attributeFilter: ['class'],
            });
          }
        }

        const origSetItem = win?.localStorage?.setItem;
        if (win?.localStorage && origSetItem) {
          const boundSet = origSetItem.bind(win.localStorage);
          win.localStorage.setItem = (key: string, value: string) => {
            boundSet(key, value);
            if (key === 'chitieu_v1' || key === 'so-no-v1') {
              onStorageWriteRef.current?.(key, value);
              scheduleNotify();
            }
          };
          cleanupRef.current = () => {
            try {
              syObserver?.disconnect();
              doc.removeEventListener('click', onInteraction, true);
              doc.removeEventListener('change', onInteraction, true);
              doc.removeEventListener('input', onInteraction, true);
              win.localStorage.setItem = boundSet;
            } catch {
              // Frame may already be unloaded
            }
          };
        } else {
          cleanupRef.current = () => {
            try {
              syObserver?.disconnect();
              doc.removeEventListener('click', onInteraction, true);
              doc.removeEventListener('change', onInteraction, true);
              doc.removeEventListener('input', onInteraction, true);
            } catch {
              // Frame may already be unloaded
            }
          };
        }
      }
    } catch {
      // Safe fallback if frame is inaccessible
    }

    setLoaded(true);
    scheduleNotify();
  };

  return (
    <div
      className={`relative h-full w-full ${isActive ? 'block' : 'hidden'}`}
      aria-hidden={!isActive}
    >
      {!loaded && isActive && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--canvas)] text-sm text-[var(--muted)]">
          Đang mở nhánh {title}…
        </div>
      )}
      <iframe
        key={`${src}-${reloadKey}`}
        ref={iframeRef}
        src={src}
        title={title}
        onLoad={handleLoad}
        className="h-full w-full border-0 bg-[var(--canvas)]"
      />
    </div>
  );
}
