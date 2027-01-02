import { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Grid3x3,
  LayoutGrid,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  PlannerEvent,
  PlannerTask,
  TaskCategory,
  TaskPriority,
  TaskRepeat,
} from '../../lib/plannerSync';
import {
  formatDateHeading,
  formatEventTimeLabel,
  formatMonthTitle,
  getMonthGrid,
  getPriorityLabel,
  getRepeatLabel,
  getTodayISO,
  makeId,
  occursOnDate,
  parseQuickTime,
  PRIORITY_OPTIONS,
  PRIORITY_ORDER,
  REPEAT_OPTIONS,
  TASK_CATEGORIES,
  WEEKDAY_HEADERS,
} from './utils';

type CalendarLayout = 'grid' | 'compact';
const CALENDAR_LAYOUT_KEY = 'planner_calendar_layout';

interface DayItems {
  dayTasks: PlannerTask[];
  dayEvents: PlannerEvent[];
  taskPending: number;
}

const EMPTY_DAY_ITEMS: DayItems = {
  dayTasks: [],
  dayEvents: [],
  taskPending: 0,
};

function compareDayTasks(a: PlannerTask, b: PlannerTask): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (a.time && b.time) return a.time.localeCompare(b.time);
  if (a.time) return -1;
  if (b.time) return 1;
  return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
}

function buildDayItemsMap(
  cells: Array<{ iso: string }>,
  tasks: PlannerTask[],
  events: PlannerEvent[],
): Map<string, DayItems> {
  const map = new Map<string, DayItems>();

  for (const cell of cells) {
    const dayEvents = events
      .filter((ev) => occursOnDate(ev, cell.iso))
      .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99'));
    const dayTasks = tasks.filter((t) => occursOnDate(t, cell.iso)).sort(compareDayTasks);
    if (dayEvents.length === 0 && dayTasks.length === 0) continue;
    map.set(cell.iso, {
      dayTasks,
      dayEvents,
      taskPending: dayTasks.filter((t) => !t.done).length,
    });
  }

  return map;
}

