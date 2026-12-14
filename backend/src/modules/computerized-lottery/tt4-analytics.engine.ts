import {
  exactBinomialTwoSidedPValue,
  PayoutTier,
  expectedPayout,
  roiNullBand,
} from '../statistical-tests/math/exact-tests';
import { analyzeSingleDigitPosition, PositionalAnalysis } from './dt123-analytics.engine';

export const TT4_ENGINE_VERSION = 'tt4-ensemble-mmr-v1.2.0';

/**
 * Bảng giải Thần Tài 4 (chấm theo hạng cao nhất, thứ tự: 4 số → 3 đầu → 3 cuối → 2 đầu → 2 cuối)
 * kèm xác suất chính xác của từng hạng (kiểm chứng bằng liệt kê 10.000 kết quả trong test).
 */
export const TT4_PRIZE_TABLE: PayoutTier[] = [
  { tier: 'GIAI_NHAT_1220X', probability: 1 / 10000, multiple: 1220 },
  { tier: 'GIAI_NHI_3_DAU_110X', probability: 9 / 10000, multiple: 110 },
  { tier: 'GIAI_BA_3_CUOI_110X', probability: 9 / 10000, multiple: 110 },
  { tier: 'GIAI_TU_2_DAU_10X', probability: 90 / 10000, multiple: 10 },
  { tier: 'GIAI_NAM_2_CUOI_10X', probability: 90 / 10000, multiple: 10 },
];

/** E[Payout] của 1 vé ngẫu nhiên = 0.5000 (50.00% mệnh giá vé). */
export const TT4_THEORETICAL_RETURN_MULTIPLE = expectedPayout(TT4_PRIZE_TABLE);

export interface Tt4DrawItem {
  drawDate: string;
  fullCode: string; // 4 chữ số (0000-9999)
}

export interface Tt4SuggestionsResult {
  asOfDate: string;
  totalDrawsUsed: number;
  algorithmVersion: string;
  first2Top: Array<{ value: string; score: number }>;
  last2Top: Array<{ value: string; score: number }>;
  recommendedNumbers: Array<{
    fullCode: string;
    digitSum: number;
    score: number;
    reason: string;
  }>;
  disclaimer: string;
}

export interface Tt4BacktestResult {
  algorithmVersion: string;
  totalDrawsAnalyzed: number;
  evaluatedDraws: number;
  exact4Hits: number;
  first3Hits: number;
  last3Hits: number;
  first2Hits: number;
  last2Hits: number;
  any2OrBetterHitRate: number;
  any2OrBetterBaselineRate: number;
  any2OrBetterPValue: number;
  winningTicketsCount: number;
  empiricalReturnMultiple: number;
  theoreticalReturnMultiple: number;
  roiNullBand95: { lower: number; upper: number; standardError: number };
  roiWithinNullBand: boolean;
  roiNote: string;
  prizeBreakdown: Record<string, number>;
}

export function computeTt4Analytics(orderedDraws: Tt4DrawItem[]): {
  algorithmVersion: string;
  totalDraws: number;
  positions: {
    d1: PositionalAnalysis;
    d2: PositionalAnalysis;
    d3: PositionalAnalysis;
    d4: PositionalAnalysis;
  };
  sumDistribution: Array<{ sum: number; count: number }>;
} {
  const d1 = analyzeSingleDigitPosition(
    orderedDraws.map((x) => x.fullCode[0]),
    'Hàng nghìn (d1)',
  );
  const d2 = analyzeSingleDigitPosition(
    orderedDraws.map((x) => x.fullCode[1]),
    'Hàng trăm (d2)',
  );
  const d3 = analyzeSingleDigitPosition(
    orderedDraws.map((x) => x.fullCode[2]),
    'Hàng chục (d3)',
  );
  const d4 = analyzeSingleDigitPosition(
    orderedDraws.map((x) => x.fullCode[3]),
    'Hàng đơn vị (d4)',
  );

  const sumCounts = new Map<number, number>();
  for (let s = 0; s <= 36; s++) sumCounts.set(s, 0);
  for (const x of orderedDraws) {
    const s =
      Number(x.fullCode[0]) + Number(x.fullCode[1]) + Number(x.fullCode[2]) + Number(x.fullCode[3]);
    sumCounts.set(s, (sumCounts.get(s) ?? 0) + 1);
  }

  return {
    algorithmVersion: TT4_ENGINE_VERSION,
    totalDraws: orderedDraws.length,
    positions: { d1, d2, d3, d4 },
    sumDistribution: Array.from(sumCounts.entries()).map(([sum, count]) => ({ sum, count })),
  };
}

