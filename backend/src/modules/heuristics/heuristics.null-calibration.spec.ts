import { runWalkForwardBacktest } from './backtest.engine';
import { generateIidDraws, makeSeededRandom } from './testing/synthetic-draws';

// Hiệu chuẩn null: trên dữ liệu i.i.d. thuần, Z-test của mọi rule phải xấp xỉ N(0,1).
// Trước v1.4.0 (khung chồng lấn) sdZ của các rule Đề lên tới 1.9 và dương tính giả 10–30%.
describe('Heuristics null calibration (i.i.d. data)', () => {
  jest.setTimeout(120_000);

  it('keeps pooled Z ~ N(0,1) and false-positive rate near alpha', () => {
    const rnd = makeSeededRandom(20261214);
    const runs = 12;
    const perRule = new Map<string, number[]>();
    for (let r = 0; r < runs; r++) {
      const metrics = runWalkForwardBacktest({ orderedDraws: generateIidDraws(3000, rnd) });
      for (const m of metrics) {
        if (m.triggers < 30) continue;
        perRule.set(m.ruleId, [...(perRule.get(m.ruleId) ?? []), m.zStatistic]);
      }
    }
    const all = Array.from(perRule.values()).flat();
    const mean = all.reduce((a, b) => a + b, 0) / all.length;
    const sd = Math.sqrt(all.reduce((a, b) => a + (b - mean) ** 2, 0) / (all.length - 1));
    const fpr = all.filter((z) => Math.abs(z) > 1.96).length / all.length;

    expect(Math.abs(mean)).toBeLessThan(0.25);
    expect(sd).toBeGreaterThan(0.8);
    expect(sd).toBeLessThan(1.25);
    expect(fpr).toBeLessThan(0.1);
  });

  it('FDR-adjusted p-values are monotone vs raw p and Bonferroni >= BH', () => {
    const rnd = makeSeededRandom(7);
    const metrics = runWalkForwardBacktest({ orderedDraws: generateIidDraws(1500, rnd) });
    for (const m of metrics) {
      expect(m.pValueAdjBH).toBeGreaterThanOrEqual(m.pValue - 1e-12);
      expect(m.pValueAdjBonferroni).toBeGreaterThanOrEqual(m.pValueAdjBH - 1e-12);
    }
    expect(metrics.filter((m) => m.fdrSignificant).length).toBeLessThanOrEqual(1);
  });
});
