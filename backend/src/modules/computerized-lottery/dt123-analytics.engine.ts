import { chiSquareSurvival } from '../statistical-tests/math/special-functions';
import {
  exactBinomialTwoSidedPValue,
  PayoutTier,
  expectedPayout,
  roiNullBand,
} from '../statistical-tests/math/exact-tests';
import { runChiSquareUniformityTest } from '../statistical-tests/math/statistical-tests.engine';

export const DT123_ENGINE_VERSION = 'dt123-ensemble-mmr-v1.2.0';

export interface Dt123DrawItem {
  drawDate: string;
  part1: string;
  part2: string;
  part3: string;
  fullCode: string;
}

export interface DigitScoreItem {
  digit: string;
  count: number;
  currentGap: number;
  markovProb: number;
  weightedScore: number;
}

export interface PositionalAnalysis {
  positionLabel: string;
  chiSquareStat: number;
  chiSquarePValue: number;
  assumptionsMet: boolean;
  digits: DigitScoreItem[];
}

export interface Dt123SuggestionsResult {
  asOfDate: string;
  totalDrawsUsed: number;
  algorithmVersion: string;
  part1Top: Array<{ value: string; score: number; markovProb: number; currentGap: number }>;
  part2Top: Array<{ value: string; score: number; reason: string }>;
  part3Top: Array<{ value: string; score: number; digitSum: number; reason: string }>;
  recommendedTickets: Array<{
    fullCode: string;
    part1: string;
    part2: string;
    part3: string;
    combinedScore: number;
  }>;
  disclaimer: string;
}

export interface Dt123BacktestResult {
  algorithmVersion: string;
  totalDrawsAnalyzed: number;
  evaluatedDraws: number;
  part1Hits: number;
  part1HitRate: number;
  part1BaselineRate: number;
  part1PValue: number;
  part2PValue: number;
  part3PValue: number;
  part2Hits: number;
  part2HitRate: number;
  part2BaselineRate: number;
  part3Hits: number;
  part3HitRate: number;
  part3BaselineRate: number;
  winningTicketsCount: number;
  empiricalReturnMultiple: number; // Tổng tiền thưởng / Tổng tiền mua vé (mỗi kỳ 1 vé)
  theoreticalReturnMultiple: number;
  roiNullBand95: { lower: number; upper: number; standardError: number };
  roiWithinNullBand: boolean;
  roiNote: string;
  prizeBreakdown: Record<string, number>;
}

const DIGITS_0_9 = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Phân tích một vị trí chữ số đơn (0-9): tần suất, gap, Chi-square và Markov bậc 1 (Laplace smoothed).
 */
