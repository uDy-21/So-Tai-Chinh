import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import {
  getPinCooldownSeconds,
  MAX_PIN_LENGTH,
  MIN_PIN_LENGTH,
  sanitizePinInput,
  validatePinFormat,
} from '../lib/accountPin';
import { resolveAuthErrorMessage } from '../lib/sharedAuth';
import { PasswordInput } from './PasswordInput';

type ManagePinMode = 'create' | 'change' | 'reset' | 'disable';

interface ManagePinModalProps {
  open: boolean;
  uid: string;
  hasPin: boolean;
  onClose: () => void;
  onCreatePin: (newPin: string) => Promise<void>;
  onChangePin: (currentPin: string, newPin: string) => Promise<void>;
  onResetPinWithPassword: (password: string, newPin: string) => Promise<void>;
  onDisablePin: (options: { currentPin?: string; password?: string }) => Promise<void>;
}

interface PinInputProps {
  inputRef?: React.RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  show: boolean;
  onToggleShow: () => void;
  disabled?: boolean;
  maxLength?: number;
}

function PinInput({
  inputRef,
  value,
  onChange,
  placeholder,
  show,
  onToggleShow,
  disabled,
  maxLength = MAX_PIN_LENGTH,
}: PinInputProps) {
  return (
    <div className="relative">
      <input
        ref={inputRef}
        type={show ? 'text' : 'password'}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={maxLength}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(sanitizePinInput(e.target.value, maxLength))}
        placeholder={placeholder}
        className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] pl-3.5 pr-10 text-sm tracking-[0.18em] text-[var(--ink)] placeholder:tracking-normal placeholder:text-[var(--muted)] disabled:opacity-60"
      />
      <button
        type="button"
        onClick={onToggleShow}
        tabIndex={-1}
        aria-label={show ? 'Ẩn mã PIN' : 'Hiện mã PIN'}
        className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink)] cursor-pointer"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function ManagePinModal({
  open,
  uid,
  hasPin,
  onClose,
  onCreatePin,
  onChangePin,
  onResetPinWithPassword,
  onDisablePin,
}: ManagePinModalProps) {
  const [mode, setMode] = useState<ManagePinMode>(hasPin ? 'change' : 'create');
  const [disableViaPassword, setDisableViaPassword] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [password, setPassword] = useState('');
  const [showPins, setShowPins] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const wasOpenForUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      wasOpenForUidRef.current = null;
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      return;
    }
    if (wasOpenForUidRef.current === uid) return;
    wasOpenForUidRef.current = uid;
    setMode(hasPin ? 'change' : 'create');
    setDisableViaPassword(false);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPassword('');
    setShowPins(false);
    setMsg(null);
    setCooldown(getPinCooldownSeconds(uid));
    const t = window.setTimeout(() => firstInputRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open, hasPin, uid]);

  useEffect(() => {
    if (!open || cooldown <= 0) return;
    const t = window.setInterval(() => {
      const next = getPinCooldownSeconds(uid);
      setCooldown(next);
      if (next <= 0) window.clearInterval(t);
    }, 500);
    return () => window.clearInterval(t);
  }, [open, cooldown, uid]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const switchMode = (nextMode: ManagePinMode) => {
    setMode(nextMode);
    setDisableViaPassword(false);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPassword('');
    setMsg(null);
    setCooldown(getPinCooldownSeconds(uid));
    window.setTimeout(() => firstInputRef.current?.focus(), 20);
  };

  const scheduleClose = () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(onClose, 900);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    if (mode === 'create' || mode === 'change' || mode === 'reset') {
      const check = validatePinFormat(newPin);
      if (!check.ok) {
        setMsg({ text: check.error || 'Mã PIN không hợp lệ.', ok: false });
        return;
      }
      if (newPin !== confirmPin) {
        setMsg({ text: 'Hai mã PIN mới không khớp.', ok: false });
        return;
      }
    }

    if (mode === 'change') {
      if (!currentPin) {
        setMsg({ text: 'Vui lòng nhập mã PIN hiện tại.', ok: false });
        return;
      }
      if (currentPin === newPin) {
        setMsg({ text: 'Mã PIN mới phải khác mã PIN hiện tại.', ok: false });
        return;
      }
      const left = getPinCooldownSeconds(uid);
      if (left > 0) {
        setCooldown(left);
        setMsg({ text: `Nhập sai nhiều lần. Vui lòng thử lại sau ${left}s.`, ok: false });
        return;
      }
    }

    if (mode === 'disable' && !disableViaPassword) {
      if (!currentPin) {
        setMsg({ text: 'Vui lòng nhập mã PIN hiện tại để tắt.', ok: false });
        return;
      }
      const left = getPinCooldownSeconds(uid);
      if (left > 0) {
        setCooldown(left);
        setMsg({ text: `Nhập sai nhiều lần. Vui lòng thử lại sau ${left}s.`, ok: false });
        return;
      }
    }

    if ((mode === 'reset' || (mode === 'disable' && disableViaPassword)) && !password) {
      setMsg({ text: 'Vui lòng nhập mật khẩu tài khoản.', ok: false });
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'create') {
        await onCreatePin(newPin);
        setMsg({ text: 'Tạo mã PIN thành công ✓', ok: true });
      } else if (mode === 'change') {
        await onChangePin(currentPin, newPin);
        setMsg({ text: 'Đổi mã PIN thành công ✓', ok: true });
      } else if (mode === 'reset') {
        await onResetPinWithPassword(password, newPin);
        setMsg({ text: 'Đã đặt lại mã PIN thành công ✓', ok: true });
      } else {
        await onDisablePin(
          disableViaPassword ? { password } : { currentPin },
        );
        setMsg({ text: 'Đã tắt mã PIN ✓', ok: true });
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPassword('');
      scheduleClose();
    } catch (err) {
      setCooldown(getPinCooldownSeconds(uid));
      const code = (err as { code?: string } | null)?.code;
      const isWrongPassword =
        code === 'auth/wrong-password' || code === 'auth/invalid-credential';
      const message = isWrongPassword
        ? 'Mật khẩu tài khoản không đúng.'
        : resolveAuthErrorMessage(err);
      setMsg({ text: message, ok: false });
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === 'create'
      ? 'Tạo mã PIN'
      : mode === 'change'
        ? 'Đổi mã PIN'
        : mode === 'reset'
          ? 'Đặt lại mã PIN'
          : 'Tắt mã PIN';

  const subtitle =
    mode === 'create'
      ? `Thiết lập mã PIN ${MIN_PIN_LENGTH}–${MAX_PIN_LENGTH} chữ số để dùng chung cho các tính năng bảo vệ trên Sổ Tài Chính.`
      : mode === 'change'
        ? `Nhập mã PIN hiện tại và mã PIN mới (${MIN_PIN_LENGTH}–${MAX_PIN_LENGTH} chữ số).`
        : mode === 'reset'
          ? 'Xác nhận bằng mật khẩu tài khoản để đặt mã PIN mới.'
          : 'Xác nhận để gỡ bỏ mã PIN khỏi tài khoản này.';

  const submitLabel =
    mode === 'create'
      ? 'Tạo mã PIN'
      : mode === 'change'
        ? 'Lưu mã PIN mới'
        : mode === 'reset'
          ? 'Lưu mã PIN mới'
          : 'Xác nhận tắt mã PIN';

  const isPinLocked =
    cooldown > 0 && (mode === 'change' || (mode === 'disable' && !disableViaPassword));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-pin-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[400px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-soft)] text-[var(--accent)]">
              {mode === 'create' ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <LockKeyhole className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2 id="manage-pin-title" className="text-lg font-semibold leading-tight">
                {title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{subtitle}</p>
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
          {mode === 'change' && (
            <PinInput
              inputRef={firstInputRef}
              value={currentPin}
              onChange={setCurrentPin}
              placeholder="Mã PIN hiện tại"
              show={showPins}
              onToggleShow={() => setShowPins((s) => !s)}
              disabled={submitting || isPinLocked}
            />
          )}

          {mode === 'reset' && (
            <PasswordInput
              ref={firstInputRef}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={submitting}
              placeholder="Mật khẩu tài khoản hiện tại"
              className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] disabled:opacity-60"
            />
          )}

          {mode === 'disable' &&
            (disableViaPassword ? (
              <PasswordInput
                ref={firstInputRef}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                placeholder="Mật khẩu tài khoản hiện tại"
                className="h-11 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3.5 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] disabled:opacity-60"
              />
            ) : (
              <PinInput
                inputRef={firstInputRef}
                value={currentPin}
                onChange={setCurrentPin}
                placeholder="Mã PIN hiện tại"
                show={showPins}
                onToggleShow={() => setShowPins((s) => !s)}
                disabled={submitting || isPinLocked}
              />
            ))}

          {(mode === 'create' || mode === 'change' || mode === 'reset') && (
            <>
              <PinInput
                inputRef={mode === 'create' ? firstInputRef : undefined}
                value={newPin}
                onChange={setNewPin}
                placeholder={`Mã PIN mới (${MIN_PIN_LENGTH}–${MAX_PIN_LENGTH} chữ số)`}
                show={showPins}
                onToggleShow={() => setShowPins((s) => !s)}
                disabled={submitting}
              />
              <PinInput
                value={confirmPin}
                onChange={setConfirmPin}
                placeholder="Nhập lại mã PIN mới"
                show={showPins}
                onToggleShow={() => setShowPins((s) => !s)}
                disabled={submitting}
              />
            </>
          )}

          <button
            type="submit"
            disabled={submitting || isPinLocked}
            className={`h-11 w-full rounded-xl px-4 text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
              mode === 'disable'
                ? 'bg-[var(--neg)] text-white hover:opacity-90'
                : 'bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent-hover)]'
            }`}
          >
            {submitting
              ? 'Đang lưu…'
              : isPinLocked
                ? `Thử lại sau ${cooldown}s`
                : submitLabel}
          </button>
        </form>

        {hasPin && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            {mode === 'change' && (
              <>
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Quên mã PIN?
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('disable')}
                  className="font-medium text-[var(--neg)] hover:underline cursor-pointer"
                >
                  Tắt mã PIN
                </button>
              </>
            )}

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('change')}
                className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                Quay lại đổi bằng PIN cũ
              </button>
            )}

            {mode === 'disable' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setDisableViaPassword((v) => !v);
                    setCurrentPin('');
                    setPassword('');
                    setMsg(null);
                  }}
                  className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  {disableViaPassword ? 'Dùng mã PIN hiện tại' : 'Dùng mật khẩu tài khoản'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('change')}
                  className="font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:underline cursor-pointer"
                >
                  Hủy
                </button>
              </>
            )}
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

