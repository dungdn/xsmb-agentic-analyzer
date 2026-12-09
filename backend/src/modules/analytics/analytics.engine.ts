import { wilsonConfidenceInterval } from '../statistical-tests/math/special-functions';

export const ANALYTICS_ENGINE_VERSION = 'analytics-engine-v1.0.0';

/**
 * Xác suất một cặp 2 chữ số (00-99) xuất hiện ÍT NHẤT 1 LẦN trong một kỳ XSMB (27 giải độc lập):
 * P(X >= 1) = 1 - (1 - 0.01)^27 = 1 - 0.99^27 ≈ 0.2376572857 (23.77%, KHÔNG phải 27%).
 */
export const XSMB_ALL_27_AT_LEAST_ONCE_PROB = 1 - Math.pow(0.99, 27);
export const XSMB_SINGLE_PRIZE_PROB = 0.01;

export const LABELS_0_TO_9 = Array.from({ length: 10 }, (_, i) => String(i));
export const LABELS_00_TO_99 = Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0'));

export interface FrequencyBin {
  label: string;
  count: number;
  empiricalRate: number;
  expectedCount: number;
  deviation: number;
  zScore: number;
  wilson95Ci: { lower: number; upper: number };
}

export interface FrequencyDistributionResult {
  algorithmVersion: string;
  totalObservations: number;
  domainSize: number;
  expectedCountPerBin: number;
  expectedRatePerBin: number;
  summary: {
    minCount: number;
    maxCount: number;
    meanCount: number;
    stdCount: number;
    top5MostFrequent: Array<{ label: string; count: number }>;
    top5LeastFrequent: Array<{ label: string; count: number }>;
  };
  bins: FrequencyBin[];
}

export interface InterArrivalGapResult {
  algorithmVersion: string;
  targetNumber: string;
  scope: 'DB_ONLY' | 'ALL_27_PRIZES';
  totalDrawsAnalyzed: number;
  hitDrawCount: number;
  empiricalDrawHitRate: number;
  theoreticalDrawHitRate: number;
  currentGapSinceLastHit: number | null;
  lastHitDate: string | null;
  gapStats: {
    gapSamplesCount: number;
    minGap: number | null;
    maxGap: number | null;
    meanGap: number | null;
    medianGap: number | null;
    theoreticalMeanGap: number;
  };
  gamblersFallacyWarning: string;
}

export interface RollingWindowPoint {
  windowEndDate: string;
  windowSize: number;
  meanValue: number;
  evenRate: number;
  highHalfRate: number; // >= 50
}

export function computeFrequencyDistribution(
  values: string[],
  domainLabels: string[],
): FrequencyDistributionResult {
  const counts = new Map<string, number>();
  for (const label of domainLabels) {
    counts.set(label, 0);
  }

  let total = 0;
  for (const v of values) {
    if (counts.has(v)) {
      counts.set(v, (counts.get(v) ?? 0) + 1);
      total++;
    }
  }

  const k = domainLabels.length;
  const expectedRate = k > 0 ? 1 / k : 0;
  const expectedCount = total * expectedRate;
  const stdExpected = Math.sqrt(total * expectedRate * (1 - expectedRate));

  const bins: FrequencyBin[] = domainLabels.map((label) => {
    const count = counts.get(label) ?? 0;
    const empiricalRate = total > 0 ? count / total : 0;
    const deviation = count - expectedCount;
    const zScore = stdExpected > 0 ? deviation / stdExpected : 0;
    return {
      label,
      count,
      empiricalRate,
      expectedCount,
      deviation,
      zScore,
      wilson95Ci: wilsonConfidenceInterval(count, total),
    };
  });

  const countArray = bins.map((b) => b.count);
  const meanCount = k > 0 ? total / k : 0;
  const variance =
    k > 0
      ? countArray.reduce((acc, c) => acc + (c - meanCount) * (c - meanCount), 0) / k
      : 0;
  const stdCount = Math.sqrt(variance);

  const sortedDesc = [...bins].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const sortedAsc = [...bins].sort((a, b) => a.count - b.count || a.label.localeCompare(b.label));

  return {
    algorithmVersion: ANALYTICS_ENGINE_VERSION,
    totalObservations: total,
    domainSize: k,
    expectedCountPerBin: expectedCount,
    expectedRatePerBin: expectedRate,
    summary: {
      minCount: sortedAsc[0]?.count ?? 0,
      maxCount: sortedDesc[0]?.count ?? 0,
      meanCount,
      stdCount,
      top5MostFrequent: sortedDesc.slice(0, 5).map((b) => ({ label: b.label, count: b.count })),
      top5LeastFrequent: sortedAsc.slice(0, 5).map((b) => ({ label: b.label, count: b.count })),
    },
    bins,
  };
}

