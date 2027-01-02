import { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  FilePlus2,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { PlannerNote } from '../../lib/plannerSync';
import { formatTimeAgo, makeId } from './utils';

interface NotesPaneProps {
  scratchpad: string;
  notes: PlannerNote[];
  onScratchpadChange: (text: string) => void;
  onAddNote: (note: PlannerNote) => void;
  onPromoteScratchToNote: (note: PlannerNote) => void;
  onUpdateNote: (note: PlannerNote) => void;
  onDeleteNote: (noteId: string) => void;
  onConvertLineToTask: (lineText: string) => void;
}

function getSelectedOrFirstLine(el: HTMLTextAreaElement | null, fullText: string): string {
  if (el) {
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end > start) {
      return fullText.slice(start, end).trim();
    }
    const before = fullText.lastIndexOf('\n', start - 1);
    const after = fullText.indexOf('\n', start);
    const line = fullText.slice(before === -1 ? 0 : before + 1, after === -1 ? fullText.length : after);
    if (line.trim()) return line.trim().replace(/^[-*•\[\]xX\s]+/, '').trim();
  }
  const first = fullText
    .split('\n')
    .map((l) => l.trim().replace(/^[-*•\[\]xX\s]+/, '').trim())
    .find(Boolean);
  return first || '';
}

