import { DrawSnapshotForRules, getPrizeValue } from './heuristic.types';

export type PascalOrder = 'DB_G1' | 'G1_DB';

export interface PascalResult {
  /** Các hàng của tam giác, từ dãy đầu vào (10 chữ số) tới 2 chữ số cuối. */
  rows: string[];
  /** Con Pascal AB (hàng cuối, 2 chữ số). */
  pair: string;
  /** Hàng 3 chữ số kề cuối, dùng làm càng cho Đề 3 càng. */
  threeDigits: string;
}

const FIVE_DIGITS = /^\d{5}$/;

/** Dựng tam giác: mỗi hàng = (a[i] + a[i+1]) mod 10, tới khi còn 2 chữ số. Làm việc trên chuỗi để giữ số 0 đứng đầu. */
export function buildPascalTriangle(digits: string): string[] {
  if (!/^\d{3,}$/.test(digits)) return [];
  const rows = [digits];
  let cur = digits.split('').map(Number);
  while (cur.length > 2) {
    cur = cur.slice(0, -1).map((v, i) => (v + cur[i + 1]) % 10);
    rows.push(cur.join(''));
  }
  return rows;
}

export function pascalFromDbG1(db: string | null, g1: string | null, order: PascalOrder): PascalResult | null {
  if (!db || !g1 || !FIVE_DIGITS.test(db) || !FIVE_DIGITS.test(g1)) return null;
  const rows = buildPascalTriangle(order === 'DB_G1' ? `${db}${g1}` : `${g1}${db}`);
  if (rows.length < 3) return null;
  return { rows, pair: rows[rows.length - 1], threeDigits: rows[rows.length - 2] };
}

export function pascalFromDraw(draw: DrawSnapshotForRules, order: PascalOrder): PascalResult | null {
  return pascalFromDbG1(getPrizeValue(draw, 'DB'), getPrizeValue(draw, 'G1'), order);
}

export const PASCAL_RULE_IDS = new Set(['lo_pascal_db_g1', 'lo_pascal_g1_db', 'de_pascal_db_g1', 'de_3cang_pascal']);

/**
 * Hệ số giảm trọng số mặc định cho các rule có tập ứng viên rất nhỏ (1–2 số) để không lấn át rule dàn lớn
 * cho tới khi backtest chứng minh có lợi thế (xem docs/improvement/cp_pascal_cau_plan.md §3.3).
 */
export const PASCAL_DAMPER = 0.6;

export function getRuleDamper(ruleId: string): number {
  if (ruleId === 'de_markov_dynamic') return 0.8;
  if (PASCAL_RULE_IDS.has(ruleId)) return PASCAL_DAMPER;
  return 1.0;
}
