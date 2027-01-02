import { PLANNER_STORAGE_KEY } from '../lib/plannerSync';
import { SO_NO_QR_STORAGE_KEY } from '../lib/soNoQrSync';
import type { ChiTieuSnapshot, SoNoSnapshot, WorkspaceSnapshot } from './types';

export const CHI_TIEU_STORAGE_KEY = 'chitieu_v1';
export const SO_NO_STORAGE_KEY = 'so-no-v1';
const MS_PER_DAY = 86_400_000;

interface ChiTieuEntry {
  id: number;
  d: string;
  m: string;
  l: Array<[string, number] | { a: string; v: number }>;
  n?: string;
}

interface ChiTieuData {
  e?: ChiTieuEntry[];
  acc?: { A?: string[]; L?: string[]; E?: string[] };
  op?: Record<string, number>;
  rn?: Record<string, string>;
  hid?: Record<string, number>;
}

interface SoNoTx {
  id: number;
  who: string;
  amt: number;
  desc: string;
  date: string;
}

interface SoNoDraft {
  id?: number;
  mode?: 'split' | 'each';
  total?: number;
  rows?: Array<{ amt?: number }>;
  amt?: number;
}

interface SoNoData {
  people?: string[];
  tx?: SoNoTx[];
  drafts?: SoNoDraft[];
  bank?: string;
  acc?: string;
  owner?: string;
}

function getTodayISO(): string {
  const localTime = Date.now() - new Date().getTimezoneOffset() * 60_000;
  return new Date(localTime).toISOString().slice(0, 10);
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeLegs(legs: ChiTieuEntry['l'] | undefined): Array<[string, number]> {
  if (!Array.isArray(legs)) return [];
  return legs.map((item) => (Array.isArray(item) ? [item[0], Number(item[1]) || 0] : [item.a, Number(item.v) || 0]));
}

export function readChiTieuSnapshot(): ChiTieuSnapshot {
  const empty: ChiTieuSnapshot = {
    hasData: false,
    netWorthK: 0,
    assetsK: 0,
    liabilitiesK: 0,
    receivableK: 0,
    balanceDiffK: 0,
    monthIncomeK: 0,
    monthExpenseK: 0,
    monthTxCount: 0,
    totalTxCount: 0,
    latestDate: null,
    recent: [],
  };

  const data = safeParseJson<ChiTieuData>(localStorage.getItem(CHI_TIEU_STORAGE_KEY));
  if (!data || !data.acc) return empty;

  const accA = Array.isArray(data.acc.A) ? data.acc.A : [];
  const accL = Array.isArray(data.acc.L) ? data.acc.L : [];
  const accE = Array.isArray(data.acc.E) ? data.acc.E : [];
  const op = data.op || {};
  const entries = Array.isArray(data.e) ? data.e : [];

  const balances: Record<string, number> = {};
  for (const name of [...accA, ...accL, ...accE]) {
    balances[name] = Number(op[name]) || 0;
  }

  for (const entry of entries) {
    for (const [accName, amount] of normalizeLegs(entry.l)) {
      if (accName in balances) {
        balances[accName] += amount;
      }
    }
  }

  const assetsK = round2(accA.reduce((sum, name) => sum + (balances[name] || 0), 0));
  const liabilitiesK = round2(accL.reduce((sum, name) => sum + (balances[name] || 0), 0));
  const netWorthK = round2(accE.reduce((sum, name) => sum + (balances[name] || 0), 0));
  const balanceDiffK = round2(assetsK - liabilitiesK - netWorthK);

  const receivableName =
    accA.includes('Nợ phải thu') ? 'Nợ phải thu' : data.rn?.['Nợ phải thu'] || 'Nợ phải thu';
  const receivableK = round2(balances[receivableName] || 0);

  const isA = (a: string) => accA.includes(a);
  const isL = (a: string) => accL.includes(a);
  const isE = (a: string) => accE.includes(a);

  const currentMonth = getTodayISO().slice(0, 7);
  let monthIncomeK = 0;
  let monthExpenseK = 0;
  let monthTxCount = 0;

  const classifyEntry = (entry: ChiTieuEntry) => {
    const legs = normalizeLegs(entry.l);
    const A = legs.filter(([a]) => isA(a));
    const L = legs.filter(([a]) => isL(a));
    const E = legs.filter(([a]) => isE(a));
    const sum = (arr: Array<[string, number]>) => round2(arr.reduce((s, [, v]) => s + v, 0));

    if (!L.length && !E.length && A.length >= 2) {
      const out = A.filter(([, v]) => v < 0);
      const inc = A.filter(([, v]) => v > 0);
      if (out.length && inc.length) {
        return {
          kind: 'transfer' as const,
          amountK: sum(inc),
          summary: `${out.map(([a]) => a).join(' + ')} → ${inc.map(([a]) => a).join(' + ')}`,
        };
      }
    }

    if (E.length && E.every(([, v]) => v < 0) && A.every(([, v]) => v < 0) && L.every(([, v]) => v > 0)) {
      return {
        kind: 'out' as const,
        amountK: sum(E),
        summary: E.map(([a]) => a).join(', '),
      };
    }

    if (E.length && !L.length && A.length && E.every(([, v]) => v > 0) && A.every(([, v]) => v > 0)) {
      return {
        kind: 'in' as const,
        amountK: sum(E),
        summary: A.map(([a]) => a).join(', '),
      };
    }

    if (L.length && A.length && !E.length && L.every(([, v]) => v < 0) && A.every(([, v]) => v < 0)) {
      return {
        kind: 'debt' as const,
        amountK: sum(A),
        summary: `${A.map(([a]) => a).join(', ')} → ${L.map(([a]) => a).join(', ')}`,
      };
    }

    return {
      kind: 'other' as const,
      amountK: null,
      summary: legs.map(([a]) => a).join(' · '),
    };
  };

  for (const entry of entries) {
    if (typeof entry.d === 'string' && entry.d.startsWith(currentMonth)) {
      monthTxCount += 1;
      const info = classifyEntry(entry);
      if (info.kind === 'in' && info.amountK !== null) {
        monthIncomeK += info.amountK;
      } else if (info.kind === 'out' && info.amountK !== null) {
        monthExpenseK += -info.amountK;
      }
    }
  }

  const sorted = [...entries].sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : b.id - a.id));
  const recent = sorted.slice(0, 6).map((entry) => {
    const info = classifyEntry(entry);
    return {
      id: entry.id,
      date: entry.d,
      title: entry.m || 'Giao dịch',
      summary: info.summary,
      amountK: info.amountK,
      kind: info.kind,
    };
  });

  const hasOpening = Object.values(op).some((v) => Number(v) !== 0);

  return {
    hasData: entries.length > 0 || hasOpening,
    netWorthK,
    assetsK,
    liabilitiesK,
    receivableK,
    balanceDiffK,
    monthIncomeK: round2(monthIncomeK),
    monthExpenseK: round2(monthExpenseK),
    monthTxCount,
    totalTxCount: entries.length,
    latestDate: sorted[0]?.d || null,
    recent,
  };
}

