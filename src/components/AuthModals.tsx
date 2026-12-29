import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  changeSharedPassword,
  mapAuthError,
  registerWithUsername,
  signInWithUsername,
} from '../lib/sharedAuth';

export type AuthModalMode = 'login' | 'register';

interface SharedAuthModalProps {
  open: boolean;
  mode: AuthModalMode;
  onModeChange: (mode: AuthModalMode) => void;
  onClose: () => void;
  onAuthenticated: () => void;
}

export function SharedAuthModal({
  open,
  mode,
  onModeChange,
  onClose,
  onAuthenticated,
}: SharedAuthModalProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const usernameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    const t = window.setTimeout(() => usernameRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isRegister = mode === 'register';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isRegister) {
        await registerWithUsername(username, password, confirm);
      } else {
        await signInWithUsername(username, password);
      }
      setPassword('');
      setConfirm('');
      onAuthenticated();
      onClose();
    } catch (err) {
      const custom = (err as { code?: string; message?: string }) || {};
      setError(custom.code ? mapAuthError(err) : custom.message || mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shared-auth-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[400px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="shared-auth-title" className="text-lg font-semibold">
              {isRegister ? 'Tạo tài khoản chung' : 'Đăng nhập'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
              {isRegister
                ? 'Một tài khoản dùng chung cho tất cả các nhánh trong Sổ Tài Chính.'
                : 'Đăng nhập một lần để đồng bộ xuyên suốt các nhánh đã liên kết.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <input
            ref={usernameRef}
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={20}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Tên đăng nhập (3–20 ký tự)"
            className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
          <input
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mật khẩu (ít nhất 6 ký tự)"
            className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
          {isRegister && (
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Nhập lại mật khẩu"
              className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
          )}

          <button
            type="submit"
            disabled={submitting}
            className="h-11 w-full rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            {submitting
              ? 'Đang xử lý…'
              : isRegister
                ? 'Tạo tài khoản'
                : 'Đăng nhập'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setError('');
            onModeChange(isRegister ? 'login' : 'register');
          }}
          className="mt-3 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
        >
          {isRegister ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}
        </button>

        {error && (
          <div role="status" className="mt-2.5 text-xs font-medium text-[var(--neg)]">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ open, onClose }: ChangePasswordModalProps) {
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const oldRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setOldPw('');
    setNewPw('');
    setConfirmPw('');
    setMsg(null);
    const t = window.setTimeout(() => oldRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSubmitting(true);
    try {
      await changeSharedPassword(oldPw, newPw, confirmPw);
      setOldPw('');
      setNewPw('');
      setConfirmPw('');
      setMsg({ text: 'Đổi mật khẩu thành công ✓', ok: true });
      window.setTimeout(onClose, 1000);
    } catch (err) {
      const custom = (err as { code?: string; message?: string }) || {};
      setMsg({
        text: custom.code ? mapAuthError(err) : custom.message || mapAuthError(err),
        ok: false,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shared-pw-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[400px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="shared-pw-title" className="text-lg font-semibold">
              Đổi mật khẩu
            </h2>
            <p className="mt-1 text-xs text-[var(--muted)]">
              Nhập mật khẩu hiện tại và mật khẩu mới (ít nhất 6 ký tự).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <input
            ref={oldRef}
            type="password"
            autoComplete="current-password"
            value={oldPw}
            onChange={(e) => setOldPw(e.target.value)}
            placeholder="Mật khẩu hiện tại"
            className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
          <input
            type="password"
            autoComplete="new-password"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
            placeholder="Mật khẩu mới (ít nhất 6 ký tự)"
            className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
          <input
            type="password"
            autoComplete="new-password"
            value={confirmPw}
            onChange={(e) => setConfirmPw(e.target.value)}
            placeholder="Nhập lại mật khẩu mới"
            className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />

          <button
            type="submit"
            disabled={submitting}
            className="h-11 w-full rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Đang lưu…' : 'Lưu mật khẩu mới'}
          </button>
        </form>

        {msg && (
          <div
            role="status"
            className={`mt-2.5 text-xs font-medium ${msg.ok ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}
          >
            {msg.text}
          </div>
        )}
      </div>
    </div>
  );
}
