import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Lock,
  LockOpen,
  Pin,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { useAccountPin } from '../../lib/pinContext';
import type { NoteColor, PlannerNote } from '../../lib/plannerSync';
import { formatTimeAgo, makeId } from './utils';

interface NotesPaneProps {
  isActive?: boolean;
  isSignedIn?: boolean;
  scratchpad: string;
  notes: PlannerNote[];
  onScratchpadChange: (text: string) => void;
  onPromoteScratchToNote: (note: PlannerNote) => void;
  onUpdateNote: (note: PlannerNote) => void;
  onDeleteNote: (noteId: string) => void;
}

const NOTE_COLORS: Array<{
  id: NoteColor;
  label: string;
  swatchClass: string;
  cardClass: string;
}> = [
  {
    id: 'default',
    label: 'Mặc định',
    swatchClass: 'bg-[var(--surface-soft)] border-[var(--line)]',
    cardClass: 'bg-[var(--surface)] border-[var(--line)]',
  },
  {
    id: 'green',
    label: 'Xanh lá',
    swatchClass: 'bg-emerald-500/80 border-emerald-600/50',
    cardClass: 'bg-emerald-500/10 border-emerald-500/30',
  },
  {
    id: 'blue',
    label: 'Xanh dương',
    swatchClass: 'bg-sky-500/80 border-sky-600/50',
    cardClass: 'bg-sky-500/10 border-sky-500/30',
  },
  {
    id: 'amber',
    label: 'Vàng',
    swatchClass: 'bg-amber-400/90 border-amber-600/50',
    cardClass: 'bg-amber-500/12 border-amber-500/35',
  },
  {
    id: 'rose',
    label: 'Hồng',
    swatchClass: 'bg-rose-400/90 border-rose-600/50',
    cardClass: 'bg-rose-500/10 border-rose-500/30',
  },
  {
    id: 'violet',
    label: 'Tím',
    swatchClass: 'bg-violet-400/90 border-violet-600/50',
    cardClass: 'bg-violet-500/10 border-violet-500/30',
  },
];

function getColorMeta(color?: NoteColor) {
  return NOTE_COLORS.find((c) => c.id === color) || NOTE_COLORS[0];
}

