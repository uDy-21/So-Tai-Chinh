import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ManagePinModal, VerifyPinModal } from '../components/PinModals';
import {
  accountPinSync,
  createPinRecord,
  getPinCooldownSeconds,
  recordFailedPinAttempt,
  resetPinAttempts,
  verifyPinAgainstRecord,
  type StoredPinRecord,
} from './accountPin';
import { verifyCurrentUserPassword, type SharedUser } from './sharedAuth';

export interface PinVerificationOptions {
  title?: string;
  description?: string;
  confirmLabel?: string;
}

interface AccountPinContextValue {
  hasPin: boolean;
  pinLength: number | null;
  pinReady: boolean;
  openPinSettings: () => void;
  verifyPin: (pin: string) => Promise<boolean>;
  requestPinVerification: (options?: PinVerificationOptions) => Promise<boolean>;
}

const AccountPinContext = createContext<AccountPinContextValue>({
  hasPin: false,
  pinLength: null,
  pinReady: false,
  openPinSettings: () => {},
  verifyPin: async () => false,
  requestPinVerification: async () => false,
});

export function useAccountPin(): AccountPinContextValue {
  return useContext(AccountPinContext);
}

interface PinProviderProps {
  user: SharedUser | null;
  onToast: (text: string, tone?: 'ok' | 'err') => void;
  children: ReactNode;
}

