import { useCallback, useEffect, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, Wallet } from 'lucide-react';
import { AccountControls } from './components/AccountControls';
import { ChangePasswordModal, SharedAuthModal, type AuthModalMode } from './components/AuthModals';
import { ThemeSwitch } from './components/ThemeSwitch';
import {
  pushChiTieuRestoreToFirebase,
  validateChiTieuBackup,
} from './lib/chiTieuRestore';
import {
  mapAuthError,
  signOutShared,
  subscribeSharedAuth,
  type SharedUser,
} from './lib/sharedAuth';
import {
  compressQrImage,
  copyQrImageToClipboard,
  readLocalQrImage,
  SO_NO_QR_STORAGE_KEY,
  soNoQrSync,
} from './lib/soNoQrSync';
import { soNoSync, type SyncState } from './lib/soNoSync';
import {
  CHI_TIEU_STORAGE_KEY,
  exportCombinedBackup,
  parseBackupPayload,
  SO_NO_STORAGE_KEY,
} from './modules/dataReaders';
import {
  PLANNER_STORAGE_KEY,
  plannerSync,
  readLocalPlannerData,
  type PlannerData,
} from './lib/plannerSync';
import { BRANCH_MODULES, getBranchById } from './modules/registry';
import { NotesModule } from './modules/notes/NotesModule';
import { PlannerModule } from './modules/planner/PlannerModule';
import { SoChiTieuModule } from './modules/SoChiTieuModule';
import { SoNoModule } from './modules/SoNoModule';
import { applyWorkspaceTheme, getInitialTheme } from './modules/theme';
import type { BranchId, ThemeMode } from './modules/types';

const ACTIVE_BRANCH_KEY = 'so_tai_chinh_active_branch';

function getInitialBranch(): BranchId {
  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  if (hash && BRANCH_MODULES.some((m) => m.id === hash)) {
    return hash as BranchId;
  }
  try {
    const saved = localStorage.getItem(ACTIVE_BRANCH_KEY);
    if (saved && BRANCH_MODULES.some((m) => m.id === saved)) {
      return saved as BranchId;
    }
  } catch {
    // Ignore storage errors
  }
  return BRANCH_MODULES[0].id;
}

function getUnifiedSyncInfo(
  user: SharedUser | null,
  isOnline: boolean,
  chiTieuSy: { text: string; cls: string },
  soNoSyncStatus: SyncState,
  plannerSyncStatus: SyncState,
): { text: string; tone: 'ok' | 'warn' | 'err' | 'muted' } {
  if (!isOnline || soNoSyncStatus === 'offline' || plannerSyncStatus === 'offline') {
    return {
      text: '⚠ Đang mất mạng - dữ liệu tạm lưu trên máy này',
      tone: 'warn',
    };
  }
  if (!user) {
    return {
      text: 'Chưa đăng nhập: dữ liệu chỉ lưu trên máy này',
      tone: 'muted',
    };
  }
  if (chiTieuSy.cls.includes('sy-err')) {
    return {
      text: chiTieuSy.text || '⚠ Chưa đồng bộ được, sẽ thử lại',
      tone: 'err',
    };
  }
  if (soNoSyncStatus === 'ro' || plannerSyncStatus === 'ro') {
    return {
      text: '⚠ Cloud từ chối ghi (thiếu quyền)',
      tone: 'err',
    };
  }
  if (soNoSyncStatus === 'err' || plannerSyncStatus === 'err') {
    return {
      text: '⚠ Chưa lưu được lên máy chủ, sẽ thử lại',
      tone: 'err',
    };
  }
  if (chiTieuSy.cls.includes('sy-warn')) {
    return {
      text: chiTieuSy.text,
      tone: 'warn',
    };
  }
  if (
    soNoSyncStatus === 'syncing' ||
    plannerSyncStatus === 'syncing' ||
    chiTieuSy.text.includes('Đang đồng bộ')
  ) {
    return {
      text: '☁ Đang đồng bộ thay đổi lên đám mây…',
      tone: 'muted',
    };
  }
  if (
    soNoSyncStatus === 'conn' ||
    plannerSyncStatus === 'conn' ||
    chiTieuSy.text.includes('Đang kết nối')
  ) {
    return {
      text: '☁ Đang kết nối để đồng bộ…',
      tone: 'muted',
    };
  }
  return {
    text: '☁ Đã đồng bộ giữa các thiết bị',
    tone: 'muted',
  };
}