export function generateTt4Suggestions(orderedDraws: Tt4DrawItem[]): Tt4SuggestionsResult {
  if (orderedDraws.length === 0) {
    throw new Error('Chưa có dữ liệu Thần Tài 4 để tổng hợp gợi ý.');
  }
  const latest = orderedDraws[orderedDraws.length - 1];
  const analytics = computeTt4Analytics(orderedDraws);
  const { d1, d2, d3, d4 } = analytics.positions;

  const first2Pool: Array<{ value: string; score: number }> = [];
  for (const a of d1.digits.slice(0, 5)) {
    for (const b of d2.digits.slice(0, 5)) {
      first2Pool.push({
        value: `${a.digit}${b.digit}`,
        score: Number((a.weightedScore * b.weightedScore * 100).toFixed(4)),
      });
    }
  }
  const first2Top: Array<{ value: string; score: number }> = [];
  const usedF2Head = new Set<string>();
  const usedF2Tail = new Set<string>();
  const f2Rem = [...first2Pool];
  while (first2Top.length < 5 && f2Rem.length > 0) {
    let bestIdx = 0;
    let bestMmr = -1;
    for (let i = 0; i < f2Rem.length; i++) {
      const c = f2Rem[i];
      let pen = 1.0;
      if (usedF2Head.has(c.value[0])) pen *= 0.55;
      if (usedF2Tail.has(c.value[1])) pen *= 0.55;
      if (c.score * pen > bestMmr) {
        bestMmr = c.score * pen;
        bestIdx = i;
      }
    }
    const chosen = f2Rem.splice(bestIdx, 1)[0];
    first2Top.push(chosen);
    usedF2Head.add(chosen.value[0]);
    usedF2Tail.add(chosen.value[1]);
  }

  const last2Pool: Array<{ value: string; score: number }> = [];
  for (const c of d3.digits.slice(0, 5)) {
    for (const d of d4.digits.slice(0, 5)) {
      last2Pool.push({
        value: `${c.digit}${d.digit}`,
        score: Number((c.weightedScore * d.weightedScore * 100).toFixed(4)),
      });
    }
  }
  const last2Top: Array<{ value: string; score: number }> = [];
  const usedL2Head = new Set<string>();
  const usedL2Tail = new Set<string>();
  const l2Rem = [...last2Pool];
  while (last2Top.length < 5 && l2Rem.length > 0) {
    let bestIdx = 0;
    let bestMmr = -1;
    for (let i = 0; i < l2Rem.length; i++) {
      const c = l2Rem[i];
      let pen = 1.0;
      if (usedL2Head.has(c.value[0])) pen *= 0.55;
      if (usedL2Tail.has(c.value[1])) pen *= 0.55;
      if (c.score * pen > bestMmr) {
        bestMmr = c.score * pen;
        bestIdx = i;
      }
    }
    const chosen = l2Rem.splice(bestIdx, 1)[0];
    last2Top.push(chosen);
    usedL2Head.add(chosen.value[0]);
    usedL2Tail.add(chosen.value[1]);
  }

  // Ghép từ pool rộng (Top 10 first2 × Top 10 last2), áp Bell-curve Tổng [18] + Parity Balance + MMR Diversity
  // Đảm bảo 5 bộ số đầu ra có 5 cặp 2-số-đầu KHÁC NHAU và 5 cặp 2-số-cuối KHÁC NHAU (tối đa hóa độ phủ 5 hạng giải!)
  const top10F2 = [...first2Pool].sort((a, b) => b.score - a.score).slice(0, 12);
  const top10L2 = [...last2Pool].sort((a, b) => b.score - a.score).slice(0, 12);
  const pool4: Array<{ fullCode: string; digitSum: number; score: number; reason: string }> = [];

  for (const f2 of top10F2) {
    for (const l2 of top10L2) {
      const code = `${f2.value}${l2.value}`;
      const nums = [Number(code[0]), Number(code[1]), Number(code[2]), Number(code[3])];
      const digitSum = nums[0] + nums[1] + nums[2] + nums[3];
      const sumWeight = Math.exp(-Math.pow((digitSum - 18) / 7.5, 2));
      const evens = nums.filter((n) => n % 2 === 0).length;
      const parityBonus = evens >= 1 && evens <= 3 ? 1.08 : 0.9;
      const score = Number((f2.score * l2.score * sumWeight * parityBonus).toFixed(4));
      pool4.push({
        fullCode: code,
        digitSum,
        score,
        reason: `2 số đầu ${f2.value} × 2 số cuối ${l2.value} (tổng = ${digitSum}, ${evens}C/${4 - evens}L)`,
      });
    }
  }

  const recommendedNumbers: Array<{ fullCode: string; digitSum: number; score: number; reason: string }> = [];
  const usedFirst2 = new Set<string>();
  const usedLast2 = new Set<string>();
  const rem4 = [...pool4];

  while (recommendedNumbers.length < 5 && rem4.length > 0) {
    let bestIdx = 0;
    let bestMmr = -1;
    for (let i = 0; i < rem4.length; i++) {
      const c = rem4[i];
      const f2 = c.fullCode.slice(0, 2);
      const l2 = c.fullCode.slice(2, 4);
      let pen = 1.0;
      if (usedFirst2.has(f2)) pen *= 0.15; // Phạt mạnh trùng 2 số đầu
      if (usedLast2.has(l2)) pen *= 0.15; // Phạt mạnh trùng 2 số cuối
      const mmr = c.score * pen;
      if (mmr > bestMmr) {
        bestMmr = mmr;
        bestIdx = i;
      }
    }
    const chosen = rem4.splice(bestIdx, 1)[0];
    recommendedNumbers.push(chosen);
    usedFirst2.add(chosen.fullCode.slice(0, 2));
    usedLast2.add(chosen.fullCode.slice(2, 4));
  }

  return {
    asOfDate: latest.drawDate,
    totalDrawsUsed: orderedDraws.length,
    algorithmVersion: TT4_ENGINE_VERSION,
    first2Top,
    last2Top,
    recommendedNumbers,
    disclaimer:
      'CHỈ PHỤC VỤ THAM KHẢO & NGHIÊN CỨU LOCAL: Gợi ý Thần Tài 4 dùng Multi-Signal Ensemble (Markov α=20 + Momentum 30 kỳ + Gap) kết hợp Bell-Curve Tổng & MMR Diversity phủ 5 đầu/đuôi khác nhau. Kết quả thực tế vẫn là ngẫu nhiên độc lập.',
  };
}