export function analyzeSingleDigitPosition(
  sequence: string[],
  positionLabel: string,
): PositionalAnalysis {
  const n = sequence.length;
  const counts = new Map<string, number>(DIGITS_0_9.map((d) => [d, 0]));
  const lastSeen = new Map<string, number>();

  sequence.forEach((d, idx) => {
    if (counts.has(d)) {
      counts.set(d, (counts.get(d) ?? 0) + 1);
      lastSeen.set(d, idx);
    }
  });

  // Ma trận chuyển trạng thái bậc 1 cho trạng thái hiện tại (phần tử cuối chuỗi)
  const latestDigit = n > 0 ? sequence[n - 1] : '0';
  let stateOcc = 0;
  const transHits = new Map<string, number>(DIGITS_0_9.map((d) => [d, 0]));
  for (let i = 0; i < n - 1; i++) {
    if (sequence[i] === latestDigit) {
      stateOcc++;
      const next = sequence[i + 1];
      if (transHits.has(next)) {
        transHits.set(next, (transHits.get(next) ?? 0) + 1);
      }
    }
  }

  const chi2 = runChiSquareUniformityTest(DIGITS_0_9.map((d) => counts.get(d) ?? 0));

  // Tần suất ngắn hạn (Rolling 30 kỳ gần nhất — Momentum)
  const recent30 = sequence.slice(-30);
  const recentCounts = new Map<string, number>(DIGITS_0_9.map((d) => [d, 0]));
  for (const d of recent30) {
    if (recentCounts.has(d)) recentCounts.set(d, (recentCounts.get(d) ?? 0) + 1);
  }
  const recentLen = Math.max(1, recent30.length);

  const digits: DigitScoreItem[] = DIGITS_0_9.map((d) => {
    const count = counts.get(d) ?? 0;
    const lastIdx = lastSeen.get(d);
    const currentGap = lastIdx !== undefined ? n - 1 - lastIdx : n;

    // Laplace Smoothing mạnh hơn (alpha = 20 -> prior = 2/20 = 0.1) để chống nhiễu trên mẫu nhỏ ~200 kỳ
    const markovProb = ((transHits.get(d) ?? 0) + 2) / (stateOcc + 20);
    const recent30Rate = (recentCounts.get(d) ?? 0) / recentLen;
    const empiricalRate = n > 0 ? count / n : 0.1;
    // Gap score nhẹ nhàng (bão hòa ở 15 kỳ) để cân bằng với momentum
    const gapScore = (Math.min(currentGap, 15) / 15) * 0.12 + 0.04;

    // Multi-Signal Ensemble: 40% Markov + 30% Momentum 30 kỳ + 15% Tần suất dài hạn + 15% Gap
    const weightedScore = Number(
      (markovProb * 0.4 + recent30Rate * 0.3 + empiricalRate * 0.15 + gapScore * 0.15).toFixed(5),
    );

    return {
      digit: d,
      count,
      currentGap,
      markovProb: Number(markovProb.toFixed(4)),
      weightedScore,
    };
  }).sort((a, b) => b.weightedScore - a.weightedScore || a.digit.localeCompare(b.digit));

  return {
    positionLabel,
    chiSquareStat: Number(chi2.statistic.toFixed(4)),
    chiSquarePValue: Number(chi2.pValue.toFixed(4)),
    assumptionsMet: chi2.assumptionsMet,
    digits,
  };
}

/**
 * Kiểm định độc lập chéo (Cross-Part Independence Chi-Square) giữa Bộ 1 (chẵn/lẻ) và Bộ 2 (chẵn/lẻ)
 * cũng như Bộ 2 (chẵn/lẻ) và Bộ 3 (chẵn/lẻ).
 */
export function testCrossPartIndependence(draws: Dt123DrawItem[]) {
  const n = draws.length;
  if (n < 20) {
    return {
      sampleSize: n,
      assumptionsMet: false,
      p1VsP2Chi2: 0,
      p1VsP2PValue: 1,
      p2VsP3Chi2: 0,
      p2VsP3PValue: 1,
      interpretation: 'Cần tối thiểu 20 kỳ quay để kiểm định tương quan chéo giữa các bộ số.',
    };
  }

  const calc2x2Chi2 = (pairs: Array<[number, number]>) => {
    const table = [
      [0, 0],
      [0, 0],
    ];
    for (const [a, b] of pairs) table[a][b]++;
    const row0 = table[0][0] + table[0][1];
    const row1 = table[1][0] + table[1][1];
    const col0 = table[0][0] + table[1][0];
    const col1 = table[0][1] + table[1][1];
    const total = row0 + row1;
    if (total === 0 || row0 === 0 || row1 === 0 || col0 === 0 || col1 === 0) {
      return { stat: 0, pValue: 1 };
    }
    const exp = [
      [(row0 * col0) / total, (row0 * col1) / total],
      [(row1 * col0) / total, (row1 * col1) / total],
    ];
    let stat = 0;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        stat += Math.pow(table[r][c] - exp[r][c], 2) / exp[r][c];
      }
    }
    return { stat: Number(stat.toFixed(4)), pValue: Number(chiSquareSurvival(stat, 1).toFixed(4)) };
  };

  const p1p2 = calc2x2Chi2(draws.map((d) => [Number(d.part1) % 2, Number(d.part2) % 2]));
  const p2p3 = calc2x2Chi2(draws.map((d) => [Number(d.part2) % 2, Number(d.part3) % 2]));

  return {
    sampleSize: n,
    assumptionsMet: true,
    p1VsP2Chi2: p1p2.stat,
    p1VsP2PValue: p1p2.pValue,
    p2VsP3Chi2: p2p3.stat,
    p2VsP3PValue: p2p3.pValue,
    interpretation:
      p1p2.pValue >= 0.05 && p2p3.pValue >= 0.05
        ? 'Chưa đủ bằng chứng bác bỏ tính độc lập giữa Bộ 1, Bộ 2 và Bộ 3 trong cùng kỳ quay.'
        : 'Phát hiện dấu hiệu tương quan chẵn/lẻ giữa các bộ trên mẫu hiện tại; cần kiểm chứng thêm với cỡ mẫu lớn hơn.',
  };
}

