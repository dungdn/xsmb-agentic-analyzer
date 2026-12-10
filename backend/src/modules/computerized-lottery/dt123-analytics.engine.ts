import { chiSquareSurvival, twoSidedNormalPValue } from '../statistical-tests/math/special-functions';
import { runChiSquareUniformityTest } from '../statistical-tests/math/statistical-tests.engine';

export const DT123_ENGINE_VERSION = 'dt123-factorized-v1.0.0';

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
  part2Hits: number;
  part2HitRate: number;
  part2BaselineRate: number;
  part3Hits: number;
  part3HitRate: number;
  part3BaselineRate: number;
  winningTicketsCount: number;
  empiricalReturnMultiple: number; // Tổng tiền thưởng / Tổng tiền mua vé (mỗi kỳ 1 vé)
  theoreticalReturnMultiple: number;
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
  const avgCount = n / 10;

  const digits: DigitScoreItem[] = DIGITS_0_9.map((d) => {
    const count = counts.get(d) ?? 0;
    const lastIdx = lastSeen.get(d);
    const currentGap = lastIdx !== undefined ? n - 1 - lastIdx : n;
    // Laplace Smoothing với prior 0.1 (alpha = 10 -> 10 * 0.1 = 1)
    const markovProb = ( (transHits.get(d) ?? 0) + 1 ) / (stateOcc + 10);
    // Weighted Score kết hợp: 65% Markov bậc 1 + 35% cân bằng tần suất thực nghiệm
    const empiricalRate = n > 0 ? count / n : 0.1;
    const balanceFactor = avgCount > 0 ? Math.max(0.5, Math.min(1.5, empiricalRate / 0.1)) : 1;
    const weightedScore = Number((markovProb * 0.65 + (0.1 * balanceFactor) * 0.35).toFixed(5));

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

  // Ghép Top 3 hàng chục × Top 3 hàng đơn vị cho Bộ 2 → lấy Top 5
  const part2Candidates: Array<{ value: string; score: number; reason: string }> = [];
  for (const t of part2Tens.digits.slice(0, 3)) {
    for (const u of part2Units.digits.slice(0, 3)) {
      part2Candidates.push({
        value: `${t.digit}${u.digit}`,
        score: Number((t.weightedScore * u.weightedScore * 100).toFixed(4)),
        reason: `Chục ${t.digit} (Markov ${(t.markovProb * 100).toFixed(1)}%) × Đơn vị ${u.digit} (${(u.markovProb * 100).toFixed(1)}%)`,
      });
    }
  }
  const part2Top = part2Candidates.sort((a, b) => b.score - a.score).slice(0, 5);

  // Ghép Top 3 hàng trăm × Top 3 hàng chục × Top 3 hàng đơn vị cho Bộ 3 → ưu tiên tổng nằm trong vùng trung tâm [9..18]
  const part3Candidates: Array<{ value: string; score: number; digitSum: number; reason: string }> = [];
  for (const h of part3Hundreds.digits.slice(0, 3)) {
    for (const t of part3Tens.digits.slice(0, 3)) {
      for (const u of part3Units.digits.slice(0, 3)) {
        const digitSum = Number(h.digit) + Number(t.digit) + Number(u.digit);
        const centralBonus = digitSum >= 9 && digitSum <= 18 ? 1.1 : 1.0;
        const score = Number((h.weightedScore * t.weightedScore * u.weightedScore * 1000 * centralBonus).toFixed(4));
        part3Candidates.push({
          value: `${h.digit}${t.digit}${u.digit}`,
          score,
          digitSum,
          reason: `Phân rã vị trí (${h.digit}×${t.digit}×${u.digit}), tổng 3 số = ${digitSum}`,
        });
      }
    }
  }
  const part3Top = part3Candidates.sort((a, b) => b.score - a.score).slice(0, 5);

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

/**
 * Kỳ vọng trả thưởng lý thuyết chính xác của 1 vé Điện toán 1-2-3 ngẫu nhiên:
 * E[Payout] = 40000*(1e-6) + 6000*(9e-6) + 500*(9.9e-5) + 100*(8.91e-4) + 100*(9.99e-4) + 5*(8.991e-3) + 1*(0.08901)
 *           = 0.04 + 0.054 + 0.0495 + 0.0891 + 0.0999 + 0.044955 + 0.08901 = 0.466465 (46.65% mệnh giá vé)
 */
export const DT123_THEORETICAL_RETURN_MULTIPLE = 0.466465;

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

  const p1Baseline = 0.1;
  const p1Std = Math.sqrt(evaluatedDraws * p1Baseline * (1 - p1Baseline));
  const p1Z = p1Std > 0 ? (part1Hits - evaluatedDraws * p1Baseline) / p1Std : 0;

  return {
    algorithmVersion: DT123_ENGINE_VERSION,
    totalDrawsAnalyzed: orderedDraws.length,
    evaluatedDraws,
    part1Hits,
    part1HitRate: evaluatedDraws > 0 ? part1Hits / evaluatedDraws : 0,
    part1BaselineRate: 0.1,
    part1PValue: evaluatedDraws >= 20 ? Number(twoSidedNormalPValue(p1Z).toFixed(4)) : 1,
    part2Hits,
    part2HitRate: evaluatedDraws > 0 ? part2Hits / evaluatedDraws : 0,
    part2BaselineRate: 0.01,
    part3Hits,
    part3HitRate: evaluatedDraws > 0 ? part3Hits / evaluatedDraws : 0,
    part3BaselineRate: 0.001,
    winningTicketsCount,
    empiricalReturnMultiple:
      evaluatedDraws > 0 ? Number((totalPayoutMultiple / evaluatedDraws).toFixed(4)) : 0,
    theoreticalReturnMultiple: DT123_THEORETICAL_RETURN_MULTIPLE,
    prizeBreakdown,
  };
}