/**
 * Chấm giải chính thức Thần Tài 4 (5 hạng giải):
 * - Trúng cả 4 số: 1220x
 * - Trúng 3 số đầu: 110x
 * - Trúng 3 số cuối: 110x
 * - Trúng 2 số đầu: 10x
 * - Trúng 2 số cuối: 10x
 */
export function evaluateTt4TicketPayout(
  pred4: string,
  actual4: string,
): { prizeTier: string; payoutMultiple: number } {
  if (pred4 === actual4) return { prizeTier: 'GIAI_NHAT_1220X', payoutMultiple: 1220 };
  if (pred4.slice(0, 3) === actual4.slice(0, 3)) {
    return { prizeTier: 'GIAI_NHI_3_DAU_110X', payoutMultiple: 110 };
  }
  if (pred4.slice(1, 4) === actual4.slice(1, 4)) {
    return { prizeTier: 'GIAI_BA_3_CUOI_110X', payoutMultiple: 110 };
  }
  if (pred4.slice(0, 2) === actual4.slice(0, 2)) {
    return { prizeTier: 'GIAI_TU_2_DAU_10X', payoutMultiple: 10 };
  }
  if (pred4.slice(2, 4) === actual4.slice(2, 4)) {
    return { prizeTier: 'GIAI_NAM_2_CUOI_10X', payoutMultiple: 10 };
  }
  return { prizeTier: 'KHONG_TRUNG', payoutMultiple: 0 };
}

