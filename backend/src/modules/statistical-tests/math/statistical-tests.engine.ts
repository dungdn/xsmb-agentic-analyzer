import { chiSquareSurvival, twoSidedNormalPValue } from './special-functions';

export const STAT_ENGINE_VERSION = 'stats-engine-v1.0.0';

export interface ChiSquareUniformityResult {
  testName: 'chi_square_goodness_of_fit_uniform';
  algorithmVersion: string;
  nullHypothesis: string;
  alpha: number;
  totalObservations: number;
  categoriesCount: number;
  expectedPerCell: number;
  degreesOfFreedom: number;
  statistic: number;
  pValue: number;
  assumptionsMet: boolean;
  rejectNull: boolean;
  warnings: string[];
  interpretation: string;
}

export interface RunsTestResult {
  testName: 'wald_wolfowitz_runs_test';
  algorithmVersion: string;
  nullHypothesis: string;
  alpha: number;
  n: number;
  n1: number;
  n0: number;
  observedRuns: number;
  expectedRuns: number;
  variance: number;
  zStatistic: number;
  pValue: number;
  assumptionsMet: boolean;
  rejectNull: boolean;
  warnings: string[];
  interpretation: string;
}

export interface AcfLagItem {
  lag: number;
  acf: number;
  exceedsBartlettBand: boolean;
}

export interface AutocorrelationLjungBoxResult {
  testName: 'acf_and_ljung_box';
  algorithmVersion: string;
  nullHypothesis: string;
  alpha: number;
  n: number;
  maxLag: number;
  bartlett95Band: number;
  lags: AcfLagItem[];
  ljungBoxQ: number;
  degreesOfFreedom: number;
  pValue: number;
  assumptionsMet: boolean;
  rejectNull: boolean;
  warnings: string[];
  interpretation: string;
}

export interface MultiNumberScanItem {
  label: string;
  observedCount: number;
  expectedCount: number;
  zStatistic: number;
  rawPValue: number;
  fdrAdjustedPValue: number;
  bonferroniAdjustedPValue: number;
  significantRaw: boolean;
  significantFdr: boolean;
  significantBonferroni: boolean;
}

export interface MultiNumberScanResult {
  testName: 'multi_number_binomial_scan_with_fdr';
  algorithmVersion: string;
  nullHypothesis: string;
  alpha: number;
  totalTrials: number;
  expectedProbability: number;
  hypothesesTested: number;
  rawSignificantCount: number;
  fdrSignificantCount: number;
  bonferroniSignificantCount: number;
  topDeviations: MultiNumberScanItem[];
  warnings: string[];
  interpretation: string;
}

/**
 * Kiểm định Chi-Square Goodness-of-Fit cho phân phối đều rời rạc (0-9 hoặc 00-99).
 * Kiểm tra điều kiện tiên quyết E_i >= 5.
 */
export function runChiSquareUniformityTest(
  observedCounts: number[],
  alpha = 0.05,
): ChiSquareUniformityResult {
  const k = observedCounts.length;
  const total = observedCounts.reduce((acc, v) => acc + v, 0);
  const warnings: string[] = [];

  if (k < 2 || total <= 0) {
    return {
      testName: 'chi_square_goodness_of_fit_uniform',
      algorithmVersion: STAT_ENGINE_VERSION,
      nullHypothesis: `Phân phối xác suất là đều trên ${k} nhóm (p_i = 1/${k}).`,
      alpha,
      totalObservations: total,
      categoriesCount: k,
      expectedPerCell: k > 0 ? total / k : 0,
      degreesOfFreedom: Math.max(0, k - 1),
      statistic: 0,
      pValue: 1,
      assumptionsMet: false,
      rejectNull: false,
      warnings: ['Dữ liệu không đủ (cần tối thiểu 2 nhóm và tổng số quan sát > 0).'],
      interpretation: 'Không thể kết luận kiểm định vì tập dữ liệu đầu vào rỗng hoặc không hợp lệ.',
    };
  }

  const expected = total / k;
  const df = k - 1;
  let assumptionsMet = true;

  if (expected < 5) {
    assumptionsMet = false;
    warnings.push(
      `Vi phạm điều kiện Cochran cho kiểm định Chi-square: tần suất kỳ vọng mỗi ô E_i = ${expected.toFixed(2)} < 5 (cần tối thiểu N >= ${k * 5} quan sát). Kết quả p-value tiệm cận có thể thiếu tin cậy.`,
    );
  }

  let statistic = 0;
  for (const obs of observedCounts) {
    const diff = obs - expected;
    statistic += (diff * diff) / expected;
  }

  const pValue = chiSquareSurvival(statistic, df);
  const rejectNull = assumptionsMet && pValue < alpha;

  const interpretation = !assumptionsMet
    ? `Chưa đủ cỡ mẫu tin cậy (E_i = ${expected.toFixed(2)} < 5) để kết luận kiểm định Chi-square ở mức ý nghĩa alpha = ${alpha}.`
    : rejectNull
      ? `Có bằng chứng thống kê bác bỏ giả thuyết phân phối đều (chi2 = ${statistic.toFixed(4)}, df = ${df}, p = ${pValue.toExponential(4)} < ${alpha}). Cần kiểm tra thêm chất lượng dữ liệu hoặc yếu tố lịch sử trước khi suy diễn nhân quả.`
      : `Chưa đủ bằng chứng thống kê để bác bỏ giả thuyết phân phối đều (chi2 = ${statistic.toFixed(4)}, df = ${df}, p = ${pValue.toFixed(4)} >= ${alpha}). Dữ liệu quan sát nhất quán với giả thuyết ngẫu nhiên đồng đều.`;

  return {
    testName: 'chi_square_goodness_of_fit_uniform',
    algorithmVersion: STAT_ENGINE_VERSION,
    nullHypothesis: `Các nhóm có xác suất xuất hiện bằng nhau (p_i = 1/${k}).`,
    alpha,
    totalObservations: total,
    categoriesCount: k,
    expectedPerCell: expected,
    degreesOfFreedom: df,
    statistic,
    pValue,
    assumptionsMet,
    rejectNull,
    warnings,
    interpretation,
  };
}