function getInitialLayout(): CalendarLayout {
  try {
    const saved = localStorage.getItem(CALENDAR_LAYOUT_KEY);
    if (saved === 'grid' || saved === 'compact') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'grid';
}

interface CalendarPaneProps {
  tasks: PlannerTask[];
  events: PlannerEvent[];
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  onAddTask: (task: PlannerTask) => void;
  onToggleTask: (taskId: string) => void;
  onUpdateTask: (task: PlannerTask) => void;
  onDeleteTask: (taskId: string) => void;
  onAddEvent: (event: PlannerEvent) => void;
  onUpdateEvent: (event: PlannerEvent) => void;
  onDeleteEvent: (eventId: string) => void;
}

export function CalendarPane({
  tasks,
  events,
  selectedDate,
  onSelectDate,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
}: CalendarPaneProps) {
  const todayISO = getTodayISO();
  const initialYear = Number(selectedDate.slice(0, 4)) || new Date().getFullYear();
  const initialMonth0 = (Number(selectedDate.slice(5, 7)) || new Date().getMonth() + 1) - 1;

  const [layout, setLayout] = useState<CalendarLayout>(() => getInitialLayout());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialYear);
  const [viewMonth0, setViewMonth0] = useState(initialMonth0);

  // Quick-add state
  const [addKind, setAddKind] = useState<'task' | 'event'>('task');
  const [draftTitle, setDraftTitle] = useState('');
  const [showOpts, setShowOpts] = useState(true);
  const [draftTime, setDraftTime] = useState('');
  const [draftEndTime, setDraftEndTime] = useState('');
  const [draftPriority, setDraftPriority] = useState<TaskPriority>('normal');
  const [draftRepeat, setDraftRepeat] = useState<TaskRepeat>('none');
  const [draftCategory, setDraftCategory] = useState<TaskCategory>('Cá nhân');

  // Inline edit state
  const [editingTask, setEditingTask] = useState<PlannerTask | null>(null);
  const [editingEvent, setEditingEvent] = useState<PlannerEvent | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CALENDAR_LAYOUT_KEY, layout);
    } catch {
      // Ignore storage errors
    }
  }, [layout]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const cells = useMemo(() => getMonthGrid(viewYear, viewMonth0), [viewYear, viewMonth0]);

  const dayItemsMap = useMemo(
    () => buildDayItemsMap(cells, tasks, events),
    [cells, tasks, events],
  );
  const { dayTasks, dayEvents, taskPending: pendingDayCount } =
    dayItemsMap.get(selectedDate) || EMPTY_DAY_ITEMS;

  const goPrevMonth = () => {
    if (viewMonth0 === 0) {
      setViewYear((y) => y - 1);
      setViewMonth0(11);
    } else {
      setViewMonth0((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth0 === 11) {
      setViewYear((y) => y + 1);
      setViewMonth0(0);
    } else {
      setViewMonth0((m) => m + 1);
    }
  };

  const goToday = () => {
    const t = getTodayISO();
    setViewYear(Number(t.slice(0, 4)));
    setViewMonth0(Number(t.slice(5, 7)) - 1);
    onSelectDate(t);
  };

  const handleSelectCell = (cell: { iso: string; inMonth: boolean }, openPanel: boolean) => {
    onSelectDate(cell.iso);
    setEditingTask(null);
    setEditingEvent(null);
    if (!cell.inMonth) {
      setViewYear(Number(cell.iso.slice(0, 4)));
      setViewMonth0(Number(cell.iso.slice(5, 7)) - 1);
    }
    if (openPanel) setDrawerOpen(true);
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickTime(draftTitle);
    if (!parsed.title) return;

    const finalTime = draftTime || parsed.time;

    if (addKind === 'task') {
      onAddTask({
        id: makeId('t'),
        title: parsed.title,
        date: selectedDate,
        time: finalTime,
        done: false,
        priority: draftPriority,
        repeat: draftRepeat,
        category: draftCategory,
        note: '',
        createdAt: Date.now(),
      });
    } else {
      onAddEvent({
        id: makeId('e'),
        title: parsed.title,
        date: selectedDate,
        startTime: finalTime,
        endTime: draftEndTime,
        repeat: draftRepeat,
        category: draftCategory,
        note: '',
        createdAt: Date.now(),
      });
    }

    setDraftTitle('');
    setDraftTime('');
    setDraftEndTime('');
  };

  // Shared Day Agenda & Quick Add panel (used inline in "Dạng số" and in slide-over drawer in "Dạng ô")
  const renderDayPanelContent = (showCloseButton: boolean) => (
    <>
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--line)]">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">
            {formatDateHeading(selectedDate)}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--muted)] tabular-nums">
            {pendingDayCount} việc chưa xong
            <span aria-hidden="true"> · </span>
            {dayEvents.length} sự kiện
          </p>
        </div>
        {showCloseButton && (
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            aria-label="Đóng bảng ngày"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Quick add form */}
      <form onSubmit={handleQuickAdd} className="mt-3 space-y-2">
        <div className="flex items-center gap-1 rounded-lg bg-[var(--surface-soft)] p-0.5 w-fit">
          <button
            type="button"
            onClick={() => setAddKind('task')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              addKind === 'task'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Việc cần làm
          </button>
          <button
            type="button"
            onClick={() => setAddKind('event')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              addKind === 'event'
                ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            Sự kiện
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder={
              addKind === 'task'
                ? 'Thêm việc… (VD: 14:30 Gọi khách)'
                : 'Thêm sự kiện… (VD: 19:00 Ăn tối)'
            }
            className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
          <button
            type="button"
            onClick={() => setShowOpts((o) => !o)}
            aria-label="Tùy chọn chi tiết"
            title="Tùy chọn giờ, lặp lại, ưu tiên"
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
              showOpts
                ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--surface-soft)]'
                : 'border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="submit"
            aria-label="Thêm"
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-sm font-medium text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap cursor-pointer"
          >
            {addKind === 'task' ? <Plus className="h-4 w-4" /> : <CalendarPlus className="h-4 w-4" />}
            <span>Thêm</span>
          </button>
        </div>

        {showOpts && (
          <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
            <label className="flex flex-col gap-1 text-[var(--muted)]">
              {addKind === 'task' ? 'Giờ' : 'Bắt đầu'}
              <input
                type="time"
                value={draftTime}
                onChange={(e) => setDraftTime(e.target.value)}
                className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-xs text-[var(--ink)] tabular-nums"
              />
            </label>

            {addKind === 'event' ? (
              <label className="flex flex-col gap-1 text-[var(--muted)]">
                Kết thúc
                <input
                  type="time"
                  value={draftEndTime}
                  onChange={(e) => setDraftEndTime(e.target.value)}
                  className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-xs text-[var(--ink)] tabular-nums"
                />
              </label>
            ) : (
              <label className="flex flex-col gap-1 text-[var(--muted)]">
                Ưu tiên
                <select
                  value={draftPriority}
                  onChange={(e) => setDraftPriority(e.target.value as TaskPriority)}
                  className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-xs text-[var(--ink)]"
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="flex flex-col gap-1 text-[var(--muted)]">
              Lặp lại
              <select
                value={draftRepeat}
                onChange={(e) => setDraftRepeat(e.target.value as TaskRepeat)}
                className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-xs text-[var(--ink)]"
              >
                {REPEAT_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-[var(--muted)]">
              Nhóm
              <select
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value as TaskCategory)}
                className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-xs text-[var(--ink)]"
              >
                {TASK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </form>

      {/* Events section */}
      {dayEvents.length > 0 && (
        <div className="mt-4">
          <div className="pb-1.5 text-xs font-medium text-[var(--muted)]">Sự kiện</div>
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {dayEvents.map((ev) => {
              const isEditing = editingEvent?.id === ev.id;
              if (isEditing && editingEvent) {
                return (
                  <div key={ev.id} className="space-y-2 py-2.5">
                    <input
                      type="text"
                      value={editingEvent.title}
                      onChange={(e) => setEditingEvent({ ...editingEvent, title: e.target.value })}
                      className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 text-sm text-[var(--ink)]"
                    />
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <input
                        type="time"
                        value={editingEvent.startTime}
                        onChange={(e) =>
                          setEditingEvent({ ...editingEvent, startTime: e.target.value })
                        }
                        className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)] tabular-nums"
                      />
                      <input
                        type="time"
                        value={editingEvent.endTime}
                        onChange={(e) =>
                          setEditingEvent({ ...editingEvent, endTime: e.target.value })
                        }
                        className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)] tabular-nums"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingEvent(null)}
                        className="h-7 rounded-md px-2.5 text-xs text-[var(--muted)] hover:bg-[var(--surface-soft)] cursor-pointer"
                      >
                        Huỷ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingEvent.title.trim()) {
                            onUpdateEvent({ ...editingEvent, title: editingEvent.title.trim() });
                          }
                          setEditingEvent(null);
                        }}
                        className="h-7 rounded-md bg-[var(--accent)] px-3 text-xs font-medium text-[var(--on-accent)] cursor-pointer"
                      >
                        Lưu
                      </button>
                    </div>
                  </div>
                );
              }

              const timeLabel = formatEventTimeLabel(ev);
              const repeatLabel = getRepeatLabel(ev.repeat);

              return (
                <div
                  key={ev.id}
                  className="group flex items-start justify-between gap-2 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--ink)]">{ev.title}</div>
                    <div className="mt-0.5 text-xs text-[var(--muted)] tabular-nums">
                      <span className="text-[var(--warn)] font-medium">{timeLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{ev.category}</span>
                      {repeatLabel && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{repeatLabel}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => setEditingEvent(ev)}
                      aria-label="Sửa sự kiện"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEvent(ev.id)}
                      aria-label="Xóa sự kiện"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--neg)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tasks section */}
      <div className="mt-4">
        <div className="pb-1.5 text-xs font-medium text-[var(--muted)]">Việc cần làm</div>
        {dayTasks.length === 0 ? (
          <div className="border-t border-[var(--line)] py-6 text-center text-sm text-[var(--muted)]">
            Chưa có việc nào trong ngày này.
          </div>
        ) : (
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {dayTasks.map((task) => {
              const isEditing = editingTask?.id === task.id;
              if (isEditing && editingTask) {
                return (
                  <div key={task.id} className="space-y-2 py-2.5">
                    <input
                      type="text"
                      value={editingTask.title}
                      onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                      className="h-8 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 text-sm text-[var(--ink)]"
                    />
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <input
                        type="date"
                        value={editingTask.date}
                        onChange={(e) => setEditingTask({ ...editingTask, date: e.target.value })}
                        className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)] tabular-nums"
                      />
                      <input
                        type="time"
                        value={editingTask.time}
                        onChange={(e) => setEditingTask({ ...editingTask, time: e.target.value })}
                        className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)] tabular-nums"
                      />
                      <select
                        value={editingTask.priority}
                        onChange={(e) =>
                          setEditingTask({
                            ...editingTask,
                            priority: e.target.value as TaskPriority,
                          })
                        }
                        className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)]"
                      >
                        {PRIORITY_OPTIONS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editingTask.repeat}
                        onChange={(e) =>
                          setEditingTask({
                            ...editingTask,
                            repeat: e.target.value as TaskRepeat,
                          })
                        }
                        className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)]"
                      >
                        {REPEAT_OPTIONS.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingTask(null)}
                        className="h-7 rounded-md px-2.5 text-xs text-[var(--muted)] hover:bg-[var(--surface-soft)] cursor-pointer"
                      >
                        Huỷ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingTask.title.trim()) {
                            onUpdateTask({ ...editingTask, title: editingTask.title.trim() });
                          }
                          setEditingTask(null);
                        }}
                        className="h-7 rounded-md bg-[var(--accent)] px-3 text-xs font-medium text-[var(--on-accent)] cursor-pointer"
                      >
                        Lưu
                      </button>
                    </div>
                  </div>
                );
              }

              const metaParts = [
                task.time,
                getPriorityLabel(task.priority),
                getRepeatLabel(task.repeat),
                task.category,
              ].filter(Boolean);

              return (
                <div key={task.id} className="group flex items-start gap-2.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id)}
                    aria-label={task.done ? 'Bỏ đánh dấu xong' : 'Đánh dấu hoàn thành'}
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                      task.done
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                        : task.priority === 'high'
                          ? 'border-[var(--neg)] hover:bg-[var(--surface-soft)]'
                          : 'border-[var(--line)] hover:border-[var(--accent)]'
                    }`}
                  >
                    {task.done && <Check className="h-3.5 w-3.5" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm leading-snug ${
                        task.done ? 'text-[var(--muted)] line-through' : 'text-[var(--ink)]'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[var(--muted)] tabular-nums">
                      {metaParts.map((part, idx) => (
                        <span key={`${task.id}-m-${idx}`} className="inline-flex items-center gap-1.5">
                          {idx > 0 && <span aria-hidden="true">·</span>}
                          <span
                            className={
                              part === 'Ưu tiên cao' && !task.done
                                ? 'text-[var(--neg)] font-medium'
                                : undefined
                            }
                          >
                            {part}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => setEditingTask(task)}
                      aria-label="Sửa việc"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label="Xóa việc"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--neg)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );

  // Shared calendar top toolbar (Month title, Today, Prev/Next, Dạng ô / Dạng số toggle)
  const renderCalendarHeader = () => (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <h2 className="text-base font-semibold tracking-tight text-[var(--ink)] tabular-nums whitespace-nowrap">
          {formatMonthTitle(viewYear, viewMonth0)}
        </h2>
        <button
          type="button"
          onClick={goToday}
          className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Hôm nay
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Tháng trước"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Tháng sau"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* View toggle: icon-only Dạng ô (Google Calendar) <-> Dạng số (compact dots) */}
      <div
        role="group"
        aria-label="Kiểu hiển thị lịch"
        className="flex items-center gap-0.5 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-0.5"
      >
        <button
          type="button"
          onClick={() => setLayout('grid')}
          aria-pressed={layout === 'grid'}
          aria-label="Dạng ô"
          title="Dạng ô"
          className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
            layout === 'grid'
              ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          <LayoutGrid className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            setLayout('compact');
          }}
          aria-pressed={layout === 'compact'}
          aria-label="Dạng số"
          title="Dạng số"
          className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
            layout === 'compact'
              ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
              : 'text-[var(--muted)] hover:text-[var(--ink)]'
          }`}
        >
          <Grid3x3 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  // ==============================================================
  // VIEW 1: Google Calendar-style full-width month cell grid
  // ==============================================================
  if (layout === 'grid') {
    return (
      <>
        <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-3 sm:p-5">
          {renderCalendarHeader()}

          {/* Month Grid */}
          <div className="overflow-hidden rounded-xl border border-[var(--line)]">
            <div className="grid grid-cols-7 border-b border-[var(--line)] bg-[var(--surface-soft)] text-center text-xs font-medium text-[var(--muted)]">
              {WEEKDAY_HEADERS.map((wd, idx) => (
                <div
                  key={wd}
                  className={`py-2 ${idx < 6 ? 'border-r border-[var(--line)]' : ''}`}
                >
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {cells.map((cell, idx) => {
                const isToday = cell.iso === todayISO;
                const isSelected = cell.iso === selectedDate && drawerOpen;
                const col = idx % 7;
                const row = Math.floor(idx / 7);
                const info = dayItemsMap.get(cell.iso);
                const combinedItems: Array<
                  | { kind: 'event'; item: PlannerEvent }
                  | { kind: 'task'; item: PlannerTask }
                > = [];

                if (info) {
                  for (const ev of info.dayEvents) combinedItems.push({ kind: 'event', item: ev });
                  for (const t of info.dayTasks) combinedItems.push({ kind: 'task', item: t });
                }

                const visibleItems = combinedItems.slice(0, 3);
                const extraCount = combinedItems.length - visibleItems.length;

                return (
                  <div
                    key={cell.iso}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectCell(cell, true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectCell(cell, true);
                      }
                    }}
                    aria-label={`${cell.day}/${cell.iso.slice(5, 7)}/${cell.iso.slice(0, 4)}`}
                    className={`flex min-h-[76px] sm:min-h-[112px] flex-col p-1 sm:p-1.5 text-left transition-colors cursor-pointer ${
                      col < 6 ? 'border-r border-[var(--line)]' : ''
                    } ${row < 5 ? 'border-b border-[var(--line)]' : ''} ${
                      isSelected
                        ? 'bg-[var(--surface-soft)] ring-1 ring-inset ring-[var(--accent)]'
                        : cell.inMonth
                          ? 'bg-[var(--surface)] hover:bg-[var(--surface-soft)]/70'
                          : 'bg-[var(--surface-soft)]/50 hover:bg-[var(--surface-soft)]'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between px-0.5">
                      <span
                        className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs tabular-nums ${
                          isToday
                            ? 'bg-[var(--accent)] font-semibold text-[var(--on-accent)]'
                            : cell.inMonth
                              ? 'font-medium text-[var(--ink)]'
                              : 'text-[var(--muted)] opacity-55'
                        }`}
                      >
                        {cell.day}
                      </span>
                    </div>

                    {/* Desktop: readable event/task bars */}
                    <div className="hidden sm:flex flex-1 flex-col gap-0.5 overflow-hidden">
                      {visibleItems.map((entry) => {
                        if (entry.kind === 'event') {
                          const ev = entry.item;
                          return (
                            <div
                              key={ev.id}
                              title={`${ev.startTime ? `${ev.startTime} ` : ''}${ev.title}`}
                              className="truncate rounded px-1.5 py-0.5 text-[11px] leading-tight text-[var(--ink)] bg-[var(--warn)]/15"
                            >
                              {ev.startTime && (
                                <span className="mr-1 font-medium text-[var(--warn)] tabular-nums">
                                  {ev.startTime}
                                </span>
                              )}
                              <span>{ev.title}</span>
                            </div>
                          );
                        }

                        const task = entry.item;
                        return (
                          <div
                            key={task.id}
                            title={`${task.time ? `${task.time} ` : ''}${task.title}`}
                            className={`flex items-center gap-1 truncate rounded px-1.5 py-0.5 text-[11px] leading-tight ${
                              task.done
                                ? 'bg-[var(--surface-soft)] text-[var(--muted)] line-through'
                                : 'bg-[var(--accent)]/14 text-[var(--ink)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleTask(task.id);
                              }}
                              aria-label={task.done ? 'Bỏ đánh dấu xong' : 'Đánh dấu hoàn thành'}
                              className={`inline-flex h-3 w-3 shrink-0 items-center justify-center rounded-[3px] border cursor-pointer ${
                                task.done
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]'
                                  : task.priority === 'high'
                                    ? 'border-[var(--neg)]'
                                    : 'border-[var(--accent)]'
                              }`}
                            >
                              {task.done && <Check className="h-2.5 w-2.5" />}
                            </button>
                            <span className="truncate">
                              {task.time && (
                                <span className="mr-1 text-[var(--muted)] tabular-nums">
                                  {task.time}
                                </span>
                              )}
                              {task.title}
                            </span>
                          </div>
                        );
                      })}
                      {extraCount > 0 && (
                        <div className="px-1 pt-0.5 text-[11px] font-medium text-[var(--muted)] tabular-nums">
                          +{extraCount} mục nữa
                        </div>
                      )}
                    </div>

                    {/* Mobile: compact indicator dots / count inside cells */}
                    <div className="mt-auto flex flex-wrap items-center gap-1 px-0.5 pb-0.5 sm:hidden">
                      {info && info.dayEvents.length > 0 && (
                        <span className="text-[10px] font-medium text-[var(--warn)] tabular-nums">
                          {info.dayEvents.length}sk
                        </span>
                      )}
                      {info && info.taskPending > 0 && (
                        <span className="text-[10px] font-medium text-[var(--accent)] tabular-nums">
                          {info.taskPending}v
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]/30 border border-[var(--accent)]/60" aria-hidden="true" />
                Việc cần làm
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--warn)]/30 border border-[var(--warn)]/60" aria-hidden="true" />
                Sự kiện lịch
              </span>
            </div>
            <span>Bấm vào một ô ngày để xem hoặc thêm mới</span>
          </div>
        </section>

        {/* Slide-over Day Detail Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-40 flex justify-end">
            <div
              className="absolute inset-0 bg-black/35 backdrop-blur-[1px]"
              onClick={() => setDrawerOpen(false)}
              aria-hidden="true"
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label={`Chi tiết ${formatDateHeading(selectedDate)}`}
              className="relative z-10 flex h-full w-full max-w-[420px] flex-col overflow-y-auto border-l border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5 shadow-2xl"
            >
              {renderDayPanelContent(true)}
            </aside>
          </div>
        )}
      </>
    );
  }

  // ==============================================================
  // VIEW 2: Compact numbered dot grid + side-by-side day agenda
  // ==============================================================
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(340px,1fr)] lg:items-start">
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        {renderCalendarHeader()}

        <div className="grid grid-cols-7 gap-1 pb-2 text-center text-xs font-medium text-[var(--muted)]">
          {WEEKDAY_HEADERS.map((wd) => (
            <div key={wd}>{wd}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((cell) => {
            const isSelected = cell.iso === selectedDate;
            const isToday = cell.iso === todayISO;
            const info = dayItemsMap.get(cell.iso);
            const hasPending = Boolean(info?.taskPending);
            const hasEvent = Boolean(info?.dayEvents.length);

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => handleSelectCell(cell, false)}
                aria-label={`${cell.day}/${cell.iso.slice(5, 7)}/${cell.iso.slice(0, 4)}`}
                aria-pressed={isSelected}
                className={`flex h-12 sm:h-14 flex-col items-center justify-center gap-1 rounded-xl text-sm tabular-nums transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--accent)] text-[var(--on-accent)] font-semibold'
                    : isToday
                      ? 'border border-[var(--accent)] bg-[var(--surface-soft)] text-[var(--accent)] font-semibold'
                      : cell.inMonth
                        ? 'text-[var(--ink)] hover:bg-[var(--surface-soft)]'
                        : 'text-[var(--muted)] opacity-45 hover:bg-[var(--surface-soft)]'
                }`}
              >
                <span>{cell.day}</span>
                <span className="flex h-1.5 items-center gap-1" aria-hidden="true">
                  {hasPending && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-[var(--on-accent)]' : 'bg-[var(--accent)]'
                      }`}
                    />
                  )}
                  {hasEvent && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-[var(--on-accent)] opacity-75' : 'bg-[var(--warn)]'
                      }`}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[var(--line)] pt-3 text-xs text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
            Việc cần làm
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--warn)]" aria-hidden="true" />
            Sự kiện lịch
          </span>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        {renderDayPanelContent(false)}
      </section>
    </div>
  );
}
