/**
 * Các hàm toán học đặc biệt cho kiểm định thống kê xác định (pure TypeScript, float64).
 * Được kiểm chứng sai số <= 1e-10 đối chiếu với test/fixtures/golden-stats.json.
 */

const LANCZOS_COEFFS = [
  0.99999999999980993,
  676.5203681218851,
  -1259.1392167224028,
  771.32342877765313,
  -176.61502916214059,
  12.507343278686905,
  -0.13857109526572012,
  9.9843695780195716e-6,
  1.5056327351493116e-7,
];

export function lnGamma(z: number): number {
  if (z <= 0) {
    throw new Error(`lnGamma requires z > 0, got ${z}`);
  }
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - lnGamma(1 - z);
  }
  const shifted = z - 1;
  let x = LANCZOS_COEFFS[0];
  for (let i = 1; i < LANCZOS_COEFFS.length; i++) {
    x += LANCZOS_COEFFS[i] / (shifted + i);
  }
  const t = shifted + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

/**
 * Lower regularized incomplete gamma P(a, x) bằng khai triển chuỗi.
 */
function gammaSeriesP(a: number, x: number): number {
  const maxIter = 500;
  const eps = 1e-14;
  let ap = a;
  let sum = 1 / a;
  let del = sum;

  for (let n = 1; n <= maxIter; n++) {
    ap += 1;
    del *= x / ap;
    sum += del;
    if (Math.abs(del) < Math.abs(sum) * eps) {
      break;
    }
  }
  return sum * Math.exp(-x + a * Math.log(x) - lnGamma(a));
}

/**
 * Upper regularized incomplete gamma Q(a, x) bằng liên phân số Lentz.
 */
function gammaContinuedFractionQ(a: number, x: number): number {
  const maxIter = 500;
  const eps = 1e-14;
  const fpmin = 1e-300;

  let b = x + 1 - a;
  let c = 1 / fpmin;
  let d = 1 / b;
  let h = d;

  for (let i = 1; i <= maxIter; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = b + an / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) {
      break;
    }
  }

  return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h;
}

export function regularizedGammaQ(a: number, x: number): number {
  if (a <= 0) throw new Error(`regularizedGammaQ requires a > 0, got ${a}`);
  if (x <= 0) return 1;
  if (x < a + 1) {
    return Math.max(0, Math.min(1, 1 - gammaSeriesP(a, x)));
  }
  return Math.max(0, Math.min(1, gammaContinuedFractionQ(a, x)));
}

/**
 * Survival function P(X >= x) cho phân phối Chi-square với bậc tự do df.
 */
export function chiSquareSurvival(x: number, df: number): number {
  if (df <= 0) throw new Error(`Chi-square df must be > 0, got ${df}`);
  if (x <= 0) return 1;
  return regularizedGammaQ(df / 2, x / 2);
}

/**
 * Two-sided p-value cho phân phối chuẩn tắc N(0, 1): P(|Z| >= |z|) = erfc(|z|/sqrt(2)) = Q(0.5, z^2/2).
 */
export function twoSidedNormalPValue(z: number): number {
  if (!Number.isFinite(z)) return 0;
  const absZ = Math.abs(z);
  if (absZ === 0) return 1;
  return regularizedGammaQ(0.5, (absZ * absZ) / 2);
}

/**
 * Khoảng tin cậy Wilson Score cho tỷ lệ thực nghiệm (ổn định ngay cả khi p nhỏ như 0.01).
 */
export function wilsonConfidenceInterval(
  successes: number,
  total: number,
  z = 1.959963984540054,
): { lower: number; upper: number } {
  if (total <= 0) return { lower: 0, upper: 0 };
  const p = successes / total;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  return {
    lower: Math.max(0, center - margin),
    upper: Math.min(1, center + margin),
  };
}
