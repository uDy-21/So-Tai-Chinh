import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { PlannerData, PlannerNote, PlannerTask } from '../../lib/plannerSync';
import { NotesPane } from '../planner/NotesPane';
import { getTodayISO, makeId } from '../planner/utils';
import type { ModuleContext } from '../types';

interface NotesModuleProps extends ModuleContext {
  data: PlannerData;
  onChangeData: (updater: PlannerData | ((prev: PlannerData) => PlannerData)) => void;
}

interface UndoState {
  message: string;
  previous: PlannerData;
}

export function NotesModule({ isActive, data, onChangeData }: NotesModuleProps) {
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

  const handleScratchpadChange = (text: string) => {
    onChangeData((prev) => ({ ...prev, scratchpad: text }));
  };

  const handleAddNote = (note: PlannerNote) => {
    onChangeData((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
  };

  const handlePromoteScratchToNote = (note: PlannerNote) => {
    onChangeData((prev) => ({
      ...prev,
      scratchpad: '',
      notes: [note, ...prev.notes],
    }));
  };

  const handleUpdateNote = (updated: PlannerNote) => {
    onChangeData((prev) => ({
      ...prev,
      notes: prev.notes.map((n) => (n.id === updated.id ? updated : n)),
    }));
  };

  const handleDeleteNote = (noteId: string) => {
    const target = data.notes.find((n) => n.id === noteId);
    if (!target) return;
    showUndo(`Đã xóa ghi chú “${target.title || 'Không tiêu đề'}”`, data);
    onChangeData((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== noteId) }));
  };

  const handleConvertLineToTask = (lineText: string) => {
    const clean = lineText.trim();
    if (!clean) return;
    const todayISO = getTodayISO();
    const task: PlannerTask = {
      id: makeId('t'),
      title: clean,
      date: todayISO,
      time: '',
      done: false,
      priority: 'normal',
      repeat: 'none',
      category: 'Cá nhân',
      note: '',
      createdAt: Date.now(),
    };
    showUndo(`Đã thêm “${clean}” sang Lịch & Việc hôm nay`, data);
    onChangeData((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
  };

  const pinnedCount = data.notes.filter((n) => n.pinned).length;

  return (
    <div
      className={`h-full w-full overflow-y-auto bg-[var(--canvas)] ${isActive ? 'block' : 'hidden'}`}
      aria-hidden={!isActive}
    >
      <div className="mx-auto max-w-[1120px] px-3 py-4 pb-16 sm:px-6 sm:py-5">
        <div className="mb-5">
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--ink)]">
            Ghi chú
          </h1>
          <p className="mt-0.5 text-xs text-[var(--muted)] tabular-nums">
            {data.notes.length} ghi chú đã lưu
            {pinnedCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                {pinnedCount} đã ghim
              </>
            )}
          </p>
        </div>

        <NotesPane
          scratchpad={data.scratchpad}
          notes={data.notes}
          onScratchpadChange={handleScratchpadChange}
          onAddNote={handleAddNote}
          onPromoteScratchToNote={handlePromoteScratchToNote}
          onUpdateNote={handleUpdateNote}
          onDeleteNote={handleDeleteNote}
          onConvertLineToTask={handleConvertLineToTask}
        />
      </div>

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