export function computeDt123Analytics(orderedDraws: Dt123DrawItem[]) {
  const part1Analysis = analyzeSingleDigitPosition(
    orderedDraws.map((d) => d.part1),
    'Bộ 1 (0–9)',
  );
  const part2Tens = analyzeSingleDigitPosition(
    orderedDraws.map((d) => d.part2[0]),
    'Bộ 2 — Hàng chục',
  );
  const part2Units = analyzeSingleDigitPosition(
    orderedDraws.map((d) => d.part2[1]),
    'Bộ 2 — Hàng đơn vị',
  );
  const part3Hundreds = analyzeSingleDigitPosition(
    orderedDraws.map((d) => d.part3[0]),
    'Bộ 3 — Hàng trăm',
  );
  const part3Tens = analyzeSingleDigitPosition(
    orderedDraws.map((d) => d.part3[1]),
    'Bộ 3 — Hàng chục',
  );
  const part3Units = analyzeSingleDigitPosition(
    orderedDraws.map((d) => d.part3[2]),
    'Bộ 3 — Hàng đơn vị',
  );

  // Phân phối Tổng 3 chữ số của Bộ 3 (0-27)
  const sumCounts = new Map<number, number>();
  for (let s = 0; s <= 27; s++) sumCounts.set(s, 0);
  for (const d of orderedDraws) {
    const s = Number(d.part3[0]) + Number(d.part3[1]) + Number(d.part3[2]);
    sumCounts.set(s, (sumCounts.get(s) ?? 0) + 1);
  }
  const part3SumDistribution = Array.from(sumCounts.entries()).map(([sum, count]) => ({
    sum,
    count,
  }));

  const crossPartIndependence = testCrossPartIndependence(orderedDraws);

  return {
    algorithmVersion: DT123_ENGINE_VERSION,
    totalDraws: orderedDraws.length,
    positions: {
      part1: part1Analysis,
      part2Tens,
      part2Units,
      part3Hundreds,
      part3Tens,
      part3Units,
    },
    part3SumDistribution,
    crossPartIndependence,
  };
}

