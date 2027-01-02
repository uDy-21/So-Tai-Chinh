import { BookOpen, CalendarCheck2, HandCoins, NotebookPen } from 'lucide-react';
import { PLANNER_STORAGE_KEY } from '../lib/plannerSync';
import { CHI_TIEU_STORAGE_KEY, SO_NO_STORAGE_KEY } from './dataReaders';
import { CHI_TIEU_URL } from './SoChiTieuModule';
import { SO_NO_URL } from './SoNoModule';
import type { BranchModule } from './types';

/**
 * DANH SÁCH ĐĂNG KÝ NHÁNH (MODULE REGISTRY)
 * -------------------------------------------------------------------
 * Khi cần thêm tính năng mới sau này (ví dụ: Sổ tiết kiệm, Đầu tư,
 * Quản lý thẻ tín dụng, Quỹ nhóm...), chỉ cần:
 *   1. Tạo file module mới trong src/modules/<TenModule>.tsx
 *   2. Thêm một mục vào mảng BRANCH_MODULES bên dưới
 *   3. Gắn render tương ứng trong src/App.tsx
 */
export const BRANCH_MODULES: BranchModule[] = [
  {
    id: 'chi-tieu',
    name: 'Sổ chi tiêu',
    shortName: 'Sổ chi tiêu',
    description: 'Bút toán kép bằng lệnh tiếng Việt, bảng cân đối kế toán, thống kê và đồng bộ đám mây.',
    icon: BookOpen,
    storageKey: CHI_TIEU_STORAGE_KEY,
    unitLabel: 'Nghìn đồng',
    iframeSrc: CHI_TIEU_URL,
    keepAlive: true,
    enabledByDefault: true,
  },
  {
    id: 'so-no',
    name: 'Sổ nợ',
    shortName: 'Sổ nợ',
    description: 'Ghi nháp, chia đều hoá đơn, theo dõi quá hạn, báo cáo nợ và tạo mã VietQR.',
    icon: HandCoins,
    storageKey: SO_NO_STORAGE_KEY,
    unitLabel: 'Đồng (VND)',
    iframeSrc: SO_NO_URL,
    keepAlive: true,
    enabledByDefault: true,
  },
  {
    id: 'planner',
    name: 'Lịch & Việc',
    shortName: 'Lịch & Việc',
    description: 'Lịch tháng, danh sách việc cần làm và việc lặp lại đồng bộ đám mây.',
    icon: CalendarCheck2,
    storageKey: PLANNER_STORAGE_KEY,
    keepAlive: true,
    enabledByDefault: true,
  },
  {
    id: 'notes',
    name: 'Ghi chú',
    shortName: 'Ghi chú',
    description: 'Nháp nhanh tự lưu, danh sách ghi chú ghim và tìm kiếm đồng bộ đám mây.',
    icon: NotebookPen,
    storageKey: PLANNER_STORAGE_KEY,
    keepAlive: true,
    enabledByDefault: true,
  },
];

export const FEATURE_BRANCHES = BRANCH_MODULES;

export function getBranchById(id: string): BranchModule {
  return BRANCH_MODULES.find((m) => m.id === id) || BRANCH_MODULES[0];
}
