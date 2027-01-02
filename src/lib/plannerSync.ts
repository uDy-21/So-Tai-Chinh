import { ensureFirebase, type FirebaseCompatDocRef, type SharedUser } from './sharedAuth';
import type { SyncState } from './soNoSync';

/**
 * Đồng bộ dữ liệu Lịch & Việc (Calendar, To-do, Notepad) lên Firestore:
 * Lưu tại: users/{uid}/book/planner_book
 * (Tách biệt hoàn toàn khỏi Sổ chi tiêu: cfg, e*, nYYYY và Sổ nợ: debt_book, debt_qr)
 */
export const PLANNER_STORAGE_KEY = 'planner_v1';
const PLANNER_DOC_ID = 'planner_book';
const UID_STORAGE_KEY = `${PLANNER_STORAGE_KEY}_uid`;
const BACKUP_STORAGE_KEY = `${PLANNER_STORAGE_KEY}_bak`;

export type TaskPriority = 'low' | 'normal' | 'high';
export type TaskRepeat = 'none' | 'daily' | 'weekly' | 'monthly';
export type TaskCategory = 'Cá nhân' | 'Công việc' | 'Tài chính' | 'Khác';

export interface PlannerTask {
  id: string;
  title: string;
  /** YYYY-MM-DD hoặc '' nếu nằm ở Hộp chờ (Inbox) */
  date: string;
  /** HH:mm hoặc '' */
  time: string;
  done: boolean;
  priority: TaskPriority;
  repeat: TaskRepeat;
  category: TaskCategory;
  note: string;
  createdAt: number;
  completedAt?: number;
}

export interface PlannerEvent {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm hoặc '' (cả ngày) */
  startTime: string;
  /** HH:mm hoặc '' */
  endTime: string;
  repeat: TaskRepeat;
  category: TaskCategory;
  note: string;
  createdAt: number;
}

export type NoteColor = 'default' | 'green' | 'blue' | 'amber' | 'rose' | 'violet';

export interface PlannerNote {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  color?: NoteColor;
  updatedAt: number;
}

export interface PlannerData {
  tasks: PlannerTask[];
  events: PlannerEvent[];
  scratchpad: string;
  notes: PlannerNote[];
}

interface RemotePlannerDoc extends PlannerData {
  v: number;
  updatedAt: number;
}

const VALID_PRIORITIES = new Set<TaskPriority>(['low', 'normal', 'high']);
const VALID_REPEATS = new Set<TaskRepeat>(['none', 'daily', 'weekly', 'monthly']);
const VALID_CATEGORIES = new Set<TaskCategory>(['Cá nhân', 'Công việc', 'Tài chính', 'Khác']);
const VALID_NOTE_COLORS = new Set<NoteColor>(['default', 'green', 'blue', 'amber', 'rose', 'violet']);

export function emptyPlannerData(): PlannerData {
  return {
    tasks: [],
    events: [],
    scratchpad: '',
    notes: [],
  };
}

function normalizeTask(raw: unknown): PlannerTask | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<PlannerTask>;
  const title = typeof o.title === 'string' ? o.title.trim() : '';
  if (!title) return null;
  return {
    id: typeof o.id === 'string' && o.id ? o.id : `t_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    date: typeof o.date === 'string' ? o.date : '',
    time: typeof o.time === 'string' ? o.time : '',
    done: Boolean(o.done),
    priority: VALID_PRIORITIES.has(o.priority as TaskPriority) ? (o.priority as TaskPriority) : 'normal',
    repeat: VALID_REPEATS.has(o.repeat as TaskRepeat) ? (o.repeat as TaskRepeat) : 'none',
    category: VALID_CATEGORIES.has(o.category as TaskCategory) ? (o.category as TaskCategory) : 'Cá nhân',
    note: typeof o.note === 'string' ? o.note : '',
    createdAt: typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : Date.now(),
    ...(typeof o.completedAt === 'number' && Number.isFinite(o.completedAt) ? { completedAt: o.completedAt } : {}),
  };
}

function normalizeEvent(raw: unknown): PlannerEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<PlannerEvent>;
  const title = typeof o.title === 'string' ? o.title.trim() : '';
  const date = typeof o.date === 'string' ? o.date : '';
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return {
    id: typeof o.id === 'string' && o.id ? o.id : `e_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    date,
    startTime: typeof o.startTime === 'string' ? o.startTime : '',
    endTime: typeof o.endTime === 'string' ? o.endTime : '',
    repeat: VALID_REPEATS.has(o.repeat as TaskRepeat) ? (o.repeat as TaskRepeat) : 'none',
    category: VALID_CATEGORIES.has(o.category as TaskCategory) ? (o.category as TaskCategory) : 'Cá nhân',
    note: typeof o.note === 'string' ? o.note : '',
    createdAt: typeof o.createdAt === 'number' && Number.isFinite(o.createdAt) ? o.createdAt : Date.now(),
  };
}