export function PinProvider({ user, onToast, children }: PinProviderProps) {
  const [pinRecord, setPinRecord] = useState<StoredPinRecord | null>(null);
  const [pinReady, setPinReady] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);

  const [verifyState, setVerifyState] = useState<{
    open: boolean;
    options: PinVerificationOptions;
  }>({ open: false, options: {} });
  const verifyResolverRef = useRef<((ok: boolean) => void) | null>(null);

  useEffect(() => {
    void accountPinSync.attach(user, (record, ready) => {
      setPinRecord(record);
      setPinReady(ready);
    });
    if (!user) {
      setManageOpen(false);
      if (verifyResolverRef.current) {
        verifyResolverRef.current(false);
        verifyResolverRef.current = null;
      }
      setVerifyState({ open: false, options: {} });
    }
    return () => {
      accountPinSync.detach();
    };
  }, [user]);

  const checkCurrentPin = useCallback(
    async (pin: string): Promise<{ ok: boolean; error?: string }> => {
      if (!user || !pinRecord) {
        return { ok: false, error: 'Tài khoản chưa thiết lập mã PIN.' };
      }
      const cooldown = getPinCooldownSeconds(user.uid);
      if (cooldown > 0) {
        return { ok: false, error: `Nhập sai nhiều lần. Vui lòng thử lại sau ${cooldown}s.` };
      }
      const matched = await verifyPinAgainstRecord(pin, pinRecord);
      if (matched) {
        resetPinAttempts(user.uid);
        return { ok: true };
      }
      const { remainingTries, cooldownSeconds } = recordFailedPinAttempt(user.uid);
      if (cooldownSeconds > 0) {
        return {
          ok: false,
          error: `Nhập sai quá số lần. Vui lòng thử lại sau ${cooldownSeconds}s.`,
        };
      }
      return {
        ok: false,
        error: `Mã PIN không đúng (còn ${remainingTries} lần thử).`,
      };
    },
    [user, pinRecord],
  );

  const verifyPin = useCallback(
    async (pin: string): Promise<boolean> => {
      const res = await checkCurrentPin(pin);
      return res.ok;
    },
    [checkCurrentPin],
  );

  const openPinSettings = useCallback(() => {
    if (!user) {
      onToast('Vui lòng đăng nhập để quản lý mã PIN.', 'err');
      return;
    }
    setManageOpen(true);
  }, [user, onToast]);

  const requestPinVerification = useCallback(
    (options: PinVerificationOptions = {}): Promise<boolean> => {
      if (!user || !pinRecord) {
        return Promise.resolve(false);
      }
      if (verifyResolverRef.current) {
        verifyResolverRef.current(false);
        verifyResolverRef.current = null;
      }
      return new Promise<boolean>((resolve) => {
        verifyResolverRef.current = resolve;
        setVerifyState({ open: true, options });
      });
    },
    [user, pinRecord],
  );

  const resolveVerify = useCallback((ok: boolean) => {
    const resolver = verifyResolverRef.current;
    verifyResolverRef.current = null;
    setVerifyState({ open: false, options: {} });
    resolver?.(ok);
  }, []);

  const handleCreatePin = useCallback(
    async (newPin: string) => {
      if (!user) throw { message: 'Bạn chưa đăng nhập.' };
      const record = await createPinRecord(newPin);
      await accountPinSync.savePinRecord(user, record);
      setPinRecord(record);
      resetPinAttempts(user.uid);
      onToast('Đã tạo mã PIN bảo vệ tài khoản.', 'ok');
    },
    [user, onToast],
  );

  const handleChangePin = useCallback(
    async (currentPin: string, newPin: string) => {
      if (!user) throw { message: 'Bạn chưa đăng nhập.' };
      const check = await checkCurrentPin(currentPin);
      if (!check.ok) {
        throw { message: check.error || 'Mã PIN hiện tại không đúng.' };
      }
      const record = await createPinRecord(newPin);
      await accountPinSync.savePinRecord(user, record);
      setPinRecord(record);
      resetPinAttempts(user.uid);
      onToast('Đã cập nhật mã PIN mới.', 'ok');
    },
    [user, checkCurrentPin, onToast],
  );

  const handleResetPinWithPassword = useCallback(
    async (password: string, newPin: string) => {
      if (!user) throw { message: 'Bạn chưa đăng nhập.' };
      await verifyCurrentUserPassword(password);
      const record = await createPinRecord(newPin);
      await accountPinSync.savePinRecord(user, record);
      setPinRecord(record);
      resetPinAttempts(user.uid);
      onToast('Đã đặt lại mã PIN thành công.', 'ok');
    },
    [user, onToast],
  );

  const handleDisablePin = useCallback(
    async (options: { currentPin?: string; password?: string }) => {
      if (!user) throw { message: 'Bạn chưa đăng nhập.' };
      if (options.password !== undefined) {
        await verifyCurrentUserPassword(options.password);
      } else {
        const check = await checkCurrentPin(options.currentPin || '');
        if (!check.ok) {
          throw { message: check.error || 'Mã PIN hiện tại không đúng.' };
        }
      }
      await accountPinSync.removePinRecord(user);
      setPinRecord(null);
      resetPinAttempts(user.uid);
      onToast('Đã tắt mã PIN.', 'ok');
    },
    [user, checkCurrentPin, onToast],
  );

  const value = useMemo<AccountPinContextValue>(
    () => ({
      hasPin: Boolean(pinRecord),
      pinLength: pinRecord?.length ?? null,
      pinReady,
      openPinSettings,
      verifyPin,
      requestPinVerification,
    }),
    [pinRecord, pinReady, openPinSettings, verifyPin, requestPinVerification],
  );

  return (
    <AccountPinContext.Provider value={value}>
      {children}
      {user && (
        <>
          <ManagePinModal
            open={manageOpen}
            uid={user.uid}
            hasPin={Boolean(pinRecord)}
            onClose={() => setManageOpen(false)}
            onCreatePin={handleCreatePin}
            onChangePin={handleChangePin}
            onResetPinWithPassword={handleResetPinWithPassword}
            onDisablePin={handleDisablePin}
          />
          <VerifyPinModal
            open={verifyState.open}
            uid={user.uid}
            pinLength={pinRecord?.length ?? null}
            title={verifyState.options.title}
            description={verifyState.options.description}
            confirmLabel={verifyState.options.confirmLabel}
            onVerify={checkCurrentPin}
            onCancel={() => resolveVerify(false)}
            onSuccess={() => resolveVerify(true)}
          />
        </>
      )}
    </AccountPinContext.Provider>
  );
}