export function generateDt123Suggestions(orderedDraws: Dt123DrawItem[]): Dt123SuggestionsResult {
  if (orderedDraws.length === 0) {
    throw new Error('Chưa có dữ liệu Điện toán 1-2-3 để tổng hợp gợi ý.');
  }
  const latest = orderedDraws[orderedDraws.length - 1];
  const analytics = computeDt123Analytics(orderedDraws);
  const { part1, part2Tens, part2Units, part3Hundreds, part3Tens, part3Units } = analytics.positions;

  const part1Top = part1.digits.slice(0, 3).map((d) => ({
    value: d.digit,
    score: d.weightedScore,
    markovProb: d.markovProb,
    currentGap: d.currentGap,
  }));

  // Ghép Top 5 hàng chục × Top 5 hàng đơn vị cho Bộ 2 → chọn Top 5 đa dạng bằng MMR Diversity
  const part2Pool: Array<{ value: string; score: number; reason: string }> = [];
  for (const t of part2Tens.digits.slice(0, 5)) {
    for (const u of part2Units.digits.slice(0, 5)) {
      part2Pool.push({
        value: `${t.digit}${u.digit}`,
        score: Number((t.weightedScore * u.weightedScore * 100).toFixed(4)),
        reason: `Chục ${t.digit} (Markov ${(t.markovProb * 100).toFixed(1)}%) × Đơn vị ${u.digit} (${(u.markovProb * 100).toFixed(1)}%)`,
      });
    }
  }
  const part2Top: Array<{ value: string; score: number; reason: string }> = [];
  const usedP2Tens = new Set<string>();
  const usedP2Units = new Set<string>();
  const p2Remaining = [...part2Pool];
  while (part2Top.length < 5 && p2Remaining.length > 0) {
    let bestIdx = 0;
    let bestMmr = -1;
    for (let i = 0; i < p2Remaining.length; i++) {
      const c = p2Remaining[i];
      let penalty = 1.0;
      if (usedP2Tens.has(c.value[0])) penalty *= 0.55;
      if (usedP2Units.has(c.value[1])) penalty *= 0.55;
      const mmr = c.score * penalty;
      if (mmr > bestMmr) {
        bestMmr = mmr;
        bestIdx = i;
      }
    }
    const chosen = p2Remaining.splice(bestIdx, 1)[0];
    part2Top.push(chosen);
    usedP2Tens.add(chosen.value[0]);
    usedP2Units.add(chosen.value[1]);
  }

  // Ghép Top 5 trăm × Top 5 chục × Top 5 đơn vị cho Bộ 3 → Bell-curve Tổng [13.5] + Parity + MMR Diversity
  const part3Pool: Array<{ value: string; score: number; digitSum: number; reason: string }> = [];
  for (const h of part3Hundreds.digits.slice(0, 5)) {
    for (const t of part3Tens.digits.slice(0, 5)) {
      for (const u of part3Units.digits.slice(0, 5)) {
        const d0 = Number(h.digit);
        const d1 = Number(t.digit);
        const d2 = Number(u.digit);
        const digitSum = d0 + d1 + d2;
        const sumWeight = Math.exp(-Math.pow((digitSum - 13.5) / 6.0, 2));
        const evens = (d0 % 2 === 0 ? 1 : 0) + (d1 % 2 === 0 ? 1 : 0) + (d2 % 2 === 0 ? 1 : 0);
        const parityBonus = evens === 1 || evens === 2 ? 1.08 : 0.94;
        const score = Number(
          (h.weightedScore * t.weightedScore * u.weightedScore * 1000 * sumWeight * parityBonus).toFixed(4),
        );
        part3Pool.push({
          value: `${h.digit}${t.digit}${u.digit}`,
          score,
          digitSum,
          reason: `Ensemble (${h.digit}×${t.digit}×${u.digit}), tổng = ${digitSum}`,
        });
      }
    }
  }
  const part3Top: Array<{ value: string; score: number; digitSum: number; reason: string }> = [];
  const usedP3H = new Set<string>();
  const usedP3T = new Set<string>();
  const usedP3U = new Set<string>();
  const p3Remaining = [...part3Pool];
  while (part3Top.length < 5 && p3Remaining.length > 0) {
    let bestIdx = 0;
    let bestMmr = -1;
    for (let i = 0; i < p3Remaining.length; i++) {
      const c = p3Remaining[i];
      let penalty = 1.0;
      if (usedP3H.has(c.value[0])) penalty *= 0.45;
      if (usedP3T.has(c.value[1])) penalty *= 0.65;
      if (usedP3U.has(c.value[2])) penalty *= 0.65;
      const mmr = c.score * penalty;
      if (mmr > bestMmr) {
        bestMmr = mmr;
        bestIdx = i;
      }
    }
    const chosen = p3Remaining.splice(bestIdx, 1)[0];
    part3Top.push(chosen);
    usedP3H.add(chosen.value[0]);
    usedP3T.add(chosen.value[1]);
    usedP3U.add(chosen.value[2]);
  }

  // Ghép Top 3 bộ vé 1-2-3 hoàn chỉnh
  const recommendedTickets = [0, 1, 2].map((idx) => {
    const p1 = part1Top[idx] ?? part1Top[0];
    const p2 = part2Top[idx] ?? part2Top[0];
    const p3 = part3Top[idx] ?? part3Top[0];
    return {
      fullCode: `${p1.value}-${p2.value}-${p3.value}`,
      part1: p1.value,
      part2: p2.value,
      part3: p3.value,
      combinedScore: Number((p1.score * 10 + p2.score + p3.score).toFixed(4)),
    };
  });

  return {
    asOfDate: latest.drawDate,
    totalDrawsUsed: orderedDraws.length,
    algorithmVersion: DT123_ENGINE_VERSION,
    part1Top,
    part2Top,
    part3Top,
    recommendedTickets,
    disclaimer:
      'CHỈ PHỤC VỤ THAM KHẢO & NGHIÊN CỨU LOCAL: Gợi ý sinh từ mô hình phân rã vị trí chữ số + Markov bậc 1 (Laplace smoothed). Kết quả Điện toán 1-2-3 thực tế là ngẫu nhiên độc lập.',
  };
}

