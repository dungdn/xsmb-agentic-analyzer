import { DrawSnapshotForRules } from '../rules/heuristic.types';

const PRIZE_LAYOUT = [
  'DB', 'G1', 'G2', 'G2', 'G3', 'G3', 'G3', 'G3', 'G3', 'G3', 'G4', 'G4', 'G4', 'G4',
  'G5', 'G5', 'G5', 'G5', 'G5', 'G5', 'G6', 'G6', 'G6', 'G7', 'G7', 'G7', 'G7',
];
const DIGITS: Record<string, number> = { DB: 5, G1: 5, G2: 5, G3: 5, G4: 4, G5: 4, G6: 3, G7: 2 };

export function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Sinh dữ liệu XSMB i.i.d. 27 giải (mọi chữ số độc lập, đều) — dùng làm giả thuyết không H0 để hiệu chuẩn kiểm định. */
export function generateIidDraws(count: number, rnd: () => number): DrawSnapshotForRules[] {
  const base = Date.UTC(2005, 9, 1);
  const out: DrawSnapshotForRules[] = [];
  for (let i = 0; i < count; i++) {
    const seq: Record<string, number> = {};
    const results = PRIZE_LAYOUT.map((code) => {
      seq[code] = (seq[code] ?? 0) + 1;
      const v = Array.from({ length: DIGITS[code] }, () => Math.floor(rnd() * 10)).join('');
      return {
        prizeCode: code,
        sequenceNo: seq[code],
        resultValue: v,
        last2Digits: v.slice(-2),
        last3Digits: v.length >= 3 ? v.slice(-3) : null,
      };
    });
    out.push({ drawDate: new Date(base + i * 86400000).toISOString().slice(0, 10), results });
  }
  return out;
}
