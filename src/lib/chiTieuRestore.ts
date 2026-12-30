import { ensureFirebase, type SharedUser } from './sharedAuth';

interface RawChiTieuEntry {
  id: number;
  d: string;
  m: string;
  l: Array<[string, number] | { a: string; v: number }>;
  n?: string;
  s?: number;
  q?: string;
}

interface RawChiTieuState {
  v?: number;
  e: RawChiTieuEntry[];
  acc: { A: string[]; L: string[]; E: string[] };
  op?: Record<string, number>;
  off?: Record<string, number>;
  al?: Record<string, string>;
  rules?: unknown[];
  pre?: unknown[];
  hid?: Record<string, number>;
  an?: Record<string, unknown>;
  rn?: Record<string, string>;
  notes?: Record<string, string>;
}

function normalizeLegs(legs: RawChiTieuEntry['l']): Array<{ a: string; v: number }> {
  return (legs || []).map((item) =>
    Array.isArray(item)
      ? { a: String(item[0]), v: Number(item[1]) || 0 }
      : { a: String(item.a), v: Number(item.v) || 0 },
  );
}

/**
 * Kiểm tra cấu trúc và tính cân bằng của bản sao lưu Sổ chi tiêu trước khi ghi lên Firebase
 * (tránh file lỗi ghi đè mất dữ liệu thật trên cloud).
 */
export function validateChiTieuBackup(raw: unknown): { ok: boolean; error?: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dữ liệu Sổ chi tiêu không hợp lệ.' };
  }
  const st = raw as Partial<RawChiTieuState>;
  if (
    !Array.isArray(st.e) ||
    !st.acc ||
    !['A', 'L', 'E'].every((g) => Array.isArray(st.acc?.[g as 'A' | 'L' | 'E'])) ||
    !st.e.every((x) => x && Array.isArray(x.l) && typeof x.d === 'string')
  ) {
    return { ok: false, error: 'Cấu trúc file Sổ chi tiêu không đúng định dạng.' };
  }

  const op = st.op || {};
  const bal: Record<string, number> = {};
  for (const name of [...st.acc.A, ...st.acc.L, ...st.acc.E]) {
    bal[name] = Number(op[name]) || 0;
  }
  for (const entry of st.e) {
    for (const leg of normalizeLegs(entry.l)) {
      if (leg.a in bal) bal[leg.a] += leg.v;
    }
  }
  let diff = 0;
  for (const a of st.acc.A) diff += bal[a] || 0;
  for (const a of [...st.acc.L, ...st.acc.E]) diff -= bal[a] || 0;
  if (Math.round(diff * 100) / 100 !== 0) {
    return {
      ok: false,
      error: `Bản sao lưu Sổ chi tiêu bị lệch sổ (${Math.round(diff * 100) / 100}), đã hủy khôi phục để bảo vệ dữ liệu.`,
    };
  }
  return { ok: true };
}

/**
 * Đẩy toàn bộ bản sao lưu Sổ chi tiêu lên Firebase users/{uid}/book
 * trước khi reload iframe, đảm bảo onSnapshot trả về đúng dữ liệu mới.
 * TUYỆT ĐỐI không đụng vào document `debt_book` của Sổ nợ.
 */
export async function pushChiTieuRestoreToFirebase(
  user: SharedUser,
  rawState: unknown,
): Promise<void> {
  const st = rawState as RawChiTieuState;
  const fb = await ensureFirebase();
  const db = fb.firestore();
  const colPath = `users/${user.uid}/book`;
  const colRef = db.collection(colPath);

  const desired = new Map<string, Record<string, unknown>>();
  desired.set('cfg', {
    v: 2,
    acc: st.acc,
    op: st.op || {},
    off: st.off || {},
    al: st.al || {},
    rules: st.rules || [],
    pre: st.pre || [],
    hid: st.hid || {},
    an: st.an || {},
    rn: st.rn || {},
  });

  const byYear: Record<string, Record<string, string>> = {};
  for (const [date, text] of Object.entries(st.notes || {})) {
    if (!text || !String(text).trim()) continue;
    const year = /^\d{4}/.test(date) ? date.slice(0, 4) : '0000';
    (byYear[year] = byYear[year] || {})[date] = String(text);
  }
  for (const [year, notes] of Object.entries(byYear)) {
    desired.set(`n${year}`, { y: year, notes });
  }

  for (const entry of st.e) {
    desired.set(`e${entry.id}`, {
      id: entry.id,
      d: entry.d,
      m: entry.m,
      l: normalizeLegs(entry.l),
      n: entry.n || '',
      s: entry.s ? 1 : 0,
      q: entry.q || '',
    });
  }

  const existingSnap = await colRef.get();
  const ops: Array<{ type: 'set'; id: string; data: Record<string, unknown> } | { type: 'del'; id: string }> = [];

  for (const [id, data] of desired.entries()) {
    ops.push({ type: 'set', id, data });
  }

  for (const doc of existingSnap.docs) {
    const id = doc.id;
    const isChiTieuDoc = id === 'cfg' || id.startsWith('e') || (id.startsWith('n') && /^\d{4}$/.test(id.slice(1)));
    if (isChiTieuDoc && !desired.has(id)) {
      ops.push({ type: 'del', id });
    }
  }

  // Ghi theo batch tối đa 450 thao tác (giới hạn Firestore là 500)
  for (let i = 0; i < ops.length; i += 450) {
    const batch = db.batch();
    const chunk = ops.slice(i, i + 450);
    for (const op of chunk) {
      const ref = colRef.doc(op.id);
      if (op.type === 'del') {
        batch.delete(ref);
      } else {
        batch.set(ref, op.data);
      }
    }
    await batch.commit();
  }
}