/**
 * Kiểm định Wald-Wolfowitz Runs Test trên chuỗi nhị phân (0/1) để đánh giá tính độc lập theo thứ tự thời gian.
 */
export function runWaldWolfowitzRunsTest(
  binarySequence: Array<0 | 1>,
  alpha = 0.05,
): RunsTestResult {
  const n = binarySequence.length;
  let n1 = 0;
  let n0 = 0;
  for (const v of binarySequence) {
    if (v === 1) n1++;
    else n0++;
  }

  const warnings: string[] = [];

  if (n < 2 || n1 === 0 || n0 === 0) {
    warnings.push('Chuỗi hằng số hoặc quá ngắn (n0 = 0 hoặc n1 = 0), không thể tính phương sai Runs test.');
    return {
      testName: 'wald_wolfowitz_runs_test',
      algorithmVersion: STAT_ENGINE_VERSION,
      nullHypothesis: 'Chuỗi kết quả xuất hiện độc lập theo thứ tự thời gian.',
      alpha,
      n,
      n1,
      n0,
      observedRuns: n > 0 ? 1 : 0,
      expectedRuns: 1,
      variance: 0,
      zStatistic: 0,
      pValue: 1,
      assumptionsMet: false,
      rejectNull: false,
      warnings,
      interpretation: 'Không thể thực hiện Wald–Wolfowitz Runs Test vì chuỗi không có đủ cả hai trạng thái 0 và 1.',
    };
  }

  let observedRuns = 1;
  for (let i = 1; i < n; i++) {
    if (binarySequence[i] !== binarySequence[i - 1]) {
      observedRuns++;
    }
  }

  let assumptionsMet = true;
  if (n < 20) {
    assumptionsMet = false;
    warnings.push(`Cỡ mẫu nhỏ (n = ${n} < 20): xấp xỉ chuẩn cho Runs test có thể kém chính xác.`);
  }

  const twoN1N0 = 2 * n1 * n0;
  const expectedRuns = twoN1N0 / n + 1;
  const variance = (twoN1N0 * (twoN1N0 - n)) / (n * n * (n - 1));
  const std = Math.sqrt(variance);
  const zStatistic = std > 0 ? (observedRuns - expectedRuns) / std : 0;
  const pValue = twoSidedNormalPValue(zStatistic);
  const rejectNull = assumptionsMet && pValue < alpha;

  const interpretation = !assumptionsMet
    ? `Cỡ mẫu n = ${n} quá nhỏ cho xấp xỉ chuẩn của Runs test.`
    : rejectNull
      ? `Phát hiện dấu hiệu lệch khỏi tính ngẫu nhiên theo thứ tự thời gian (runs = ${observedRuns}, kỳ vọng = ${expectedRuns.toFixed(2)}, Z = ${zStatistic.toFixed(4)}, p = ${pValue.toFixed(4)} < ${alpha}).`
      : `Chưa đủ bằng chứng bác bỏ tính độc lập theo thứ tự thời gian (runs = ${observedRuns}, kỳ vọng = ${expectedRuns.toFixed(2)}, Z = ${zStatistic.toFixed(4)}, p = ${pValue.toFixed(4)} >= ${alpha}).`;

  return {
    testName: 'wald_wolfowitz_runs_test',
    algorithmVersion: STAT_ENGINE_VERSION,
    nullHypothesis: 'Thứ tự xuất hiện của các trạng thái là độc lập ngẫu nhiên.',
    alpha,
    n,
    n1,
    n0,
    observedRuns,
    expectedRuns,
    variance,
    zStatistic,
    pValue,
    assumptionsMet,
    rejectNull,
    warnings,
    interpretation,
  };
}