interface VerifyPinModalProps {
  open: boolean;
  uid: string;
  pinLength: number | null;
  title?: string;
  description?: string;
  confirmLabel?: string;
  onVerify: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  onCancel: () => void;
  onSuccess: () => void;
}

export function VerifyPinModal({
  open,
  uid,
  pinLength,
  title = 'Nhập mã PIN',
  description = 'Vui lòng nhập mã PIN của bạn để tiếp tục.',
  confirmLabel = 'Xác nhận',
  onVerify,
  onCancel,
  onSuccess,
}: VerifyPinModalProps) {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setPin('');
    setShowPin(false);
    setError('');
    setCooldown(getPinCooldownSeconds(uid));
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open, uid]);

  useEffect(() => {
    if (!open || cooldown <= 0) return;
    const t = window.setInterval(() => {
      const next = getPinCooldownSeconds(uid);
      setCooldown(next);
      if (next <= 0) window.clearInterval(t);
    }, 500);
    return () => window.clearInterval(t);
  }, [open, cooldown, uid]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const left = getPinCooldownSeconds(uid);
    if (left > 0) {
      setCooldown(left);
      setError(`Nhập sai nhiều lần. Vui lòng thử lại sau ${left}s.`);
      return;
    }
    if (!pin) {
      setError('Vui lòng nhập mã PIN.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await onVerify(pin);
      if (result.ok) {
        setPin('');
        onSuccess();
      } else {
        setCooldown(getPinCooldownSeconds(uid));
        setPin('');
        setError(result.error || 'Mã PIN không đúng.');
        window.setTimeout(() => inputRef.current?.focus(), 20);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const maxLen = pinLength && pinLength >= MIN_PIN_LENGTH ? pinLength : MAX_PIN_LENGTH;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-pin-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-[360px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 text-[var(--ink)] shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-soft)] text-[var(--accent)]">
              <LockKeyhole className="h-4 w-4" />
            </div>
            <div>
              <h2 id="verify-pin-title" className="text-lg font-semibold leading-tight">
                {title}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Đóng"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <PinInput
            inputRef={inputRef}
            value={pin}
            onChange={setPin}
            placeholder={pinLength ? `Nhập ${pinLength} chữ số` : `Nhập ${MIN_PIN_LENGTH}–${MAX_PIN_LENGTH} chữ số`}
            show={showPin}
            onToggleShow={() => setShowPin((s) => !s)}
            disabled={submitting || cooldown > 0}
            maxLength={maxLen}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-10 flex-1 rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] px-3 text-sm font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || cooldown > 0}
              className="h-10 flex-1 rounded-xl bg-[var(--accent)] px-3 text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Đang kiểm tra…' : cooldown > 0 ? `${cooldown}s` : confirmLabel}
            </button>
          </div>
        </form>

        {error && (
          <div role="status" className="mt-2.5 text-xs font-medium text-[var(--neg)]">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