export function readSoNoSnapshot(): SoNoSnapshot {
  const empty: SoNoSnapshot = {
    hasData: false,
    totalOwedVnd: 0,
    activeDebtorsCount: 0,
    settledCount: 0,
    draftsCount: 0,
    draftsTotalVnd: 0,
    overdueDebtors: [],
    topDebtors: [],
    totalTxCount: 0,
    hasBankInfo: false,
  };

  const data = safeParseJson<SoNoData>(localStorage.getItem(SO_NO_STORAGE_KEY));
  if (!data || (!Array.isArray(data.people) && !Array.isArray(data.tx))) return empty;

  const people = Array.isArray(data.people) ? data.people : [];
  const txs = Array.isArray(data.tx) ? data.tx : [];
  const drafts = Array.isArray(data.drafts) ? data.drafts : [];
  const todayMs = new Date(getTodayISO()).getTime();

  const summaries = people.map((name) => {
    const ptx = txs.filter((item) => item.who === name);
    const bal = ptx.reduce((sum, item) => sum + (Number(item.amt) || 0), 0);
    let remainingPaid = -ptx.reduce((sum, item) => sum + Math.min(0, Number(item.amt) || 0), 0);
    const debts = ptx
      .filter((item) => item.amt > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);

    let oldestUnpaidDate: string | null = null;
    for (const debt of debts) {
      const applied = Math.min(remainingPaid, debt.amt);
      remainingPaid -= applied;
      if (debt.amt > applied && !oldestUnpaidDate) {
        oldestUnpaidDate = debt.date;
      }
    }

    const days = oldestUnpaidDate
      ? Math.max(0, Math.round((todayMs - new Date(oldestUnpaidDate).getTime()) / MS_PER_DAY))
      : 0;

    return { name, bal, days };
  });

  const active = summaries.filter((s) => s.bal !== 0);
  const owing = summaries.filter((s) => s.bal > 0);
  const settled = summaries.filter((s) => s.bal === 0);
  const totalOwedVnd = owing.reduce((sum, s) => sum + s.bal, 0);

  const overdueDebtors = owing
    .filter((s) => s.days > 3)
    .sort((a, b) => b.days - a.days || b.bal - a.bal)
    .map((s) => ({ name: s.name, amountVnd: s.bal, days: s.days }));

  const topDebtors = [...owing]
    .sort((a, b) => b.bal - a.bal)
    .slice(0, 6)
    .map((s) => ({ name: s.name, amountVnd: s.bal, days: s.days }));

  const draftsTotalVnd = drafts.reduce((sum, d) => {
    if (d.mode === 'split') return sum + (Number(d.total) || 0);
    if (Array.isArray(d.rows)) {
      return sum + d.rows.reduce((s, r) => s + (Number(r.amt) || 0), 0);
    }
    return sum + (Number(d.amt) || 0);
  }, 0);

  return {
    hasData: people.length > 0 || txs.length > 0 || drafts.length > 0,
    totalOwedVnd,
    activeDebtorsCount: active.length,
    settledCount: settled.length,
    draftsCount: drafts.length,
    draftsTotalVnd,
    overdueDebtors,
    topDebtors,
    totalTxCount: txs.length,
    hasBankInfo: Boolean(data.bank && data.acc),
  };
}