/**
 * Phân tích khoảng cách giữa các lần xuất hiện (inter-arrival gaps) theo đơn vị số kỳ mở thưởng.
 * Giữa 2 lần xuất hiện ở chỉ số i và j, số kỳ không xuất hiện ở giữa là (j - i - 1).
 * Theo phân phối Hình học Geometric(p), số kỳ thất bại trung bình trước lần xuất hiện tiếp theo là (1 - p) / p.
 */
export function computeInterArrivalGaps(params: {
  targetNumber: string;
  scope: 'DB_ONLY' | 'ALL_27_PRIZES';
  orderedDrawDates: string[];
  hitDates: Set<string>;
}): InterArrivalGapResult {
  const { targetNumber, scope, orderedDrawDates, hitDates } = params;
  const totalDraws = orderedDrawDates.length;
  const theoreticalProb =
    scope === 'DB_ONLY' ? XSMB_SINGLE_PRIZE_PROB : XSMB_ALL_27_AT_LEAST_ONCE_PROB;

  const hitIndices: number[] = [];
  for (let i = 0; i < totalDraws; i++) {
    if (hitDates.has(orderedDrawDates[i])) {
      hitIndices.push(i);
    }
  }

  const gaps: number[] = [];
  for (let i = 1; i < hitIndices.length; i++) {
    gaps.push(hitIndices[i] - hitIndices[i - 1] - 1);
  }

  const sortedGaps = [...gaps].sort((a, b) => a - b);
  const gapSamplesCount = sortedGaps.length;
  const minGap = gapSamplesCount > 0 ? sortedGaps[0] : null;
  const maxGap = gapSamplesCount > 0 ? sortedGaps[gapSamplesCount - 1] : null;
  const meanGap =
    gapSamplesCount > 0 ? gaps.reduce((acc, g) => acc + g, 0) / gapSamplesCount : null;
  const medianGap =
    gapSamplesCount > 0
      ? gapSamplesCount % 2 === 1
        ? sortedGaps[Math.floor(gapSamplesCount / 2)]
        : (sortedGaps[gapSamplesCount / 2 - 1] + sortedGaps[gapSamplesCount / 2]) / 2
      : null;

  const lastHitIndex = hitIndices.length > 0 ? hitIndices[hitIndices.length - 1] : null;
  const currentGapSinceLastHit = lastHitIndex !== null ? totalDraws - 1 - lastHitIndex : null;
  const lastHitDate = lastHitIndex !== null ? orderedDrawDates[lastHitIndex] : null;

  return {
    algorithmVersion: ANALYTICS_ENGINE_VERSION,
    targetNumber,
    scope,
    totalDrawsAnalyzed: totalDraws,
    hitDrawCount: hitIndices.length,
    empiricalDrawHitRate: totalDraws > 0 ? hitIndices.length / totalDraws : 0,
    theoreticalDrawHitRate: theoreticalProb,
    currentGapSinceLastHit,
    lastHitDate,
    gapStats: {
      gapSamplesCount,
      minGap,
      maxGap,
      meanGap,
      medianGap,
      theoreticalMeanGap: (1 - theoreticalProb) / theoreticalProb,
    },
    gamblersFallacyWarning:
      'Lưu ý tính không nhớ (Memoryless property) của phân phối Hình học: một bộ số có chuỗi ngày chưa xuất hiện kéo dài KHÔNG làm tăng xác suất xuất hiện ở kỳ quay tiếp theo nếu các kỳ quay độc lập.',
  };
}

export function computeRollingWindowSummary(
  orderedEntries: Array<{ drawDate: string; value: number }>,
  windowSize = 30,
  step = 7,
): RollingWindowPoint[] {
  const safeWindow = Math.max(5, windowSize);
  const safeStep = Math.max(1, step);
  if (orderedEntries.length < safeWindow) return [];

  const points: RollingWindowPoint[] = [];
  for (let end = safeWindow - 1; end < orderedEntries.length; end += safeStep) {
    const start = end - safeWindow + 1;
    let sum = 0;
    let evens = 0;
    let highs = 0;
    for (let i = start; i <= end; i++) {
      const val = orderedEntries[i].value;
      sum += val;
      if (val % 2 === 0) evens++;
      if (val >= 50) highs++;
    }
    points.push({
      windowEndDate: orderedEntries[end].drawDate,
      windowSize: safeWindow,
      meanValue: sum / safeWindow,
      evenRate: evens / safeWindow,
      highHalfRate: highs / safeWindow,
    });
  }
  return points;
}