/**
 * Tính hệ số trả thưởng chính thức của Xổ số Điện toán 1-2-3 (theo mệnh giá vé):
 * - Trúng cả 3 bộ: 40.000x
 * - Trúng Bộ 2 & 3: 6.000x
 * - Trúng Bộ 1 & 3: 500x
 * - Trúng riêng Bộ 3: 100x
 * - Trúng Bộ 1 & 2: 100x
 * - Trúng riêng Bộ 2: 5x
 * - Trúng riêng Bộ 1: 1x
 */
export function evaluateDt123TicketPayout(
  pred: { part1: string; part2: string; part3: string },
  actual: { part1: string; part2: string; part3: string },
): { prizeTier: string; payoutMultiple: number } {
  const m1 = pred.part1 === actual.part1;
  const m2 = pred.part2 === actual.part2;
  const m3 = pred.part3 === actual.part3;

  if (m1 && m2 && m3) return { prizeTier: 'GIAI_NHAT_40000X', payoutMultiple: 40000 };
  if (!m1 && m2 && m3) return { prizeTier: 'GIAI_NHI_6000X', payoutMultiple: 6000 };
  if (m1 && !m2 && m3) return { prizeTier: 'GIAI_BA_500X', payoutMultiple: 500 };
  if (!m1 && !m2 && m3) return { prizeTier: 'GIAI_TU_100X', payoutMultiple: 100 };
  if (m1 && m2 && !m3) return { prizeTier: 'GIAI_NAM_100X', payoutMultiple: 100 };
  if (!m1 && m2 && !m3) return { prizeTier: 'GIAI_SAU_5X', payoutMultiple: 5 };
  if (m1 && !m2 && !m3) return { prizeTier: 'GIAI_BAY_1X', payoutMultiple: 1 };
  return { prizeTier: 'KHONG_TRUNG', payoutMultiple: 0 };
}

const P1 = 0.1;
const P2 = 0.01;
const P3 = 0.001;

/**
 * Bảng giải Điện toán 1-2-3 (hệ số theo mệnh giá vé) kèm xác suất chính xác của từng hạng cho 1 vé ngẫu nhiên.
 * Hạng cuối cùng "Giải Bảy" = chỉ trúng Bộ 1: p1·(1−p2)·(1−p3) = 0.098901 (không phải 0.08901).
 * Hệ số các hạng 500×/100×/100×/5×/1× lấy từ tài liệu dự án, chưa đối chiếu được nguồn chính thức.
 */
