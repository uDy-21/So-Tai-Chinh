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
  onDataChange: () => void;
  onStorageWrite?: (key: string, value: string) => void;
  onSyTextChange?: (text: string, cls: string) => void;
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
      /* Hide redundant inner theme button and per-module backup/restore controls */
      #theme-toggle,
      .actions:has(#backup-button),
      #backup-button,
      #restore-button,
      #restore-file-input,
      #restore-confirm {
        display: none !important;
      }
    `;
  }
}

export function ModuleFrame({
  src,
  title,
  theme,
  isActive,
  reloadKey = 0,
  variant,
  onDataChange,
  onStorageWrite,
  onSyTextChange,
}: ModuleFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const notifyTimerRef = useRef<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const onStorageWriteRef = useRef(onStorageWrite);
  onStorageWriteRef.current = onStorageWrite;
  const onSyTextChangeRef = useRef(onSyTextChange);
  onSyTextChangeRef.current = onSyTextChange;

  useEffect(() => {
    setLoaded(false);
  }, [src, reloadKey]);

  useEffect(() => {
    if (loaded) {
      syncThemeToIframe(iframeRef.current, theme);
    }
  }, [theme, loaded]);

  useEffect(() => {
    return () => {
      if (notifyTimerRef.current !== null) {
        window.clearTimeout(notifyTimerRef.current);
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

        // Rename Sổ nợ "Mã QR và sao lưu" section title since backup is now unified in the global menu
        if (variant === 'so-no') {
          const backupBtn = doc.getElementById('backup-button');
          const summary = backupBtn?.closest('details')?.querySelector('summary');
          if (summary && summary.textContent?.includes('sao lưu')) {
            summary.textContent = 'Thông tin nhận tiền (VietQR)';
          }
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
