import { useEffect, useRef, useState } from 'react';
import { Mail, X } from 'lucide-react';
import {
  changeSharedPassword,
  checkPasswordResetCode,
  completePasswordReset,
  registerWithEmailAndUsername,
  requestLinkOrChangeEmail,
  requestPasswordReset,
  resolveAuthErrorMessage,
  signInWithIdentifier,
  type SharedUser,
} from '../lib/sharedAuth';

export type AuthModalMode = 'login' | 'register' | 'forgot';

interface SharedAuthModalProps {
  open: boolean;
  mode: AuthModalMode;
  defaultEmail?: string;
  legacyAccountWarning?: boolean;
  onModeChange: (mode: AuthModalMode) => void;
  onClose: () => void;
  onAuthenticated: () => void;
}

export function SharedAuthModal({
  open,
  mode,
  defaultEmail = '',
  legacyAccountWarning = false,
  onModeChange,
  onClose,
  onAuthenticated,
}: SharedAuthModalProps) {
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const firstRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setMsg(null);
    if (mode === 'forgot' && defaultEmail) {
      setEmail(defaultEmail);
    }
    const t = window.setTimeout(() => firstRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open, mode, defaultEmail]);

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
  const isForgot = mode === 'forgot';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSubmitting(true);
    try {
      if (isForgot) {
        await requestPasswordReset(email);
        setMsg({
          text: 'Nếu email này tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi. Hãy kiểm tra hộp thư (kể cả mục Spam/Quảng cáo).',
          ok: true,
        });
        return;
      }

      if (isRegister) {
        await registerWithEmailAndUsername(username, email, password, confirm);
      } else {
        await signInWithIdentifier(identifier, password);
      }
      setPassword('');
      setConfirm('');
      onAuthenticated();
      onClose();
    } catch (err) {
      setMsg({ text: resolveAuthErrorMessage(err), ok: false });
    } finally {
      setSubmitting(false);
    }
  };

  const title = isRegister
    ? 'Tạo tài khoản chung'
    : isForgot
      ? 'Quên mật khẩu'
      : 'Đăng nhập';

  const subtitle = isRegister
    ? 'Dùng email thật để khôi phục mật khẩu khi cần. Một tài khoản dùng chung cho toàn bộ Sổ Tài Chính.'
    : isForgot
      ? 'Nhập email khôi phục đã đăng ký để nhận liên kết đặt lại mật khẩu.'
      : 'Đăng nhập bằng email thật (hoặc tên đăng nhập cũ nếu chưa gắn email).';

  const submitLabel = submitting
    ? 'Đang xử lý…'
    : isRegister
      ? 'Tạo tài khoản'
      : isForgot
        ? 'Gửi liên kết đặt lại'
        : 'Đăng nhập';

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
      <div className="w-full max-w-[410px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="shared-auth-title" className="text-lg font-semibold">
              {title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{subtitle}</p>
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
          {mode === 'login' && (
            <input
              ref={firstRef}
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Email hoặc tên đăng nhập cũ"
              className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
          )}

          {isRegister && (
            <>
              <input
                ref={firstRef}
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={20}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Tên tài khoản (3–20 ký tự, không dấu)"
                className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
              <input
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email thật (VD: ten@gmail.com)"
                className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </>
          )}

          {isForgot && (
            <>
              {legacyAccountWarning && (
                <div className="rounded-xl border border-[var(--warn)]/40 bg-[var(--surface-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--warn)]">
                  Tài khoản đang đăng nhập chưa gắn email khôi phục. Nếu bạn muốn đặt lại mật khẩu cho một tài khoản khác đã gắn email, hãy nhập email đó bên dưới.
                </div>
              )}
              <input
                ref={firstRef}
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email đã gắn với tài khoản"
                className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
            </>
          )}

          {!isForgot && (
            <input
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mật khẩu (ít nhất 6 ký tự)"
              className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
          )}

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
            {submitLabel}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          {mode === 'login' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setMsg(null);
                  onModeChange('register');
                }}
                className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Chưa có tài khoản? Đăng ký
              </button>
              <button
                type="button"
                onClick={() => {
                  setMsg(null);
                  onModeChange('forgot');
                }}
                className="font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:underline cursor-pointer"
              >
                Quên mật khẩu?
              </button>
            </>
          )}

          {isRegister && (
            <button
              type="button"
              onClick={() => {
                setMsg(null);
                onModeChange('login');
              }}
              className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              Đã có tài khoản? Đăng nhập
            </button>
          )}

          {isForgot && (
            <button
              type="button"
              onClick={() => {
                setMsg(null);
                onModeChange('login');
              }}
              className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              Quay lại đăng nhập
            </button>
          )}
        </div>

        {msg && (
          <div
            role="status"
            className={`mt-2.5 text-xs leading-relaxed font-medium ${msg.ok ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}
          >
            {msg.text}
          </div>
        )}
      </div>
    </div>
  );
}

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
  onForgotPassword?: () => void;
}

export function ChangePasswordModal({
  open,
  onClose,
  onForgotPassword,
}: ChangePasswordModalProps) {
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
      setMsg({ text: resolveAuthErrorMessage(err), ok: false });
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

        {onForgotPassword && (
          <div className="mt-3 text-right">
            <button
              type="button"
              onClick={() => {
                onClose();
                onForgotPassword();
              }}
              className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              Quên mật khẩu hiện tại?
            </button>
          </div>
        )}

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

interface LinkEmailModalProps {
  open: boolean;
  user: SharedUser | null;
  onClose: () => void;
}

export function LinkEmailModal({ open, user, onClose }: LinkEmailModalProps) {
  const [currentPw, setCurrentPw] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pwRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setCurrentPw('');
    setNewEmail('');
    setMsg(null);
    const t = window.setTimeout(() => pwRef.current?.focus(), 30);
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

  if (!open || !user) return null;

  const isLegacy = user.isLegacyEmail;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSubmitting(true);
    try {
      const targetEmail = await requestLinkOrChangeEmail(currentPw, newEmail);
      setCurrentPw('');
      setNewEmail('');
      setMsg({
        text: `Đã gửi liên kết xác nhận tới ${targetEmail}. Mở hộp thư (kể cả Spam) và bấm liên kết để hoàn tất. Lưu ý: nếu không thấy mail, có thể email này đã được gắn cho một tài khoản khác (Firebase sẽ ẩn lỗi trùng để bảo mật).`,
        ok: true,
      });
    } catch (err) {
      setMsg({ text: resolveAuthErrorMessage(err), ok: false });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="link-email-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[420px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-soft)] text-[var(--accent)]">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <h2 id="link-email-title" className="text-lg font-semibold leading-tight">
                {isLegacy ? 'Gắn email khôi phục' : 'Đổi email khôi phục'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                {isLegacy
                  ? 'Gắn email thật để dùng Quên mật khẩu. Dữ liệu và tên hiển thị giữ nguyên; sau khi xác nhận bạn sẽ đăng nhập bằng email này.'
                  : `Email hiện tại: ${user.email || '—'}. Hệ thống sẽ gửi link xác nhận tới email mới trước khi thay đổi.`}
              </p>
            </div>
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
            ref={pwRef}
            type="password"
            autoComplete="current-password"
            value={currentPw}
            onChange={(e) => setCurrentPw(e.target.value)}
            placeholder="Mật khẩu tài khoản hiện tại"
            className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
          <input
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="Email thật (VD: ten@gmail.com)"
            className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />

          <button
            type="submit"
            disabled={submitting}
            className="h-11 w-full rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Đang gửi xác nhận…' : 'Gửi liên kết xác nhận'}
          </button>
        </form>

        {msg && (
          <div
            role="status"
            className={`mt-2.5 text-xs leading-relaxed font-medium ${msg.ok ? 'text-[var(--pos)]' : 'text-[var(--neg)]'}`}
          >
            {msg.text}
          </div>
        )}
      </div>
    </div>
  );
}

interface ResetPasswordModalProps {
  oobCode: string | null;
  onClose: () => void;
  onSuccessToLogin: () => void;
}

export function ResetPasswordModal({
  oobCode,
  onClose,
  onSuccessToLogin,
}: ResetPasswordModalProps) {
  const [checking, setChecking] = useState(false);
  const [targetEmail, setTargetEmail] = useState<string | null>(null);
  const [codeError, setCodeError] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const pwRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!oobCode) return;
    let active = true;
    setChecking(true);
    setTargetEmail(null);
    setCodeError('');
    setNewPw('');
    setConfirmPw('');
    setMsg(null);
    setDone(false);

    checkPasswordResetCode(oobCode)
      .then((email) => {
        if (!active) return;
        setTargetEmail(email);
        setChecking(false);
        window.setTimeout(() => pwRef.current?.focus(), 30);
      })
      .catch((err) => {
        if (!active) return;
        setCodeError(resolveAuthErrorMessage(err));
        setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [oobCode]);

  useEffect(() => {
    if (!oobCode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [oobCode, onClose]);

  if (!oobCode) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSubmitting(true);
    try {
      await completePasswordReset(oobCode, newPw, confirmPw);
      setNewPw('');
      setConfirmPw('');
      setDone(true);
      setMsg({ text: 'Đặt lại mật khẩu thành công ✓', ok: true });
    } catch (err) {
      setMsg({ text: resolveAuthErrorMessage(err), ok: false });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-pw-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[400px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="reset-pw-title" className="text-lg font-semibold">
              Đặt lại mật khẩu mới
            </h2>
            {targetEmail && !codeError && (
              <p className="mt-1 text-xs text-[var(--muted)]">Tài khoản: {targetEmail}</p>
            )}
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

        {checking && (
          <div className="mt-4 py-4 text-center text-sm text-[var(--muted)]">
            Đang kiểm tra liên kết…
          </div>
        )}

        {!checking && codeError && (
          <div className="mt-4 space-y-3">
            <div className="text-sm text-[var(--neg)]">{codeError}</div>
            <button
              type="button"
              onClick={onClose}
              className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] text-sm font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {!checking && !codeError && !done && (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <input
              ref={pwRef}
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
        )}

        {done && (
          <button
            type="button"
            onClick={onSuccessToLogin}
            className="mt-4 h-11 w-full rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            Đăng nhập ngay
          </button>
        )}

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