export function NotesPane({
  isActive = true,
  isSignedIn = false,
  scratchpad,
  notes,
  onScratchpadChange,
  onPromoteScratchToNote,
  onUpdateNote,
  onDeleteNote,
}: NotesPaneProps) {
  const [search, setSearch] = useState('');
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
  const bodyRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const { hasPin, pinReady, openPinSettings, requestPinVerification } = useAccountPin();

  // Tự động đóng ghi chú đã khóa khi chuyển sang nhánh khác để lần mở sau luôn yêu cầu mã PIN
  useEffect(() => {
    if (isActive || !expandedNoteId) return;
    const expanded = notes.find((n) => n.id === expandedNoteId);
    if (expanded?.locked) {
      setExpandedNoteId(null);
    }
  }, [isActive, expandedNoteId, notes]);

  const sortedNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (!q) return true;
        if (n.title.toLowerCase().includes(q)) return true;
        if (n.locked) return false;
        return n.body.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [notes, search]);

  const handleSaveNote = () => {
    const raw = scratchpad.trim();
    if (!raw) return;
    const lines = raw.split('\n');
    const title = lines[0].trim().slice(0, 80) || 'Ghi chú';
    const body = lines.length > 1 ? lines.slice(1).join('\n').trim() : '';
    const created: PlannerNote = {
      id: makeId('n'),
      title,
      body,
      pinned: false,
      color: 'default',
      updatedAt: Date.now(),
    };
    onPromoteScratchToNote(created);
    // Hiện sang bên phải dưới dạng đóng (collapsed)
    setExpandedNoteId(null);
  };

  const handleToggleExpand = async (note: PlannerNote) => {
    if (expandedNoteId === note.id) {
      setExpandedNoteId(null);
      return;
    }

    if (note.locked) {
      if (!isSignedIn) {
        openPinSettings();
        return;
      }
      if (!pinReady && !hasPin) return;
      if (hasPin) {
        const verified = await requestPinVerification({
          title: 'Mở ghi chú đã khóa',
          description: 'Nhập mã PIN để xem và chỉnh sửa ghi chú này.',
          confirmLabel: 'Mở khóa',
        });
        if (!verified) return;
      }
    }

    setExpandedNoteId(note.id);
  };

  const handleToggleLock = (note: PlannerNote) => {
    if (note.locked) {
      onUpdateNote({ ...note, locked: false, updatedAt: Date.now() });
      return;
    }
    if (!hasPin) {
      openPinSettings();
      return;
    }
    onUpdateNote({ ...note, locked: true, updatedAt: Date.now() });
    setExpandedNoteId(null);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start">
      {/* Left: Clean Note Composer */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">
            Ghi chú
          </h2>
          <button
            type="button"
            onClick={handleSaveNote}
            disabled={!scratchpad.trim()}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-45 whitespace-nowrap cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            Lưu
          </button>
        </div>

        <textarea
          value={scratchpad}
          onChange={(e) => onScratchpadChange(e.target.value)}
          placeholder="Nhập ghi chú, bấm lưu để tạo bản ghi mới"
          rows={11}
          className="mt-3 w-full resize-y rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] p-3.5 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        />
      </section>

      {/* Right: Saved Notes Accordion List */}
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="pb-3 border-b border-[var(--line)]">
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">
            Ghi chú đã lưu
          </h2>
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

        {/* Notes list (collapsed by default; click to expand inline) */}
        <div className="mt-3 space-y-2">
          {sortedNotes.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--muted)]">
              {search.trim()
                ? 'Không tìm thấy ghi chú phù hợp.'
                : 'Chưa có ghi chú nào. Nhập ở khung bên trái rồi bấm Lưu.'}
            </div>
          ) : (
            sortedNotes.map((note) => {
              const isExpanded = expandedNoteId === note.id;
              const colorMeta = getColorMeta(note.color);

              return (
                <div
                  key={note.id}
                  className={`overflow-hidden rounded-xl border transition-colors ${colorMeta.cardClass}`}
                >
                  {/* Collapsed header / toggle row (no content preview) */}
                  <button
                    type="button"
                    onClick={() => void handleToggleExpand(note)}
                    aria-expanded={isExpanded}
                    className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                      )}
                      {note.pinned && (
                        <Pin
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                          aria-label="Đã ghim"
                        />
                      )}
                      {note.locked && (
                        <Lock
                          className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                          aria-label="Đã khóa"
                        />
                      )}
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--ink)]">
                        {note.title || 'Không tiêu đề'}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] text-[var(--muted)] tabular-nums">
                      {formatTimeAgo(note.updatedAt)}
                    </span>
                  </button>

                  {/* Expanded controls & editor */}
                  {isExpanded && (
                    <div className="space-y-3 border-t border-[var(--line)]/70 px-3.5 py-3">
                      {/* Rename */}
                      <input
                        type="text"
                        value={note.title}
                        onChange={(e) =>
                          onUpdateNote({ ...note, title: e.target.value, updatedAt: Date.now() })
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            bodyRefs.current[note.id]?.focus();
                          }
                        }}
                        placeholder="Tên ghi chú…"
                        aria-label="Đổi tên ghi chú"
                        className="h-9 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--ink)] placeholder:text-[var(--muted)]"
                      />

                      {/* Color picker + Lock + Pin + Delete */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5" role="group" aria-label="Đổi màu ghi chú">
                          {NOTE_COLORS.map((c) => {
                            const active = (note.color || 'default') === c.id;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() =>
                                  onUpdateNote({ ...note, color: c.id, updatedAt: Date.now() })
                                }
                                title={c.label}
                                aria-label={`Màu ${c.label}`}
                                aria-pressed={active}
                                className={`h-5 w-5 rounded-full border transition-transform cursor-pointer ${
                                  c.swatchClass
                                } ${
                                  active
                                    ? 'scale-110 ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)]'
                                    : 'hover:scale-105'
                                }`}
                              />
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleLock(note)}
                            aria-pressed={Boolean(note.locked)}
                            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              note.locked
                                ? 'border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)]'
                                : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {note.locked ? (
                              <LockOpen className="h-3.5 w-3.5" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            <span>{note.locked ? 'Bỏ khóa' : 'Khóa'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateNote({ ...note, pinned: !note.pinned, updatedAt: Date.now() })
                            }
                            aria-pressed={note.pinned}
                            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              note.pinned
                                ? 'border-[var(--accent)] bg-[var(--surface)] text-[var(--accent)]'
                                : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)]'
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" />
                            <span>{note.pinned ? 'Đã ghim' : 'Ghim'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteNote(note.id);
                              setExpandedNoteId(null);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--muted)] transition-colors hover:border-[var(--neg)] hover:text-[var(--neg)] whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </div>

                      {/* Body editor */}
                      <textarea
                        ref={(el) => {
                          bodyRefs.current[note.id] = el;
                        }}
                        value={note.body}
                        onChange={(e) =>
                          onUpdateNote({ ...note, body: e.target.value, updatedAt: Date.now() })
                        }
                        rows={5}
                        placeholder="Nội dung ghi chú…"
                        aria-label="Sửa nội dung ghi chú"
                        className="w-full resize-y rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 text-sm leading-relaxed text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