export function readWorkspaceSnapshot(): WorkspaceSnapshot {
  const chiTieu = readChiTieuSnapshot();
  const soNo = readSoNoSnapshot();
  const chiTieuReceivableVnd = Math.round(chiTieu.receivableK * 1000);
  const diffVnd = soNo.totalOwedVnd - chiTieuReceivableVnd;

  return {
    chiTieu,
    soNo,
    reconciliation: {
      chiTieuReceivableVnd,
      soNoTotalOwedVnd: soNo.totalOwedVnd,
      diffVnd,
      isSynced: Math.abs(diffVnd) < 1000,
    },
    updatedAt: Date.now(),
  };
}

export function formatVnd(amountVnd: number): string {
  const rounded = Math.round(amountVnd);
  const prefix = rounded < 0 ? '−' : '';
  return `${prefix}${Math.abs(rounded).toLocaleString('vi-VN')}đ`;
}

export function formatThousandAsVnd(amountK: number): string {
  return formatVnd(amountK * 1000);
}

export function formatCompactK(amountK: number): string {
  const rounded = Math.round(amountK * 100) / 100;
  const prefix = rounded < 0 ? '−' : '';
  return `${prefix}${Math.abs(rounded).toLocaleString('vi-VN')}k`;
}

export function formatDateShort(isoDate: string | null): string {
  if (!isoDate || isoDate.length < 10) return '—';
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(0, 4)}`;
}

export interface CombinedBackupPayload {
  format: 'so-tai-chinh-workspace-v1';
  exportedAt: string;
  modules: Record<string, unknown>;
}

export function exportCombinedBackup(): CombinedBackupPayload {
  const modules: Record<string, unknown> = {
    [CHI_TIEU_STORAGE_KEY]: safeParseJson<unknown>(localStorage.getItem(CHI_TIEU_STORAGE_KEY)) || {
      v: 2,
      e: [],
      acc: {
        A: ['Tiền mặt', 'Ngân hàng', 'Nợ phải thu'],
        L: ['Nợ phải trả'],
        E: ['Lương', 'Quỹ ăn', 'Quỹ sinh hoạt', 'Quỹ tiết kiệm', 'Quỹ du lịch', 'Quỹ khẩn cấp'],
      },
      op: {},
      off: {},
      al: {},
      rules: [],
      pre: [],
      notes: {},
    },
    [SO_NO_STORAGE_KEY]: safeParseJson<unknown>(localStorage.getItem(SO_NO_STORAGE_KEY)) || {
      people: [],
      tx: [],
      drafts: [],
      bank: '',
      acc: '',
      owner: '',
    },
  };

  try {
    const qrImg = localStorage.getItem(SO_NO_QR_STORAGE_KEY);
    if (qrImg) {
      modules[SO_NO_QR_STORAGE_KEY] = qrImg;
    }
    const plannerRaw = safeParseJson<unknown>(localStorage.getItem(PLANNER_STORAGE_KEY));
    if (plannerRaw && typeof plannerRaw === 'object') {
      modules[PLANNER_STORAGE_KEY] = plannerRaw;
    }
  } catch {
    // Ignore storage access errors
  }

  const payload: CombinedBackupPayload = {
    format: 'so-tai-chinh-workspace-v1',
    exportedAt: new Date().toISOString(),
    modules,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `so-tai-chinh_${getTodayISO()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return payload;
}