/**
 * Sample Autocorrelation Function (ACF) + Ljung-Box Q Test.
 */
export function runAutocorrelationAndLjungBox(
  series: number[],
  maxLag = 10,
  alpha = 0.05,
): AutocorrelationLjungBoxResult {
  const n = series.length;
  const warnings: string[] = [];
  const safeMaxLag = Math.min(Math.max(1, maxLag), Math.max(1, n - 2));

  if (n < 10) {
    warnings.push(`Cỡ mẫu quá nhỏ (n = ${n} < 10) để chẩn đoán tự tương quan.`);
    return {
      testName: 'acf_and_ljung_box',
      algorithmVersion: STAT_ENGINE_VERSION,
      nullHypothesis: `Không có tự tương quan ở mọi độ trễ từ 1 đến ${safeMaxLag}.`,
      alpha,
      n,
      maxLag: safeMaxLag,
      bartlett95Band: n > 0 ? 1.96 / Math.sqrt(n) : 0,
      lags: [],
      ljungBoxQ: 0,
      degreesOfFreedom: safeMaxLag,
      pValue: 1,
      assumptionsMet: false,
      rejectNull: false,
      warnings,
      interpretation: 'Không đủ dữ liệu để chạy kiểm định ACF và Ljung–Box.',
    };
  }

  const mean = series.reduce((a, b) => a + b, 0) / n;
  let denom = 0;
  for (const x of series) {
    const d = x - mean;
    denom += d * d;
  }

  if (denom === 0) {
    warnings.push('Chuỗi có phương sai bằng 0 (mọi giá trị giống hệt nhau).');
    return {
      testName: 'acf_and_ljung_box',
      algorithmVersion: STAT_ENGINE_VERSION,
      nullHypothesis: `Không có tự tương quan ở mọi độ trễ từ 1 đến ${safeMaxLag}.`,
      alpha,
      n,
      maxLag: safeMaxLag,
      bartlett95Band: 1.96 / Math.sqrt(n),
      lags: [],
      ljungBoxQ: 0,
      degreesOfFreedom: safeMaxLag,
      pValue: 1,
      assumptionsMet: false,
      rejectNull: false,
      warnings,
      interpretation: 'Chuỗi hằng số không xác định được hệ số tự tương quan.',
    };
  }

  const bartlett95Band = 1.959963984540054 / Math.sqrt(n);
  const lags: AcfLagItem[] = [];
  let qSum = 0;

  for (let k = 1; k <= safeMaxLag; k++) {
    let num = 0;
    for (let t = k; t < n; t++) {
      num += (series[t] - mean) * (series[t - k] - mean);
    }
    const rk = num / denom;
    lags.push({
      lag: k,
      acf: rk,
      exceedsBartlettBand: Math.abs(rk) > bartlett95Band,
    });
    qSum += (rk * rk) / (n - k);
  }

  const ljungBoxQ = n * (n + 2) * qSum;
  const pValue = chiSquareSurvival(ljungBoxQ, safeMaxLag);
  const assumptionsMet = n >= Math.max(30, safeMaxLag * 3);
  if (!assumptionsMet) {
    warnings.push(
      `Cỡ mẫu n = ${n} tương đối nhỏ so với số độ trễ maxLag = ${safeMaxLag}; kết quả Ljung–Box chỉ mang tính tham khảo.`,
    );
  }
  const rejectNull = assumptionsMet && pValue < alpha;

  const interpretation = rejectNull
    ? `Kiểm định Ljung–Box bác bỏ giả thuyết không có tự tương quan ở các độ trễ 1..${safeMaxLag} (Q = ${ljungBoxQ.toFixed(4)}, p = ${pValue.toFixed(4)} < ${alpha}).`
    : `Chưa đủ bằng chứng phát hiện tự tương quan ở các độ trễ 1..${safeMaxLag} (Q = ${ljungBoxQ.toFixed(4)}, p = ${pValue.toFixed(4)} >= ${alpha}). Dữ liệu nhất quán với chuỗi nhiễu trắng độc lập.`;

  return {
    testName: 'acf_and_ljung_box',
    algorithmVersion: STAT_ENGINE_VERSION,
    nullHypothesis: `Các hệ số tự tương quan bằng 0 ở mọi độ trễ k = 1..${safeMaxLag}.`,
    alpha,
    n,
    maxLag: safeMaxLag,
    bartlett95Band,
    lags,
    ljungBoxQ,
    degreesOfFreedom: safeMaxLag,
    pValue,
    assumptionsMet,
    rejectNull,
    warnings,
    interpretation,
  };
}

