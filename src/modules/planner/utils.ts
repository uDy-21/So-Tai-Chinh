import type { TaskCategory, TaskPriority, TaskRepeat } from '../../lib/plannerSync';

export const TASK_CATEGORIES: TaskCategory[] = ['Cá nhân', 'Công việc', 'Tài chính', 'Khác'];

export const PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string }> = [
  { value: 'low', label: 'Thấp' },
  { value: 'normal', label: 'Bình thường' },
  { value: 'high', label: 'Cao' },
];

export const REPEAT_OPTIONS: Array<{ value: TaskRepeat; label: string }> = [
  { value: 'none', label: 'Không lặp' },
  { value: 'daily', label: 'Hằng ngày' },
  { value: 'weekly', label: 'Hằng tuần' },
  { value: 'monthly', label: 'Hằng tháng' },
];

export const PRIORITY_ORDER: Record<TaskPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

export function formatEventTimeLabel(event: { startTime: string; endTime: string }): string {
  if (!event.startTime) return 'Cả ngày';
  return event.endTime ? `${event.startTime} – ${event.endTime}` : event.startTime;
}

export const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const WEEKDAY_NAMES_VI = [
  'Chủ nhật',
  'Thứ hai',
  'Thứ ba',
  'Thứ tư',
  'Thứ năm',
  'Thứ sáu',
  'Thứ bảy',
];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function getNextRepeatDate(iso: string, repeat: TaskRepeat): string {
  if (!iso || repeat === 'none') return iso;
  if (repeat === 'daily') return addDaysISO(iso, 1);
  if (repeat === 'weekly') return addDaysISO(iso, 7);

  // monthly — giữ ngày gốc, tự lùi về ngày cuối tháng nếu tháng mới thiếu ngày (vd: 31/1 -> 28/2)
  const [y, m, day] = iso.split('-').map(Number);
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const lastDay = new Date(nextYear, nextMonth, 0).getDate();
  return `${nextYear}-${pad2(nextMonth)}-${pad2(Math.min(day, lastDay))}`;
}

export function occursOnDate(
  item: { date: string; repeat: TaskRepeat },
  targetISO: string,
): boolean {
  if (!item.date) return false;
  if (item.date === targetISO) return true;
  if (item.repeat === 'none') return false;
  if (targetISO < item.date) return false;

  if (item.repeat === 'daily') return true;

  const start = parseISODate(item.date);
  const target = parseISODate(targetISO);

  if (item.repeat === 'weekly') {
    const diffDays = Math.round((target.getTime() - start.getTime()) / 86_400_000);
    return diffDays % 7 === 0;
  }

  // monthly: khớp ngày, hoặc nếu start là 31 thì tháng thiếu ngày sẽ khớp vào ngày cuối tháng
  const startDay = start.getDate();
  const targetLastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const effectiveDay = Math.min(startDay, targetLastDay);
  return target.getDate() === effectiveDay;
}

export function formatMonthTitle(year: number, monthIndex0: number): string {
  return `Tháng ${monthIndex0 + 1} / ${year}`;
}

export function formatDateHeading(iso: string): string {
  if (!iso) return 'Hộp chờ';
  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);
  const yesterday = addDaysISO(today, -1);
  const d = parseISODate(iso);
  const dayStr = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
  const wd = WEEKDAY_NAMES_VI[d.getDay()];

  if (iso === today) return `Hôm nay · ${wd}, ${dayStr}`;
  if (iso === tomorrow) return `Ngày mai · ${wd}, ${dayStr}`;
  if (iso === yesterday) return `Hôm qua · ${wd}, ${dayStr}`;
  return `${wd}, ${dayStr}`;
}

export function formatDateCompact(iso: string): string {
  if (!iso) return 'Chưa xếp ngày';
  const today = getTodayISO();
  if (iso === today) return 'Hôm nay';
  if (iso === addDaysISO(today, 1)) return 'Ngày mai';
  if (iso === addDaysISO(today, -1)) return 'Hôm qua';
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export function getMonthGrid(year: number, monthIndex0: number): Array<{
  iso: string;
  day: number;
  inMonth: boolean;
}> {
  const firstDay = new Date(year, monthIndex0, 1);
  // Tuần bắt đầu từ Thứ 2 (Mon = 0 ... Sun = 6)
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex0, 1 - startOffset);

  const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      iso: toISODate(cur),
      day: cur.getDate(),
      inMonth: cur.getMonth() === monthIndex0,
    });
  }
  return cells;
}

export function getPriorityLabel(priority: TaskPriority): string {
  if (priority === 'high') return 'Ưu tiên cao';
  if (priority === 'low') return 'Ưu tiên thấp';
  return '';
}

export function getRepeatLabel(repeat: TaskRepeat): string {
  if (repeat === 'daily') return 'Hằng ngày';
  if (repeat === 'weekly') return 'Hằng tuần';
  if (repeat === 'monthly') return 'Hằng tháng';
  return '';
}

/**
 * Hỗ trợ nhập nhanh tự nhận diện giờ (VD: "14:30 Họp nhóm" -> time="14:30", title="Họp nhóm").
 */
export function parseQuickTime(input: string): { title: string; time: string } {
  const trimmed = input.trim();
  const match = trimmed.match(/^(?:(\d{1,2}):(\d{2})\s+)(.+)$/);
  if (!match) return { title: trimmed, time: '' };
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
    return { title: match[3].trim(), time: `${pad2(h)}:${pad2(m)}` };
  }
  return { title: trimmed, time: '' };
}

export function formatTimeAgo(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60_000);
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} giờ trước`;
  const d = new Date(ts);
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}