export function runTt4WalkForwardBacktest(orderedDraws: Tt4DrawItem[]): Tt4BacktestResult {
  const warmup = Math.min(30, Math.floor(orderedDraws.length / 3));
  let evaluatedDraws = 0;
  let exact4Hits = 0;
  let first3Hits = 0;
  let last3Hits = 0;
  let first2Hits = 0;
  let last2Hits = 0;
  let winningTicketsCount = 0;
  let totalPayoutMultiple = 0;
  const prizeBreakdown: Record<string, number> = {};

  for (let t = warmup; t < orderedDraws.length - 1; t++) {
    const history = orderedDraws.slice(0, t + 1);
    const sug = generateTt4Suggestions(history);
    const pred = sug.recommendedNumbers[0].fullCode;
    const actual = orderedDraws[t + 1].fullCode;

    evaluatedDraws++;
    const { prizeTier, payoutMultiple } = evaluateTt4TicketPayout(pred, actual);
    if (prizeTier === 'GIAI_NHAT_1220X') exact4Hits++;
    else if (prizeTier === 'GIAI_NHI_3_DAU_110X') first3Hits++;
    else if (prizeTier === 'GIAI_BA_3_CUOI_110X') last3Hits++;
    else if (prizeTier === 'GIAI_TU_2_DAU_10X') first2Hits++;
    else if (prizeTier === 'GIAI_NAM_2_CUOI_10X') last2Hits++;

    if (payoutMultiple > 0) winningTicketsCount++;
    totalPayoutMultiple += payoutMultiple;
    prizeBreakdown[prizeTier] = (prizeBreakdown[prizeTier] ?? 0) + 1;
  }

  // Xác suất trúng ít nhất 1 trong 5 giải của Thần Tài 4 = (1 + 9 + 9 + 90 + 90) / 10000 = 199 / 10000 = 1.99%
  const winBaseline = 199 / 10000;
  const band = roiNullBand(TT4_PRIZE_TABLE, evaluatedDraws);
  const empiricalRoi = evaluatedDraws > 0 ? totalPayoutMultiple / evaluatedDraws : 0;

  return {
    algorithmVersion: TT4_ENGINE_VERSION,
    totalDrawsAnalyzed: orderedDraws.length,
    evaluatedDraws,
    exact4Hits,
    first3Hits,
    last3Hits,
    first2Hits,
    last2Hits,
    any2OrBetterHitRate: evaluatedDraws > 0 ? winningTicketsCount / evaluatedDraws : 0,
    any2OrBetterBaselineRate: winBaseline,
    any2OrBetterPValue: evaluatedDraws >= 20 ? Number(exactBinomialTwoSidedPValue(winningTicketsCount, evaluatedDraws, winBaseline).toFixed(4)) : 1,
    winningTicketsCount,
    empiricalReturnMultiple:
      evaluatedDraws > 0 ? Number((totalPayoutMultiple / evaluatedDraws).toFixed(4)) : 0,
    theoreticalReturnMultiple: TT4_THEORETICAL_RETURN_MULTIPLE,
    roiNullBand95: {
      lower: Number(band.lower.toFixed(4)),
      upper: Number(band.upper.toFixed(4)),
      standardError: Number(band.standardError.toFixed(4)),
    },
    roiWithinNullBand: empiricalRoi >= band.lower && empiricalRoi <= band.upper,
    roiNote:
      'ROI nằm trong dải 95% của vé ngẫu nhiên nghĩa là không phân biệt được với may rủi. Xấp xỉ chuẩn kém chính xác với jackpot (đuôi nặng) khi số kỳ nhỏ.',
    prizeBreakdown,
  };
}
