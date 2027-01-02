import { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  PlannerTask,
  TaskCategory,
  TaskPriority,
  TaskRepeat,
} from '../../lib/plannerSync';
import {
  addDaysISO,
  formatDateCompact,
  getPriorityLabel,
  getRepeatLabel,
  getTodayISO,
  makeId,
  parseQuickTime,
  PRIORITY_OPTIONS,
  PRIORITY_ORDER,
  REPEAT_OPTIONS,
  TASK_CATEGORIES,
} from './utils';

type TaskFilter = 'today' | 'upcoming' | 'inbox' | 'done';

function matchesTaskFilter(
  task: PlannerTask,
  filter: TaskFilter,
  categoryFilter: TaskCategory | 'Tất cả',
  todayISO: string,
): boolean {
  if (categoryFilter !== 'Tất cả' && task.category !== categoryFilter) return false;
  if (filter === 'done') return task.done;
  if (task.done) return false;
  if (filter === 'inbox') return !task.date;
  if (filter === 'today') return Boolean(task.date) && task.date <= todayISO;
  return Boolean(task.date) && task.date > todayISO;
}

function compareTasks(a: PlannerTask, b: PlannerTask, filter: TaskFilter): number {
  if (filter === 'done') return (b.completedAt || 0) - (a.completedAt || 0);
  if (a.date !== b.date) return (a.date || '9999').localeCompare(b.date || '9999');
  if (a.time !== b.time) return (a.time || '99:99').localeCompare(b.time || '99:99');
  return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
}

function getEmptyTaskMessage(filter: TaskFilter): string {
  switch (filter) {
    case 'today':
      return 'Không còn việc nào tồn đọng cho hôm nay.';
    case 'upcoming':
      return 'Chưa có việc nào được xếp cho những ngày tới.';
    case 'inbox':
      return 'Hộp chờ đang trống — thêm việc chưa xếp ngày tại đây.';
    case 'done':
      return 'Chưa có việc nào được đánh dấu hoàn thành.';
  }
}

interface TaskPaneProps {
  tasks: PlannerTask[];
  onAddTask: (task: PlannerTask) => void;
  onToggleTask: (taskId: string) => void;
  onUpdateTask: (task: PlannerTask) => void;
  onDeleteTask: (taskId: string) => void;
}

