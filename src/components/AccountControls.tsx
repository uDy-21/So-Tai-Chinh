import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  KeyRound,
  LockKeyhole,
  LogOut,
  Mail,
  MailPlus,
  MailQuestion,
  ShieldCheck,
  Upload,
  UserRound,
} from 'lucide-react';
import { useAccountPin } from '../lib/pinContext';
import type { SharedUser } from '../lib/sharedAuth';
import type { AuthModalMode } from './AuthModals';

interface AccountControlsProps {
  user: SharedUser | null;
  authLoading: boolean;
  compact?: boolean;
  onOpenAuth: (mode: AuthModalMode) => void;
  onOpenChangePassword: () => void;
  onOpenForgotPassword: () => void;
  onOpenLinkEmail: () => void;
  onRefreshUser?: () => void;
  onSignOut: () => void;
  onExportAll: () => void;
  onImportAll: (file: File) => void;
}

export function AccountControls({
  user,
  authLoading,
  compact = false,
  onOpenAuth,
  onOpenChangePassword,
  onOpenForgotPassword,
  onOpenLinkEmail,
  onRefreshUser,
  onSignOut,
  onExportAll,
  onImportAll,
}: AccountControlsProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { hasPin, pinReady, openPinSettings } = useAccountPin();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setMenuOpen(false);
    if (file) onImportAll(file);
  };

  if (authLoading) {
    return (
      <div className="h-9 w-24 animate-pulse rounded-lg bg-[var(--surface-soft)]" aria-hidden="true" />
    );
  }

  if (!user) {
    if (compact) {
      return (
        <button
          type="button"
          onClick={() => onOpenAuth('login')}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--on-accent)] whitespace-nowrap cursor-pointer"
        >
          <UserRound className="h-3.5 w-3.5" />
          Đăng nhập
        </button>
      );
    }

    return (
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => onOpenAuth('login')}
          className="inline-flex h-9 items-center rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Đăng nhập
        </button>
        <button
          type="button"
          onClick={() => onOpenAuth('register')}
          className="inline-flex h-9 items-center rounded-lg bg-[var(--accent)] px-3.5 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Đăng ký
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          const next = !menuOpen;
          setMenuOpen(next);
          if (next) onRefreshUser?.();
        }}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        title={user.username}
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--ink)] transition-colors hover:border-[var(--accent)] whitespace-nowrap cursor-pointer ${
          compact ? 'px-2.5 text-xs font-medium' : 'px-3 text-sm font-medium'
        }`}
      >
        <UserRound className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
        <span className={compact ? 'max-w-[78px] truncate' : 'max-w-[140px] truncate'}>
          {user.username}
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 top-[calc(100%+6px)] z-40 min-w-[248px] max-w-[296px] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-lg"
        >
          <div className="border-b border-[var(--line)] px-2.5 py-2">
            <div className="truncate text-sm font-semibold text-[var(--ink)]">{user.username}</div>
            {user.isLegacyEmail ? (
              <div className="mt-0.5 text-[11px] font-medium text-[var(--warn)]">
                Chưa gắn email khôi phục
              </div>
            ) : (
              <div className="mt-1 space-y-0.5">
                <div className="text-[10px] font-medium text-[var(--muted)]">Email liên kết</div>
                <div
                  className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]"
                  title={user.email || undefined}
                >
                  <Mail className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                  <span className="truncate">{user.email || '—'}</span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onOpenChangePassword();
            }}
            className="mt-1 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-soft)] cursor-pointer"
          >
            <KeyRound className="h-4 w-4 text-[var(--muted)]" />
            <span>Đổi mật khẩu</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onOpenForgotPassword();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-soft)] cursor-pointer"
          >
            <MailQuestion className="h-4 w-4 text-[var(--muted)]" />
            <span>Quên mật khẩu</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onOpenLinkEmail();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-soft)] cursor-pointer"
          >
            {user.isLegacyEmail ? (
              <MailPlus className="h-4 w-4 text-[var(--warn)]" />
            ) : (
              <Mail className="h-4 w-4 text-[var(--muted)]" />
            )}
            <span>{user.isLegacyEmail ? 'Gắn email khôi phục' : 'Đổi email khôi phục'}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={!pinReady && !hasPin}
            onClick={() => {
              setMenuOpen(false);
              openPinSettings();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-soft)] disabled:opacity-60 cursor-pointer"
          >
            {hasPin ? (
              <LockKeyhole className="h-4 w-4 text-[var(--muted)]" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-[var(--muted)]" />
            )}
            <span>{hasPin ? 'Đổi mã PIN' : 'Tạo mã PIN'}</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onExportAll();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-soft)] cursor-pointer"
          >
            <Download className="h-4 w-4 text-[var(--muted)]" />
            <span>Xuất sao lưu (.json)</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-[var(--ink)] transition-colors hover:bg-[var(--surface-soft)] cursor-pointer"
          >
            <Upload className="h-4 w-4 text-[var(--muted)]" />
            <span>Nhập sao lưu (.json)</span>
          </button>

          <div className="my-1 border-t border-[var(--line)]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onSignOut();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-[var(--neg)] transition-colors hover:bg-[var(--surface-soft)] cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );
}