export const DT123_PRIZE_TABLE: PayoutTier[] = [
  { tier: 'GIAI_NHAT_40000X', probability: P1 * P2 * P3, multiple: 40000 },
  { tier: 'GIAI_NHI_6000X', probability: (1 - P1) * P2 * P3, multiple: 6000 },
  { tier: 'GIAI_BA_500X', probability: P1 * (1 - P2) * P3, multiple: 500 },
  { tier: 'GIAI_TU_100X', probability: (1 - P1) * (1 - P2) * P3, multiple: 100 },
  { tier: 'GIAI_NAM_100X', probability: P1 * P2 * (1 - P3), multiple: 100 },
  { tier: 'GIAI_SAU_5X', probability: (1 - P1) * P2 * (1 - P3), multiple: 5 },
  { tier: 'GIAI_BAY_1X', probability: P1 * (1 - P2) * (1 - P3), multiple: 1 },
];

/** E[Payout] của 1 vé ngẫu nhiên = 0.476356 (47.64% mệnh giá vé). */
export const DT123_THEORETICAL_RETURN_MULTIPLE = expectedPayout(DT123_PRIZE_TABLE);

export function runDt123WalkForwardBacktest(orderedDraws: Dt123DrawItem[]): Dt123BacktestResult {
  const warmup = Math.min(30, Math.floor(orderedDraws.length / 3));
  let evaluatedDraws = 0;
  let part1Hits = 0;
  let part2Hits = 0;
  let part3Hits = 0;
  let winningTicketsCount = 0;
  let totalPayoutMultiple = 0;
  const prizeBreakdown: Record<string, number> = {};

  for (let t = warmup; t < orderedDraws.length - 1; t++) {
    const history = orderedDraws.slice(0, t + 1);
    const sug = generateDt123Suggestions(history);
    const topTicket = sug.recommendedTickets[0];
    const actual = orderedDraws[t + 1];

    evaluatedDraws++;
    if (topTicket.part1 === actual.part1) part1Hits++;
    if (topTicket.part2 === actual.part2) part2Hits++;
    if (topTicket.part3 === actual.part3) part3Hits++;

    const { prizeTier, payoutMultiple } = evaluateDt123TicketPayout(topTicket, actual);
    if (payoutMultiple > 0) winningTicketsCount++;
    totalPayoutMultiple += payoutMultiple;
    prizeBreakdown[prizeTier] = (prizeBreakdown[prizeTier] ?? 0) + 1;
  }

  const band = roiNullBand(DT123_PRIZE_TABLE, evaluatedDraws);
  const empiricalRoi = evaluatedDraws > 0 ? totalPayoutMultiple / evaluatedDraws : 0;

  return {
    algorithmVersion: DT123_ENGINE_VERSION,
    totalDrawsAnalyzed: orderedDraws.length,
    evaluatedDraws,
    part1Hits,
    part1HitRate: evaluatedDraws > 0 ? part1Hits / evaluatedDraws : 0,
    part1BaselineRate: P1,
    part1PValue: evaluatedDraws >= 20 ? Number(exactBinomialTwoSidedPValue(part1Hits, evaluatedDraws, P1).toFixed(4)) : 1,
    part2PValue: evaluatedDraws >= 20 ? Number(exactBinomialTwoSidedPValue(part2Hits, evaluatedDraws, P2).toFixed(4)) : 1,
    part3PValue: evaluatedDraws >= 20 ? Number(exactBinomialTwoSidedPValue(part3Hits, evaluatedDraws, P3).toFixed(4)) : 1,
    part2Hits,
    part2HitRate: evaluatedDraws > 0 ? part2Hits / evaluatedDraws : 0,
    part2BaselineRate: P2,
    part3Hits,
    part3HitRate: evaluatedDraws > 0 ? part3Hits / evaluatedDraws : 0,
    part3BaselineRate: P3,
    winningTicketsCount,
    empiricalReturnMultiple:
      evaluatedDraws > 0 ? Number((totalPayoutMultiple / evaluatedDraws).toFixed(4)) : 0,
    theoreticalReturnMultiple: DT123_THEORETICAL_RETURN_MULTIPLE,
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