export function TaskPane({
  tasks,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
}: TaskPaneProps) {
  const todayISO = getTodayISO();
  const [filter, setFilter] = useState<TaskFilter>('today');
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'Tất cả'>('Tất cả');

  const [draftTitle, setDraftTitle] = useState('');
  const [draftDate, setDraftDate] = useState(todayISO);
  const [draftPriority, setDraftPriority] = useState<TaskPriority>('normal');
  const [draftRepeat, setDraftRepeat] = useState<TaskRepeat>('none');
  const [draftCategory, setDraftCategory] = useState<TaskCategory>('Cá nhân');
  const [editing, setEditing] = useState<PlannerTask | null>(null);

  const counts = useMemo(() => {
    let today = 0;
    let upcoming = 0;
    let inbox = 0;
    let done = 0;
    for (const t of tasks) {
      if (t.done) {
        done += 1;
      } else if (!t.date) {
        inbox += 1;
      } else if (t.date <= todayISO) {
        today += 1;
      } else {
        upcoming += 1;
      }
    }
    return { today, upcoming, inbox, done };
  }, [tasks, todayISO]);

  const filteredTasks = useMemo(
    () =>
      tasks
        .filter((t) => matchesTaskFilter(t, filter, categoryFilter, todayISO))
        .sort((a, b) => compareTasks(a, b, filter)),
    [tasks, filter, categoryFilter, todayISO],
  );

  const handleFilterChange = (next: TaskFilter) => {
    setFilter(next);
    if (next === 'today') setDraftDate(todayISO);
    else if (next === 'upcoming') setDraftDate(addDaysISO(todayISO, 1));
    else if (next === 'inbox') setDraftDate('');
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickTime(draftTitle);
    if (!parsed.title) return;

    onAddTask({
      id: makeId('t'),
      title: parsed.title,
      date: draftDate,
      time: parsed.time,
      done: false,
      priority: draftPriority,
      repeat: draftRepeat,
      category: draftCategory,
      note: '',
      createdAt: Date.now(),
    });
    setDraftTitle('');
  };

  const filterTabs: Array<{ id: TaskFilter; label: string; count: number }> = [
    { id: 'today', label: 'Hôm nay', count: counts.today },
    { id: 'upcoming', label: 'Sắp tới', count: counts.upcoming },
    { id: 'inbox', label: 'Hộp chờ', count: counts.inbox },
    { id: 'done', label: 'Đã xong', count: counts.done },
  ];

  return (
    <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[var(--surface-soft)] p-1 no-scrollbar">
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleFilterChange(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="tabular-nums text-[11px] opacity-75">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <select
          aria-label="Lọc theo nhóm"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as TaskCategory | 'Tất cả')}
          className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 text-xs text-[var(--ink)]"
        >
          <option value="Tất cả">Tất cả nhóm</option>
          {TASK_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Quick add bar */}
      {filter !== 'done' && (
        <form onSubmit={handleAdd} className="mt-4 flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Thêm việc mới… (VD: 09:00 Thanh toán tiền điện)"
            className="h-10 min-w-[200px] flex-1 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
          <input
            type="date"
            aria-label="Ngày đến hạn"
            value={draftDate}
            onChange={(e) => setDraftDate(e.target.value)}
            className="h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 text-xs text-[var(--ink)] tabular-nums"
          />
          <select
            aria-label="Ưu tiên"
            value={draftPriority}
            onChange={(e) => setDraftPriority(e.target.value as TaskPriority)}
            className="h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 text-xs text-[var(--ink)]"
          >
            {PRIORITY_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Lặp lại"
            value={draftRepeat}
            onChange={(e) => setDraftRepeat(e.target.value as TaskRepeat)}
            className="h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 text-xs text-[var(--ink)]"
          >
            {REPEAT_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Nhóm"
            value={draftCategory}
            onChange={(e) => setDraftCategory(e.target.value as TaskCategory)}
            className="h-10 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 text-xs text-[var(--ink)]"
          >
            {TASK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-sm font-medium text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Thêm việc
          </button>
        </form>
      )}

      {/* Task list */}
      <div className="mt-4 divide-y divide-[var(--line)] border-t border-[var(--line)]">
        {filteredTasks.length === 0 ? (
          <div className="py-10 text-center text-sm text-[var(--muted)]">
            {getEmptyTaskMessage(filter)}
          </div>
        ) : (
          filteredTasks.map((task) => {
            const isEditing = editing?.id === task.id;
            if (isEditing && editing) {
              return (
                <div key={task.id} className="space-y-2.5 py-3">
                  <input
                    type="text"
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 text-sm text-[var(--ink)]"
                  />
                  <div className="flex flex-wrap gap-2 text-xs">
                    <input
                      type="date"
                      value={editing.date}
                      onChange={(e) => setEditing({ ...editing, date: e.target.value })}
                      className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)] tabular-nums"
                    />
                    <input
                      type="time"
                      value={editing.time}
                      onChange={(e) => setEditing({ ...editing, time: e.target.value })}
                      className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)] tabular-nums"
                    />
                    <select
                      value={editing.priority}
                      onChange={(e) =>
                        setEditing({ ...editing, priority: e.target.value as TaskPriority })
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
                      value={editing.repeat}
                      onChange={(e) =>
                        setEditing({ ...editing, repeat: e.target.value as TaskRepeat })
                      }
                      className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)]"
                    >
                      {REPEAT_OPTIONS.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={editing.category}
                      onChange={(e) =>
                        setEditing({ ...editing, category: e.target.value as TaskCategory })
                      }
                      className="h-8 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2 text-[var(--ink)]"
                    >
                      {TASK_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    {editing.date && (
                      <button
                        type="button"
                        onClick={() => setEditing({ ...editing, date: '' })}
                        className="h-8 rounded-lg px-2 text-[var(--muted)] hover:bg-[var(--surface-soft)] cursor-pointer"
                      >
                        Đưa về hộp chờ
                      </button>
                    )}
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="h-8 rounded-md px-3 text-xs text-[var(--muted)] hover:bg-[var(--surface-soft)] cursor-pointer"
                    >
                      Huỷ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editing.title.trim()) {
                          onUpdateTask({ ...editing, title: editing.title.trim() });
                        }
                        setEditing(null);
                      }}
                      className="h-8 rounded-md bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--on-accent)] cursor-pointer"
                    >
                      Lưu thay đổi
                    </button>
                  </div>
                </div>
              );
            }

            const isOverdue = !task.done && Boolean(task.date) && task.date < todayISO;
            const dateText = formatDateCompact(task.date);
            const priorityText = getPriorityLabel(task.priority);
            const repeatText = getRepeatLabel(task.repeat);

            return (
              <div key={task.id} className="group flex items-start gap-3 py-3">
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
                    <span className={isOverdue ? 'text-[var(--neg)] font-medium' : undefined}>
                      {isOverdue ? `Quá hạn (${dateText})` : dateText}
                    </span>
                    {task.time && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{task.time}</span>
                      </>
                    )}
                    {priorityText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            task.priority === 'high' && !task.done
                              ? 'text-[var(--neg)] font-medium'
                              : undefined
                          }
                        >
                          {priorityText}
                        </span>
                      </>
                    )}
                    {repeatText && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{repeatText}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{task.category}</span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => setEditing(task)}
                    aria-label="Sửa việc"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label="Xóa việc"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--neg)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
