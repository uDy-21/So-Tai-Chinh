import { useEffect, useRef, useState } from 'react';
import { CalendarDays, CheckSquare, RotateCcw } from 'lucide-react';
import type { PlannerData, PlannerEvent, PlannerTask } from '../../lib/plannerSync';
import type { ModuleContext } from '../types';
import { CalendarPane } from './CalendarPane';
import { TaskPane } from './TaskPane';
import {
  formatDateCompact,
  getNextRepeatDate,
  getTodayISO,
} from './utils';

type PlannerView = 'calendar' | 'tasks';

interface PlannerModuleProps extends ModuleContext {
  data: PlannerData;
  onChangeData: (updater: PlannerData | ((prev: PlannerData) => PlannerData)) => void;
}

interface UndoState {
  message: string;
  previous: PlannerData;
}

export function PlannerModule({ isActive, data, onChangeData }: PlannerModuleProps) {
  const [view, setView] = useState<PlannerView>('calendar');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO());
  const [undoState, setUndoState] = useState<UndoState | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const showUndo = (message: string, previous: PlannerData) => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoState({ message, previous });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoState(null);
      undoTimerRef.current = null;
    }, 4500);
  };

  const handleUndo = () => {
    if (!undoState) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    onChangeData(undoState.previous);
    setUndoState(null);
  };

  const handleAddTask = (task: PlannerTask) => {
    onChangeData((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
  };

  const handleToggleTask = (taskId: string) => {
    const target = data.tasks.find((t) => t.id === taskId);
    if (!target) return;

    // Việc lặp lại khi tick hoàn thành -> đẩy sang kỳ tiếp theo thay vì biến mất
    if (!target.done && target.repeat !== 'none' && target.date) {
      const nextDate = getNextRepeatDate(target.date, target.repeat);
      showUndo(
        `Đã xong “${target.title}” · chuyển sang ${formatDateCompact(nextDate)}`,
        data,
      );
      onChangeData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId ? { ...t, date: nextDate, done: false } : t,
        ),
      }));
      return;
    }

    onChangeData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              done: !t.done,
              completedAt: !t.done ? Date.now() : undefined,
            }
          : t,
      ),
    }));
  };

  const handleUpdateTask = (updated: PlannerTask) => {
    onChangeData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
    }));
  };

  const handleDeleteTask = (taskId: string) => {
    const target = data.tasks.find((t) => t.id === taskId);
    if (!target) return;
    showUndo(`Đã xóa việc “${target.title}”`, data);
    onChangeData((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) }));
  };

  const handleAddEvent = (ev: PlannerEvent) => {
    onChangeData((prev) => ({ ...prev, events: [...prev.events, ev] }));
  };

  const handleUpdateEvent = (updated: PlannerEvent) => {
    onChangeData((prev) => ({
      ...prev,
      events: prev.events.map((ev) => (ev.id === updated.id ? updated : ev)),
    }));
  };

  const handleDeleteEvent = (eventId: string) => {
    const target = data.events.find((ev) => ev.id === eventId);
    if (!target) return;
    showUndo(`Đã xóa sự kiện “${target.title}”`, data);
    onChangeData((prev) => ({ ...prev, events: prev.events.filter((ev) => ev.id !== eventId) }));
  };

  const todayISO = getTodayISO();
  const todayPending = data.tasks.filter((t) => !t.done && t.date && t.date <= todayISO).length;
  const openTasksCount = data.tasks.filter((t) => !t.done).length;

  const tabs: Array<{ id: PlannerView; label: string; icon: typeof CalendarDays }> = [
    { id: 'calendar', label: 'Lịch', icon: CalendarDays },
    { id: 'tasks', label: 'Việc cần làm', icon: CheckSquare },
  ];

  return (
    <div
      className={`h-full w-full overflow-y-auto bg-[var(--canvas)] ${isActive ? 'block' : 'hidden'}`}
      aria-hidden={!isActive}
    >
      <div className="mx-auto max-w-[1120px] px-3 py-4 pb-16 sm:px-6 sm:py-5">
        {/* Module Header & View Tabs */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-[var(--ink)]">
              Lịch & Việc
            </h1>
            <p className="mt-0.5 text-xs text-[var(--muted)] tabular-nums">
              {todayPending} việc cần làm hôm nay
              <span aria-hidden="true"> · </span>
              {openTasksCount} đang mở
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Chế độ xem Lịch & Việc"
            className="flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = view === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setView(tab.id)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                      : 'text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Active View */}
        {view === 'calendar' && (
          <CalendarPane
            tasks={data.tasks}
            events={data.events}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onAddTask={handleAddTask}
            onToggleTask={handleToggleTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onAddEvent={handleAddEvent}
            onUpdateEvent={handleUpdateEvent}
            onDeleteEvent={handleDeleteEvent}
          />
        )}

        {view === 'tasks' && (
          <TaskPane
            tasks={data.tasks}
            onAddTask={handleAddTask}
            onToggleTask={handleToggleTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
          />
        )}
      </div>

      {/* Non-blocking Undo Toast */}
      {undoState && isActive && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-sm shadow-lg"
        >
          <span className="max-w-[260px] truncate text-[var(--ink)] sm:max-w-[380px]">
            {undoState.message}
          </span>
          <button
            type="button"
            onClick={handleUndo}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--accent)] hover:underline whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Hoàn tác
          </button>
        </div>
      )}
    </div>
  );
}