export interface ParsedBackupResult {
  ok: boolean;
  error?: string;
  chiTieu?: unknown;
  soNo?: unknown;
  soNoQr?: string;
  planner?: unknown;
}

/**
 * Tự nhận diện file sao lưu:
 * 1. File sao lưu chung (format: 'so-tai-chinh-workspace-v1')
 * 2. File Sổ chi tiêu lẻ cũ (có mảng `e` và đối tượng `acc`)
 * 3. File Sổ nợ lẻ cũ (có mảng `people` và `tx`)
 */
export function parseBackupPayload(text: string): ParsedBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File sao lưu không phải định dạng JSON hợp lệ.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Nội dung file sao lưu không hợp lệ.' };
  }

  const obj = parsed as Record<string, unknown>;

  if (obj.format === 'so-tai-chinh-workspace-v1' && obj.modules && typeof obj.modules === 'object') {
    const mods = obj.modules as Record<string, unknown>;
    const chiTieu =
      CHI_TIEU_STORAGE_KEY in mods && mods[CHI_TIEU_STORAGE_KEY] && typeof mods[CHI_TIEU_STORAGE_KEY] === 'object'
        ? mods[CHI_TIEU_STORAGE_KEY]
        : undefined;
    const soNo =
      SO_NO_STORAGE_KEY in mods && mods[SO_NO_STORAGE_KEY] && typeof mods[SO_NO_STORAGE_KEY] === 'object'
        ? mods[SO_NO_STORAGE_KEY]
        : undefined;
    const soNoQr =
      SO_NO_QR_STORAGE_KEY in mods && typeof mods[SO_NO_QR_STORAGE_KEY] === 'string'
        ? mods[SO_NO_QR_STORAGE_KEY]
        : undefined;
    const planner =
      PLANNER_STORAGE_KEY in mods && mods[PLANNER_STORAGE_KEY] && typeof mods[PLANNER_STORAGE_KEY] === 'object'
        ? mods[PLANNER_STORAGE_KEY]
        : undefined;

    if (!chiTieu && !soNo && soNoQr === undefined && !planner) {
      return { ok: false, error: 'File sao lưu không chứa dữ liệu của Sổ chi tiêu, Sổ nợ hoặc Lịch & Việc.' };
    }
    return { ok: true, chiTieu, soNo, soNoQr, planner };
  }

  // Hỗ trợ file sao lưu lẻ cũ của Sổ chi tiêu
  if (Array.isArray(obj.e) && obj.acc && typeof obj.acc === 'object') {
    return { ok: true, chiTieu: obj };
  }

  // Hỗ trợ file sao lưu lẻ cũ của Sổ nợ
  if (Array.isArray(obj.people) && Array.isArray(obj.tx)) {
    return { ok: true, soNo: obj };
  }

  return {
    ok: false,
    error: 'File không đúng định dạng sao lưu của Sổ Tài Chính, Sổ chi tiêu hoặc Sổ nợ.',
  };
}

export function restoreCombinedBackup(text: string): { ok: boolean; message: string; restoredKeys: string[] } {
  const parsed = safeParseJson<Partial<CombinedBackupPayload>>(text);
  if (!parsed || parsed.format !== 'so-tai-chinh-workspace-v1' || !parsed.modules || typeof parsed.modules !== 'object') {
    return {
      ok: false,
      message: 'File không đúng định dạng sao lưu tổng hợp của Sổ Tài Chính.',
      restoredKeys: [],
    };
  }

  const allowedKeys = [CHI_TIEU_STORAGE_KEY, SO_NO_STORAGE_KEY];
  const restoredKeys: string[] = [];

  for (const key of allowedKeys) {
    if (key in parsed.modules && parsed.modules[key] && typeof parsed.modules[key] === 'object') {
      localStorage.setItem(key, JSON.stringify(parsed.modules[key]));
      restoredKeys.push(key);
    }
  }

  if (restoredKeys.length === 0) {
    return {
      ok: false,
      message: 'File sao lưu không chứa dữ liệu của Sổ chi tiêu hoặc Sổ nợ đặt hộ.',
      restoredKeys: [],
    };
  }

  return {
    ok: true,
    message: `Đã khôi phục ${restoredKeys.length} nhánh dữ liệu (${restoredKeys.join(', ')}).`,
    restoredKeys,
  };
}