/**
 * Hiệu chỉnh đa kiểm định Benjamini-Hochberg (False Discovery Rate - FDR).
 */
export function applyBenjaminiHochbergFdr(pValues: number[]): number[] {
  const m = pValues.length;
  if (m === 0) return [];
  const indexed = pValues.map((p, idx) => ({ p, idx })).sort((a, b) => a.p - b.p);
  const adjusted = new Array<number>(m).fill(1);
  let runningMin = 1;

  for (let rank = m; rank >= 1; rank--) {
    const { p, idx } = indexed[rank - 1];
    const val = Math.min(runningMin, (p * m) / rank);
    runningMin = val;
    adjusted[idx] = Math.max(0, Math.min(1, val));
  }
  return adjusted;
}

/**
 * Hiệu chỉnh đa kiểm định Bonferroni (Family-Wise Error Rate - FWER).
 */
export function applyBonferroniCorrection(pValues: number[]): number[] {
  const m = pValues.length;
  return pValues.map((p) => Math.max(0, Math.min(1, p * m)));
}

/**
 * Quét kiểm định đồng thời nhiều bộ số (vd: 100 cặp 00-99) kèm hiệu chỉnh FDR & Bonferroni (ADR-009).
 */
export function runMultiNumberBinomialScan(
  entries: Array<{ label: string; count: number }>,
  totalTrials: number,
  expectedProbability: number,
  alpha = 0.05,
): MultiNumberScanResult {
  const m = entries.length;
  const expectedCount = totalTrials * expectedProbability;
  const std = Math.sqrt(totalTrials * expectedProbability * (1 - expectedProbability));
  const warnings: string[] = [];

  if (expectedCount < 5) {
    warnings.push(
      `Kỳ vọng mỗi bộ số (${expectedCount.toFixed(2)}) < 5; xấp xỉ chuẩn cho kiểm định nhị thức có thể thiếu chính xác.`,
    );
  }

  const rawPValues: number[] = [];
  const zStats: number[] = [];

  for (const e of entries) {
    const z = std > 0 ? (e.count - expectedCount) / std : 0;
    zStats.push(z);
    rawPValues.push(twoSidedNormalPValue(z));
  }

  const fdrP = applyBenjaminiHochbergFdr(rawPValues);
  const bonfP = applyBonferroniCorrection(rawPValues);

  const items: MultiNumberScanItem[] = entries.map((e, i) => ({
    label: e.label,
    observedCount: e.count,
    expectedCount,
    zStatistic: zStats[i],
    rawPValue: rawPValues[i],
    fdrAdjustedPValue: fdrP[i],
    bonferroniAdjustedPValue: bonfP[i],
    significantRaw: rawPValues[i] < alpha,
    significantFdr: fdrP[i] < alpha,
    significantBonferroni: bonfP[i] < alpha,
  }));

  const rawSignificantCount = items.filter((i) => i.significantRaw).length;
  const fdrSignificantCount = items.filter((i) => i.significantFdr).length;
  const bonferroniSignificantCount = items.filter((i) => i.significantBonferroni).length;

  const topDeviations = [...items]
    .sort((a, b) => a.rawPValue - b.rawPValue)
    .slice(0, 10);

  const interpretation =
    fdrSignificantCount === 0
      ? `Khi quét đồng thời ${m} bộ số ở mức alpha = ${alpha}, có ${rawSignificantCount} bộ số có raw p < ${alpha} (đúng kỳ vọng nhiễu ngẫu nhiên ~${(m * alpha).toFixed(1)} bộ số), nhưng sau hiệu chỉnh Benjamini–Hochberg FDR có 0 bộ số đạt ý nghĩa thống kê. Không có bằng chứng sai lệch tần suất.`
      : `Sau hiệu chỉnh Benjamini–Hochberg FDR trên ${m} giả thuyết, có ${fdrSignificantCount} bộ số đạt ngưỡng p_adj < ${alpha} (Bonferroni: ${bonferroniSignificantCount}). Cần kiểm tra lại giả định độc lập và tính toàn vẹn dữ liệu nguồn.`;

  return {
    testName: 'multi_number_binomial_scan_with_fdr',
    algorithmVersion: STAT_ENGINE_VERSION,
    nullHypothesis: `Mỗi bộ số tuân theo phân phối Binomial(N=${totalTrials}, p=${expectedProbability.toFixed(6)}).`,
    alpha,
    totalTrials,
    expectedProbability,
    hypothesesTested: m,
    rawSignificantCount,
    fdrSignificantCount,
    bonferroniSignificantCount,
    topDeviations,
    warnings,
    interpretation,
  };
}