export default function App() {
  const [activeBranch, setActiveBranch] = useState<BranchId>(() => getInitialBranch());
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [reloadKeys, setReloadKeys] = useState<{ chiTieu: number; soNo: number }>({
    chiTieu: 0,
    soNo: 0,
  });

  // Shared global authentication & unified sync state
  const [user, setUser] = useState<SharedUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authModal, setAuthModal] = useState<{ open: boolean; mode: AuthModalMode }>({
    open: false,
    mode: 'login',
  });
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine !== false);
  const [soNoSyncStatus, setSoNoSyncStatus] = useState<SyncState>('out');
  const [soNoQr, setSoNoQr] = useState<string>(() => readLocalQrImage());
  const [plannerSyncStatus, setPlannerSyncStatus] = useState<SyncState>('out');
  const [plannerData, setPlannerData] = useState<PlannerData>(() => readLocalPlannerData());
  const [chiTieuSy, setChiTieuSy] = useState<{ text: string; cls: string }>({
    text: '',
    cls: '',
  });
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const showToast = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ text, tone });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  const refreshSnapshot = useCallback(() => {
    // Kept as module context hook for future branches
  }, []);

  const reloadChiTieuModule = useCallback(() => {
    setReloadKeys((prev) => ({ ...prev, chiTieu: prev.chiTieu + 1 }));
  }, []);

  const reloadSoNoModule = useCallback(() => {
    setReloadKeys((prev) => ({ ...prev, soNo: prev.soNo + 1 }));
  }, []);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let active = true;

    subscribeSharedAuth((nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthLoading(false);
    })
      .then((unsub) => {
        if (active) unsubscribe = unsub;
        else unsub();
      })
      .catch(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
      unsubscribe?.();
      soNoSync.detach();
      soNoQrSync.detach();
      plannerSync.detach();
    };
  }, []);

  useEffect(() => {
    if (authLoading) return;
    void soNoSync.attach(user, {
      onStatusChange: (status) => setSoNoSyncStatus(status),
      onRemoteApplied: () => {
        reloadSoNoModule();
        refreshSnapshot();
      },
    });
    void soNoQrSync.attach(user, (nextQr) => {
      setSoNoQr(nextQr);
    });
    void plannerSync.attach(user, {
      onStatusChange: (status) => setPlannerSyncStatus(status),
      onRemoteApplied: (nextData) => {
        setPlannerData(nextData);
      },
    });
  }, [user, authLoading, reloadSoNoModule, refreshSnapshot]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      soNoSync.handleOnline();
      plannerSync.handleOnline();
    };
    const onOffline = () => {
      setIsOnline(false);
      soNoSync.handleOffline();
      plannerSync.handleOffline();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    applyWorkspaceTheme(theme);
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_BRANCH_KEY, activeBranch);
    } catch {
      // Ignore storage errors
    }
    if (window.location.hash !== `#/${activeBranch}`) {
      window.history.replaceState(null, '', `#/${activeBranch}`);
    }
    refreshSnapshot();
  }, [activeBranch, refreshSnapshot]);

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#\/?/, '').trim();
      if (hash && BRANCH_MODULES.some((m) => m.id === hash)) {
        setActiveBranch(hash as BranchId);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === CHI_TIEU_STORAGE_KEY ||
        event.key === SO_NO_STORAGE_KEY ||
        event.key === null
      ) {
        refreshSnapshot();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [refreshSnapshot]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleOpenAuth = useCallback((mode: AuthModalMode = 'login') => {
    setAuthModal({ open: true, mode });
  }, []);

  const handleAuthenticated = useCallback(() => {
    reloadChiTieuModule();
    refreshSnapshot();
    showToast('Đã đăng nhập tài khoản chung.', 'ok');
  }, [reloadChiTieuModule, refreshSnapshot, showToast]);

  const handleSignOut = async () => {
    try {
      await signOutShared();
      reloadChiTieuModule();
      refreshSnapshot();
      showToast('Đã đăng xuất tài khoản chung.', 'ok');
    } catch (err) {
      showToast(mapAuthError(err), 'err');
    }
  };

  const handleExportAll = () => {
    exportCombinedBackup();
    showToast('Đã xuất file sao lưu chung (.json).', 'ok');
  };

  const handleImportAll = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseBackupPayload(text);
      if (!parsed.ok) {
        showToast(parsed.error || 'File sao lưu không hợp lệ.', 'err');
        return;
      }

      const hasChiTieu = parsed.chiTieu !== undefined;
      const hasSoNo = parsed.soNo !== undefined;

      if (hasChiTieu) {
        const check = validateChiTieuBackup(parsed.chiTieu);
        if (!check.ok) {
          showToast(check.error || 'Dữ liệu Sổ chi tiêu không hợp lệ.', 'err');
          return;
        }
      }

      if (user) {
        showToast('Đang khôi phục và đồng bộ lên đám mây…', 'ok');
      }

      const saveSafetyBackup = (key: string) => {
        try {
          const prev = localStorage.getItem(key);
          if (prev) localStorage.setItem(`${key}_bak`, prev);
        } catch {
          // Ignore quota errors on safety backup
        }
      };

      const restoredNames: string[] = [];

      if (hasChiTieu) {
        if (user) {
          await pushChiTieuRestoreToFirebase(user, parsed.chiTieu);
        }
        saveSafetyBackup(CHI_TIEU_STORAGE_KEY);
        localStorage.setItem(CHI_TIEU_STORAGE_KEY, JSON.stringify(parsed.chiTieu));
        restoredNames.push('Sổ chi tiêu');
      }

      if (hasSoNo) {
        saveSafetyBackup(SO_NO_STORAGE_KEY);
        await soNoSync.forcePushRestore(user, parsed.soNo);
        restoredNames.push('Sổ nợ');
      }

      if (parsed.soNoQr !== undefined) {
        saveSafetyBackup(SO_NO_QR_STORAGE_KEY);
        await soNoQrSync.forcePushRestore(user, parsed.soNoQr);
        if (!hasSoNo) restoredNames.push('Ảnh QR');
      }

      if (parsed.planner !== undefined) {
        saveSafetyBackup(PLANNER_STORAGE_KEY);
        const restoredPlanner = await plannerSync.forcePushRestore(user, parsed.planner);
        setPlannerData(restoredPlanner);
        restoredNames.push('Lịch & Việc');
      }

      // Chỉ tải lại nhánh bị ảnh hưởng SAU KHI Firebase đã xác nhận lưu xong bản khôi phục
      setReloadKeys((prev) => ({
        chiTieu: hasChiTieu ? prev.chiTieu + 1 : prev.chiTieu,
        soNo: hasSoNo ? prev.soNo + 1 : prev.soNo,
      }));
      refreshSnapshot();
      showToast(
        user
          ? `Đã khôi phục và đồng bộ: ${restoredNames.join(', ')} ✓`
          : `Đã khôi phục trên máy: ${restoredNames.join(', ')} ✓`,
        'ok',
      );
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      showToast(
        code
          ? `Khôi phục thất bại: ${mapAuthError(err)}`
          : 'Không khôi phục được lên đám mây. Kiểm tra mạng rồi thử lại.',
        'err',
      );
    }
  };

  const handleSoNoStorageWrite = useCallback((key: string, value: string) => {
    if (key === SO_NO_STORAGE_KEY) {
      soNoSync.notifyLocalWrite(value);
    }
  }, []);

  const handleChiTieuSyChange = useCallback((text: string, cls: string) => {
    setChiTieuSy((prev) => (prev.text === text && prev.cls === cls ? prev : { text, cls }));
  }, []);

  const handleQrUpload = useCallback(
    async (file: File) => {
      const { dataUrl, sizeKb } = await compressQrImage(file);
      await soNoQrSync.saveQr(user, dataUrl);
      return { sizeKb };
    },
    [user],
  );

  const handleQrDelete = useCallback(async () => {
    await soNoQrSync.removeQr(user);
  }, [user]);

  const handleQrCopy = useCallback(async () => {
    return copyQrImageToClipboard(soNoQr);
  }, [soNoQr]);

  const handlePlannerChange = useCallback(
    (updater: PlannerData | ((prev: PlannerData) => PlannerData)) => {
      setPlannerData((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        plannerSync.notifyLocalWrite(next);
        return next;
      });
    },
    [],
  );

  const currentBranchMeta = getBranchById(activeBranch);
  const unifiedSync = getUnifiedSyncInfo(
    user,
    isOnline,
    chiTieuSy,
    soNoSyncStatus,
    plannerSyncStatus,
  );

  const syncToneClass =
    unifiedSync.tone === 'err'
      ? 'text-[var(--neg)] font-medium'
      : unifiedSync.tone === 'warn'
        ? 'text-[var(--warn)] font-medium'
        : 'text-[var(--muted)]';

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--canvas)] text-[var(--ink)] md:flex-row">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex md:shrink-0 md:flex-col border-r border-[var(--line)] bg-[var(--surface)] transition-all duration-200 ${
          sidebarOpen ? 'md:w-[244px]' : 'md:w-[68px]'
        }`}
      >
        <div className="flex h-14 items-center justify-between gap-2 border-b border-[var(--line)] px-4">
          {sidebarOpen && (
            <div className="flex items-center gap-2 text-base font-semibold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0">
              <Wallet className="h-4.5 w-4.5 text-[var(--accent)]" />
              <span>Sổ Tài Chính</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? 'Thu gọn thanh nhánh' : 'Mở rộng thanh nhánh'}
            title={sidebarOpen ? 'Thu gọn thanh nhánh' : 'Mở rộng thanh nhánh'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer mx-auto md:mx-0"
          >
            {sidebarOpen ? (
              <PanelLeftClose className="h-4 w-4" />
            ) : (
              <PanelLeftOpen className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav aria-label="Danh sách tính năng" className="flex-1 space-y-1 p-3 overflow-y-auto">
          {sidebarOpen && (
            <div className="px-2.5 pb-1.5 text-[11px] font-medium text-[var(--muted)]">
              Tính năng
            </div>
          )}
          {BRANCH_MODULES.map((branch) => {
            const Icon = branch.icon;
            const isActive = activeBranch === branch.id;
            return (
              <button
                key={branch.id}
                type="button"
                onClick={() => setActiveBranch(branch.id)}
                title={!sidebarOpen ? branch.name : undefined}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[var(--accent)] text-[var(--on-accent)] font-medium'
                    : 'text-[var(--ink)] hover:bg-[var(--surface-soft)]'
                } ${!sidebarOpen ? 'justify-center px-0' : ''}`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {sidebarOpen && <span className="truncate">{branch.shortName}</span>}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="shrink-0 border-b border-[var(--line)] bg-[var(--surface)] md:hidden">
          <div className="flex h-13 items-center justify-between gap-2 px-3">
            <div className="flex min-w-0 items-center gap-1 overflow-x-auto no-scrollbar">
              {BRANCH_MODULES.map((branch) => {
                const isActive = activeBranch === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => setActiveBranch(branch.id)}
                    className={`inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                        : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {branch.shortName}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <ThemeSwitch theme={theme} onToggle={handleToggleTheme} />
              <AccountControls
                user={user}
                authLoading={authLoading}
                compact
                onOpenAuth={handleOpenAuth}
                onOpenChangePassword={() => setPwModalOpen(true)}
                onSignOut={handleSignOut}
                onExportAll={handleExportAll}
                onImportAll={handleImportAll}
              />
            </div>
          </div>

          <div
            className={`truncate border-t border-[var(--line)] px-3 py-1 text-[11px] ${syncToneClass}`}
          >
            {unifiedSync.text}
          </div>
        </header>

        {/* Desktop Top Bar — breadcrumb + unified sync status left, theme slider + auth right */}
        <header className="hidden h-14 shrink-0 items-center justify-between gap-6 border-b border-[var(--line)] bg-[var(--surface)] px-6 md:flex">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <span className="text-[var(--muted)] whitespace-nowrap shrink-0">Sổ Tài Chính</span>
            <span className="text-[var(--muted)]" aria-hidden="true">
              /
            </span>
            <span className="font-semibold text-[var(--ink)] whitespace-nowrap shrink-0">
              {currentBranchMeta.name}
            </span>
            <span className="text-[var(--muted)] px-1" aria-hidden="true">
              ·
            </span>
            <span className={`truncate text-xs ${syncToneClass}`}>{unifiedSync.text}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <ThemeSwitch theme={theme} onToggle={handleToggleTheme} />
            <AccountControls
              user={user}
              authLoading={authLoading}
              onOpenAuth={handleOpenAuth}
              onOpenChangePassword={() => setPwModalOpen(true)}
              onSignOut={handleSignOut}
              onExportAll={handleExportAll}
              onImportAll={handleImportAll}
            />
          </div>
        </header>

        {/* Keep-alive branch viewport */}
        <main className="relative min-h-0 flex-1 overflow-hidden">
          <SoChiTieuModule
            theme={theme}
            user={user}
            isActive={activeBranch === 'chi-tieu'}
            reloadKey={reloadKeys.chiTieu}
            onNavigate={setActiveBranch}
            onDataChange={refreshSnapshot}
            onOpenAuth={handleOpenAuth}
            onSyTextChange={handleChiTieuSyChange}
          />
          <SoNoModule
            theme={theme}
            user={user}
            isActive={activeBranch === 'so-no'}
            reloadKey={reloadKeys.soNo}
            qrImage={soNoQr}
            onNavigate={setActiveBranch}
            onDataChange={refreshSnapshot}
            onOpenAuth={handleOpenAuth}
            onStorageWrite={handleSoNoStorageWrite}
            onQrUpload={handleQrUpload}
            onQrDelete={handleQrDelete}
            onQrCopy={handleQrCopy}
          />
          <PlannerModule
            theme={theme}
            user={user}
            isActive={activeBranch === 'planner'}
            data={plannerData}
            onChangeData={handlePlannerChange}
            onNavigate={setActiveBranch}
            onDataChange={refreshSnapshot}
            onOpenAuth={handleOpenAuth}
          />
          <NotesModule
            theme={theme}
            user={user}
            isActive={activeBranch === 'notes'}
            data={plannerData}
            onChangeData={handlePlannerChange}
            onNavigate={setActiveBranch}
            onDataChange={refreshSnapshot}
            onOpenAuth={handleOpenAuth}
          />
        </main>
      </div>

      {/* Shared Modals */}
      <SharedAuthModal
        open={authModal.open}
        mode={authModal.mode}
        onModeChange={(mode) => setAuthModal((prev) => ({ ...prev, mode }))}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        onAuthenticated={handleAuthenticated}
      />
      <ChangePasswordModal open={pwModalOpen} onClose={() => setPwModalOpen(false)} />

      {/* Quiet status toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 z-50 rounded-xl border px-4 py-2.5 text-sm font-medium shadow-lg bg-[var(--surface)] ${
            toast.tone === 'ok'
              ? 'border-[var(--line)] text-[var(--pos)]'
              : 'border-[var(--neg)] text-[var(--neg)]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
