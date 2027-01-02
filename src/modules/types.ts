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

export interface BranchModule {
  /** Định danh duy nhất của nhánh (dùng cho route/hash và lưu trạng thái) */
  id: BranchId;
  /** Tên đầy đủ hiển thị ở thanh tiêu đề */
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
