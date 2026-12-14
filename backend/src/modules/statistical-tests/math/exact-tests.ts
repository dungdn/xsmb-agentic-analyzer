import { wilsonConfidenceInterval } from './special-functions';

function logChoose(n: number, k: number, cache: number[]): number {
  return cache[n] - cache[k] - cache[n - k];
}

function logFactorialTable(n: number): number[] {
  const t = new Array<number>(n + 1).fill(0);
  for (let i = 2; i <= n; i++) t[i] = t[i - 1] + Math.log(i);
  return t;
}

/**
 * Kiểm định nhị thức chính xác hai phía (phương pháp "pmf <= pmf quan sát"):
 * thay xấp xỉ chuẩn vốn kém chính xác khi p nhỏ (vd 0.001–0.02) và hit ít.
 */
export function exactBinomialTwoSidedPValue(hits: number, trials: number, p: number): number {
  if (trials <= 0) return 1;
  if (p <= 0) return hits === 0 ? 1 : 0;
  if (p >= 1) return hits === trials ? 1 : 0;
  const fact = logFactorialTable(trials);
  const lp = Math.log(p);
  const lq = Math.log(1 - p);
  const logPmf = (k: number) => logChoose(trials, k, fact) + k * lp + (trials - k) * lq;
  const observed = logPmf(hits);
  const tol = 1e-7;
  let total = 0;
  for (let k = 0; k <= trials; k++) {
    const lk = logPmf(k);
    if (lk <= observed + tol) total += Math.exp(lk);
  }
  return Math.min(1, total);
}

export function binomialConfidenceInterval(hits: number, trials: number) {
  return wilsonConfidenceInterval(hits, trials);
}

/**
 * Hiệu ứng tối thiểu có thể phát hiện (MDE, α=0.05 hai phía, power=80%) cho tỷ lệ baseline p0 với n phép thử.
 */
export function minimumDetectableRateDiff(p0: number, trials: number): number {
  if (trials <= 0) return 1;
  const zAlpha = 1.959963984540054;
  const zBeta = 0.8416212335729143;
  return (zAlpha + zBeta) * Math.sqrt((p0 * (1 - p0)) / trials);
}

export interface PayoutTier {
  tier: string;
  probability: number;
  multiple: number;
}

export function expectedPayout(tiers: PayoutTier[]): number {
  return tiers.reduce((acc, t) => acc + t.probability * t.multiple, 0);
}

export function payoutVariance(tiers: PayoutTier[]): number {
  const ev = expectedPayout(tiers);
  const second = tiers.reduce((acc, t) => acc + t.probability * t.multiple * t.multiple, 0);
  return second - ev * ev;
}

/**
 * Dải 95% của ROI trung bình khi vé hoàn toàn ngẫu nhiên (H0), dùng phương sai chính xác của bảng giải.
 * Xấp xỉ chuẩn kém tin cậy với phân phối đuôi nặng (jackpot) khi n nhỏ — dùng để so sánh tương đối, không phải CI chính xác.
 */
export function roiNullBand(tiers: PayoutTier[], draws: number) {
  const ev = expectedPayout(tiers);
  if (draws <= 0) return { expected: ev, lower: ev, upper: ev, standardError: 0 };
  const se = Math.sqrt(payoutVariance(tiers) / draws);
  return {
    expected: ev,
    lower: Math.max(0, ev - 1.959963984540054 * se),
    upper: ev + 1.959963984540054 * se,
    standardError: se,
  };
}
