import type { LucideIcon } from 'lucide-react';
import type { SharedUser } from '../lib/sharedAuth';

export type ThemeMode = 'light' | 'dark';

export type BranchId = 'chi-tieu' | 'so-no' | 'planner' | 'notes' | (string & {});

export interface ModuleContext {
  theme: ThemeMode;
  isActive: boolean;
  user: SharedUser | null;
  onNavigate: (branchId: BranchId) => void;
  onDataChange: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

export interface ModuleSummaryBadge {
  label: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'warning';
}

export interface BranchModule {
  /** Định danh duy nhất của nhánh (dùng cho route/hash và lưu trạng thái) */
  id: BranchId;
  /** Tên đầy đủ hiển thị ở đầu trang và trang Tổng quan */
  name: string;
  /** Tên ngắn gọn cho thanh điều hướng một dòng */
  shortName: string;
  /** Mô tả ngắn 1 dòng về chức năng chính của nhánh */
  description: string;
  /** Biểu tượng affordance của nhánh */
  icon: LucideIcon;
  /** Khóa lưu trữ localStorage (nếu có) để sao lưu tổng hợp */
  storageKey?: string;
  /** Đơn vị tiền tệ mặc định của nhánh */
  unitLabel?: string;
  /** Đường dẫn HTML độc lập nếu nhánh được tích hợp từ file tĩnh */
  iframeSrc?: string;
  /** Có giữ nhánh sống trong DOM khi chuyển tab hay không (giữ sync/bản nháp) */
  keepAlive?: boolean;
  /** Tùy chỉnh hiện/ẩn nhánh trong thanh điều hướng */
  enabledByDefault?: boolean;
}

export interface ChiTieuSnapshot {
  hasData: boolean;
  netWorthK: number;
  assetsK: number;
  liabilitiesK: number;
  receivableK: number;
  balanceDiffK: number;
  monthIncomeK: number;
  monthExpenseK: number;
  monthTxCount: number;
  totalTxCount: number;
  latestDate: string | null;
  recent: Array<{
    id: number;
    date: string;
    title: string;
    summary: string;
    amountK: number | null;
    kind: 'in' | 'out' | 'transfer' | 'debt' | 'other';
  }>;
}

export interface SoNoSnapshot {
  hasData: boolean;
  totalOwedVnd: number;
  activeDebtorsCount: number;
  settledCount: number;
  draftsCount: number;
  draftsTotalVnd: number;
  overdueDebtors: Array<{
    name: string;
    amountVnd: number;
    days: number;
  }>;
  topDebtors: Array<{
    name: string;
    amountVnd: number;
    days: number;
  }>;
  totalTxCount: number;
  hasBankInfo: boolean;
}

export interface WorkspaceSnapshot {
  chiTieu: ChiTieuSnapshot;
  soNo: SoNoSnapshot;
  reconciliation: {
    chiTieuReceivableVnd: number;
    soNoTotalOwedVnd: number;
    diffVnd: number;
    isSynced: boolean;
  };
  updatedAt: number;
}