export function NotesPane({
  scratchpad,
  notes,
  onScratchpadChange,
  onAddNote,
  onPromoteScratchToNote,
  onUpdateNote,
  onDeleteNote,
  onConvertLineToTask,
}: NotesPaneProps) {
  const [search, setSearch] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const scratchRef = useRef<HTMLTextAreaElement | null>(null);
  const noteBodyRef = useRef<HTMLTextAreaElement | null>(null);

  const sortedNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (!q) return true;
        return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [notes, search]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === activeNoteId) || null,
    [notes, activeNoteId],
  );

  const handleSaveScratchToNote = () => {
    const raw = scratchpad.trim();
    if (!raw) return;
    const lines = raw.split('\n');
    const title = lines[0].trim().slice(0, 60) || 'Ghi chú nhanh';
    const body = lines.length > 1 ? lines.slice(1).join('\n').trim() : raw;
    const created: PlannerNote = {
      id: makeId('n'),
      title,
      body,
      pinned: false,
      updatedAt: Date.now(),
    };
    onPromoteScratchToNote(created);
    setActiveNoteId(created.id);
  };

  const handleCreateNote = () => {
    const created: PlannerNote = {
      id: makeId('n'),
      title: 'Ghi chú mới',
      body: '',
      pinned: false,
      updatedAt: Date.now(),
    };
    onAddNote(created);
    setActiveNoteId(created.id);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
      {/* Left: Instant Scratchpad */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">
            Nháp nhanh
          </h2>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const line = getSelectedOrFirstLine(scratchRef.current, scratchpad);
                if (line) onConvertLineToTask(line);
              }}
              disabled={!scratchpad.trim()}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-2.5 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--accent)] disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <CheckSquare className="h-3.5 w-3.5 text-[var(--accent)]" />
              Dòng → Việc
            </button>
            <button
              type="button"
              onClick={handleSaveScratchToNote}
              disabled={!scratchpad.trim()}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-medium text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Lưu ghi chú
            </button>
          </div>
        </div>

        <textarea
          ref={scratchRef}
          value={scratchpad}
          onChange={(e) => onScratchpadChange(e.target.value)}
          placeholder="Ghi nhanh ý tưởng, việc chợt nhớ… (tự lưu khi gõ, bấm “Lưu ghi chú” để chuyển sang danh sách bên phải)"
          rows={11}
          className="mt-3 w-full resize-y rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-3.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        />
      </section>

      {/* Right: Saved Notes + Inline Editor */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">
            Ghi chú đã lưu
          </h2>
          <button
            type="button"
            onClick={handleCreateNote}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Ghi chú mới
          </button>
        </div>

        {/* Search */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm trong ghi chú…"
            className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] pl-9 pr-3 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
        </div>

        {/* Active Note Editor */}
        {activeNote && (
          <div className="mt-3 space-y-2.5 border-b border-[var(--line)] pb-4">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={activeNote.title}
                onChange={(e) =>
                  onUpdateNote({ ...activeNote, title: e.target.value, updatedAt: Date.now() })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    noteBodyRef.current?.focus();
                  }
                }}
                placeholder="Tiêu đề ghi chú"
                className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 text-sm font-semibold text-[var(--ink)]"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateNote({ ...activeNote, pinned: !activeNote.pinned, updatedAt: Date.now() })
                }
                aria-label={activeNote.pinned ? 'Bỏ ghim' : 'Ghim ghi chú'}
                title={activeNote.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                  activeNote.pinned
                    ? 'border-[var(--accent)] bg-[var(--surface-soft)] text-[var(--accent)]'
                    : 'border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Pin className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteNote(activeNote.id);
                  setActiveNoteId(null);
                }}
                aria-label="Xóa ghi chú"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--muted)] hover:text-[var(--neg)] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
            <textarea
              ref={noteBodyRef}
              value={activeNote.body}
              onChange={(e) =>
                onUpdateNote({ ...activeNote, body: e.target.value, updatedAt: Date.now() })
              }
              rows={6}
              placeholder="Nội dung ghi chú…"
              className="w-full resize-y rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-3 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
              <span className="tabular-nums">Cập nhật {formatTimeAgo(activeNote.updatedAt)}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const line = getSelectedOrFirstLine(noteBodyRef.current, activeNote.body);
                    if (line) onConvertLineToTask(line);
                  }}
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  Chuyển dòng → Việc
                </button>
                <button
                  type="button"
                  onClick={() => setActiveNoteId(null)}
                  className="text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Saved notes list */}
        <div className="mt-2 divide-y divide-[var(--line)]">
          {sortedNotes.length === 0 ? (
            <div className="py-8 text-center text-sm text-[var(--muted)]">
              {search.trim()
                ? 'Không tìm thấy ghi chú phù hợp.'
                : 'Chưa có ghi chú nào. Bấm "Ghi chú mới" hoặc lưu từ Nháp nhanh.'}
            </div>
          ) : (
            sortedNotes.map((note) => {
              const isSelected = note.id === activeNoteId;
              const preview = note.body.replace(/\s+/g, ' ').trim();
              return (
                <div
                  key={note.id}
                  onClick={() => setActiveNoteId(note.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveNoteId(note.id);
                    }
                  }}
                  className={`group flex cursor-pointer items-start justify-between gap-3 py-3 transition-colors ${
                    isSelected ? 'text-[var(--accent)]' : 'hover:bg-[var(--surface-soft)]/60'
                  } -mx-2 rounded-lg px-2`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {note.pinned && (
                        <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-label="Đã ghim" />
                      )}
                      <span className="truncate text-sm font-medium text-[var(--ink)]">
                        {note.title || 'Không tiêu đề'}
                      </span>
                    </div>
                    {preview && (
                      <p className="mt-0.5 line-clamp-2 text-xs text-[var(--muted)]">{preview}</p>
                    )}
                    <div className="mt-1 text-[11px] text-[var(--muted)] tabular-nums">
                      {formatTimeAgo(note.updatedAt)}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 opacity-70 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateNote({ ...note, pinned: !note.pinned, updatedAt: Date.now() });
                      }}
                      aria-label={note.pinned ? 'Bỏ ghim' : 'Ghim'}
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-[var(--surface-soft)] cursor-pointer ${
                        note.pinned ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteNote(note.id);
                        if (activeNoteId === note.id) setActiveNoteId(null);
                      }}
                      aria-label="Xóa ghi chú"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--neg)] cursor-pointer"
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
    </div>
  );
}
