import { PLANNER_STORAGE_KEY } from '../lib/plannerSync';
import { SO_NO_QR_STORAGE_KEY } from '../lib/soNoQrSync';

export const CHI_TIEU_STORAGE_KEY = 'chitieu_v1';
export const SO_NO_STORAGE_KEY = 'so-no-v1';

const DEFAULT_CHI_TIEU_BACKUP = {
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
};

const DEFAULT_SO_NO_BACKUP = {
  people: [],
  tx: [],
  drafts: [],
  bank: '',
  acc: '',
  owner: '',
};

export interface CombinedBackupPayload {
  format: 'so-tai-chinh-workspace-v1';
  exportedAt: string;
  modules: Record<string, unknown>;
}

export interface ParsedBackupResult {
  ok: boolean;
  error?: string;
  chiTieu?: unknown;
  soNo?: unknown;
  soNoQr?: string;
  planner?: unknown;
}

function getTodayISO(): string {
  const localTime = Date.now() - new Date().getTimezoneOffset() * 60_000;
  return new Date(localTime).toISOString().slice(0, 10);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object';
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function readOptionalObject(mods: Record<string, unknown>, key: string): unknown {
  return key in mods && isPlainObject(mods[key]) ? mods[key] : undefined;
}

export function exportCombinedBackup(): CombinedBackupPayload {
  const modules: Record<string, unknown> = {
    [CHI_TIEU_STORAGE_KEY]:
      safeParseJson<unknown>(localStorage.getItem(CHI_TIEU_STORAGE_KEY)) || DEFAULT_CHI_TIEU_BACKUP,
    [SO_NO_STORAGE_KEY]:
      safeParseJson<unknown>(localStorage.getItem(SO_NO_STORAGE_KEY)) || DEFAULT_SO_NO_BACKUP,
  };

  try {
    const qrImg = localStorage.getItem(SO_NO_QR_STORAGE_KEY);
    if (qrImg) modules[SO_NO_QR_STORAGE_KEY] = qrImg;

    const plannerRaw = safeParseJson<unknown>(localStorage.getItem(PLANNER_STORAGE_KEY));
    if (isPlainObject(plannerRaw)) modules[PLANNER_STORAGE_KEY] = plannerRaw;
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

  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Nội dung file sao lưu không hợp lệ.' };
  }

  if (parsed.format === 'so-tai-chinh-workspace-v1' && isPlainObject(parsed.modules)) {
    const mods = parsed.modules;
    const chiTieu = readOptionalObject(mods, CHI_TIEU_STORAGE_KEY);
    const soNo = readOptionalObject(mods, SO_NO_STORAGE_KEY);
    const soNoQr =
      SO_NO_QR_STORAGE_KEY in mods && typeof mods[SO_NO_QR_STORAGE_KEY] === 'string'
        ? mods[SO_NO_QR_STORAGE_KEY]
        : undefined;
    const planner = readOptionalObject(mods, PLANNER_STORAGE_KEY);

    if (!chiTieu && !soNo && soNoQr === undefined && !planner) {
      return {
        ok: false,
        error: 'File sao lưu không chứa dữ liệu của Sổ chi tiêu, Sổ nợ hoặc Lịch & Việc.',
      };
    }
    return { ok: true, chiTieu, soNo, soNoQr, planner };
  }

  // Hỗ trợ file sao lưu lẻ cũ của Sổ chi tiêu
  if (Array.isArray(parsed.e) && isPlainObject(parsed.acc)) {
    return { ok: true, chiTieu: parsed };
  }

  // Hỗ trợ file sao lưu lẻ cũ của Sổ nợ
  if (Array.isArray(parsed.people) && Array.isArray(parsed.tx)) {
    return { ok: true, soNo: parsed };
  }

  return {
    ok: false,
    error: 'File không đúng định dạng sao lưu của Sổ Tài Chính, Sổ chi tiêu hoặc Sổ nợ.',
  };
}