function normalizeNote(raw: unknown): PlannerNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<PlannerNote>;
  const title = typeof o.title === 'string' ? o.title : '';
  const body = typeof o.body === 'string' ? o.body : '';
  const id = typeof o.id === 'string' && o.id ? o.id : `n_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  if (!o.id && !title.trim() && !body.trim()) return null;
  const color = VALID_NOTE_COLORS.has(o.color as NoteColor) ? (o.color as NoteColor) : 'default';
  return {
    id,
    title,
    body,
    pinned: Boolean(o.pinned),
    ...(color !== 'default' ? { color } : {}),
    updatedAt: typeof o.updatedAt === 'number' && Number.isFinite(o.updatedAt) ? o.updatedAt : Date.now(),
  };
}

export function normalizePlannerData(raw: unknown): PlannerData {
  if (!raw || typeof raw !== 'object') return emptyPlannerData();
  const o = raw as Partial<PlannerData>;
  return {
    tasks: Array.isArray(o.tasks)
      ? o.tasks.map(normalizeTask).filter((x): x is PlannerTask => x !== null)
      : [],
    events: Array.isArray(o.events)
      ? o.events.map(normalizeEvent).filter((x): x is PlannerEvent => x !== null)
      : [],
    scratchpad: typeof o.scratchpad === 'string' ? o.scratchpad : '',
    notes: Array.isArray(o.notes)
      ? o.notes.map(normalizeNote).filter((x): x is PlannerNote => x !== null)
      : [],
  };
}

function hasAnyData(p: PlannerData): boolean {
  return p.tasks.length > 0 || p.events.length > 0 || p.notes.length > 0 || Boolean(p.scratchpad.trim());
}

function canonicalOf(p: PlannerData): string {
  return JSON.stringify(normalizePlannerData(p));
}

export function readLocalPlannerData(): PlannerData {
  try {
    const raw = localStorage.getItem(PLANNER_STORAGE_KEY);
    if (!raw) return emptyPlannerData();
    return normalizePlannerData(JSON.parse(raw));
  } catch {
    return emptyPlannerData();
  }
}

export function writeLocalPlannerData(data: PlannerData): void {
  try {
    localStorage.setItem(PLANNER_STORAGE_KEY, JSON.stringify(normalizePlannerData(data)));
  } catch {
    // Ignore quota errors
  }
}

export interface PlannerSyncCallbacks {
  onStatusChange: (status: SyncState) => void;
  onRemoteApplied: (data: PlannerData) => void;
}

class PlannerSyncController {
  private docRef: FirebaseCompatDocRef | null = null;
  private unsub: (() => void) | null = null;
  private ready = false;
  private flushing = false;
  private dirty = false;
  private restoring = false;
  private pendingJson: string | null = null;
  private lastSyncedCanonical = '';
  private flushTimer: number | null = null;
  private retryTimer: number | null = null;
  private status: SyncState = 'out';
  private callbacks: PlannerSyncCallbacks | null = null;

  private setStatus(next: SyncState) {
    this.status = next;
    this.callbacks?.onStatusChange(next);
  }

  public getStatus(): SyncState {
    return this.status;
  }

  public detach(): void {
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.unsub) {
      this.unsub();
      this.unsub = null;
    }
    this.docRef = null;
    this.ready = false;
    this.flushing = false;
    this.dirty = false;
    this.pendingJson = null;
    this.lastSyncedCanonical = '';
    this.setStatus('out');
  }

  public async attach(user: SharedUser | null, callbacks: PlannerSyncCallbacks): Promise<void> {
    this.callbacks = callbacks;
    this.detach();

    if (!user) {
      this.setStatus('out');
      return;
    }

    // Tránh lẫn dữ liệu giữa 2 tài khoản khác nhau trên cùng thiết bị
    try {
      const prevUid = localStorage.getItem(UID_STORAGE_KEY);
      if (prevUid && prevUid !== user.uid) {
        const curRaw = localStorage.getItem(PLANNER_STORAGE_KEY);
        if (curRaw) {
          localStorage.setItem(BACKUP_STORAGE_KEY, curRaw);
        }
        const empty = emptyPlannerData();
        localStorage.removeItem(PLANNER_STORAGE_KEY);
        callbacks.onRemoteApplied(empty);
      }
      localStorage.setItem(UID_STORAGE_KEY, user.uid);
    } catch {
      // Ignore storage access errors
    }

    this.setStatus(navigator.onLine === false ? 'offline' : 'conn');

    try {
      const fb = await ensureFirebase();
      const db = fb.firestore();
      const ref = db.collection(`users/${user.uid}/book`).doc(PLANNER_DOC_ID);
      this.docRef = ref;

      this.unsub = ref.onSnapshot(
        { includeMetadataChanges: true },
        (snap) => {
          if (this.docRef !== ref) return;
          this.handleSnapshot(snap);
        },
        (err) => {
          if (this.docRef !== ref) return;
          const code = (err as { code?: string } | null)?.code || '';
          if (code === 'permission-denied' || code === 'firestore/permission-denied') {
            this.docRef = null;
            this.dirty = false;
            this.setStatus('ro');
          } else {
            this.setStatus(navigator.onLine === false ? 'offline' : 'err');
          }
        },
      );
    } catch {
      this.setStatus('err');
    }
  }

  private handleSnapshot(snap: {
    exists: boolean;
    metadata: { fromCache: boolean; hasPendingWrites: boolean };
    data: () => Record<string, unknown> | undefined;
  }): void {
    if (this.restoring) return;

    const localData = readLocalPlannerData();
    const localCanonical = canonicalOf(localData);

    if (!this.ready) {
      if (snap.metadata.fromCache) {
        this.setStatus(navigator.onLine === false ? 'offline' : 'conn');
        return;
      }

      if (!snap.exists) {
        this.ready = true;
        if (hasAnyData(localData)) {
          this.lastSyncedCanonical = '';
          this.dirty = true;
          this.pendingJson = localCanonical;
          this.scheduleFlush(250);
        } else {
          this.lastSyncedCanonical = localCanonical;
          this.setStatus('ok');
        }
        return;
      }

      const remote = normalizePlannerData(snap.data());
      const remoteCanonical = canonicalOf(remote);
      this.ready = true;

      if (!hasAnyData(remote) && hasAnyData(localData)) {
        this.lastSyncedCanonical = remoteCanonical;
        this.dirty = true;
        this.pendingJson = localCanonical;
        this.scheduleFlush(250);
        return;
      }

      if (remoteCanonical !== localCanonical) {
        try {
          if (hasAnyData(localData)) {
            localStorage.setItem(BACKUP_STORAGE_KEY, localCanonical);
          }
        } catch {
          // Ignore backup error
        }
        this.lastSyncedCanonical = remoteCanonical;
        writeLocalPlannerData(remote);
        this.setStatus('ok');
        this.callbacks?.onRemoteApplied(remote);
      } else {
        this.lastSyncedCanonical = remoteCanonical;
        this.setStatus('ok');
      }
      return;
    }

    if (snap.metadata.hasPendingWrites || this.flushing || this.dirty) return;
    if (!snap.exists) return;

    const remote = normalizePlannerData(snap.data());
    const remoteCanonical = canonicalOf(remote);
    if (remoteCanonical !== localCanonical && remoteCanonical !== this.lastSyncedCanonical) {
      this.lastSyncedCanonical = remoteCanonical;
      writeLocalPlannerData(remote);
      this.setStatus('ok');
      this.callbacks?.onRemoteApplied(remote);
    } else if (remoteCanonical === localCanonical) {
      this.lastSyncedCanonical = remoteCanonical;
      this.setStatus('ok');
    }
  }

  public notifyLocalWrite(data: PlannerData): void {
    const normalized = normalizePlannerData(data);
    writeLocalPlannerData(normalized);

    if (!this.docRef || !this.ready) return;

    const canonical = canonicalOf(normalized);
    if (canonical === this.lastSyncedCanonical) return;

    this.pendingJson = canonical;
    this.dirty = true;

    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (offline) {
      this.setStatus('offline');
      return;
    }

    this.scheduleFlush(500);
  }

  public async forcePushRestore(user: SharedUser | null, rawPayload: unknown): Promise<PlannerData> {
    const normalized = normalizePlannerData(rawPayload);
    const canonical = canonicalOf(normalized);

    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    this.restoring = true;
    this.dirty = true;
    this.pendingJson = canonical;
    this.lastSyncedCanonical = canonical;
    writeLocalPlannerData(normalized);

    if (!user) {
      this.restoring = false;
      this.dirty = false;
      return normalized;
    }

    this.setStatus('syncing');
    try {
      const fb = await ensureFirebase();
      const db = fb.firestore();
      const ref = this.docRef || db.collection(`users/${user.uid}/book`).doc(PLANNER_DOC_ID);
      const docBody: RemotePlannerDoc = {
        v: 1,
        updatedAt: Date.now(),
        ...normalized,
      };
      await ref.set(docBody as unknown as Record<string, unknown>);
      this.dirty = false;
      this.ready = true;
      this.setStatus('ok');
      return normalized;
    } catch (err) {
      const code = (err as { code?: string } | null)?.code || '';
      if (code === 'permission-denied' || code === 'firestore/permission-denied') {
        this.dirty = false;
        this.setStatus('ro');
      } else {
        this.dirty = true;
        const offline = typeof navigator !== 'undefined' && !navigator.onLine;
        this.setStatus(offline ? 'offline' : 'err');
      }
      throw err;
    } finally {
      this.restoring = false;
    }
  }

  public handleOnline(): void {
    if (!this.docRef || !this.ready) return;
    if (this.dirty) {
      this.scheduleFlush(300);
    } else {
      this.setStatus('ok');
    }
  }

  public handleOffline(): void {
    if (!this.docRef) return;
    this.setStatus('offline');
  }

  private scheduleFlush(delayMs: number): void {
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
    }
    this.setStatus('syncing');
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, delayMs);
  }

  private async flush(): Promise<void> {
    if (this.flushing || !this.docRef || !this.ready || !this.dirty) return;
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (isOffline) {
      this.setStatus('offline');
      return;
    }

    this.flushing = true;
    this.setStatus('syncing');

    try {
      while (this.dirty && this.docRef) {
        this.dirty = false;
        const json = this.pendingJson || canonicalOf(readLocalPlannerData());
        const payload = normalizePlannerData(JSON.parse(json));
        const docBody: RemotePlannerDoc = {
          v: 1,
          updatedAt: Date.now(),
          ...payload,
        };
        await this.docRef.set(docBody as unknown as Record<string, unknown>);
        this.lastSyncedCanonical = json;
      }
      this.flushing = false;
      this.setStatus('ok');
    } catch (err) {
      this.flushing = false;
      const code = (err as { code?: string } | null)?.code || '';
      if (code === 'permission-denied' || code === 'firestore/permission-denied') {
        this.docRef = null;
        this.dirty = false;
        this.setStatus('ro');
        return;
      }
      this.dirty = true;
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      this.setStatus(offline ? 'offline' : 'err');
      if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
      this.retryTimer = window.setTimeout(() => {
        this.retryTimer = null;
        if (this.dirty && this.docRef) void this.flush();
      }, 6000);
    }
  }
}

export const plannerSync = new PlannerSyncController();
