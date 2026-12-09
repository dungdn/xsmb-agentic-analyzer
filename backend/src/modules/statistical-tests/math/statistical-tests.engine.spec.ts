import * as fs from 'fs';
import * as path from 'path';
import {
  applyBenjaminiHochbergFdr,
  runAutocorrelationAndLjungBox,
  runChiSquareUniformityTest,
  runMultiNumberBinomialScan,
  runWaldWolfowitzRunsTest,
} from './statistical-tests.engine';

interface GoldenFixture {
  chiSquareUniform: Record<
    string,
    {
      observed: number[];
      expected: { statistic: number; df: number; expectedPerCell: number; pValue: number };
    }
  >;
  runsTest: Record<
    string,
    {
      sequence: Array<0 | 1>;
      expected: {
        runs: number;
        expectedRuns: number;
        variance: number;
        zStatistic: number;
        pValue: number;
      };
    }
  >;
  autocorrelationLjungBox: Record<
    string,
    {
      series: number[];
      maxLag: number;
      expected: {
        acf: Array<{ lag: number; acf: number }>;
        ljungBoxQ: number;
        pValue: number;
      };
    }
  >;
  benjaminiHochbergFdr: {
    pValues: number[];
    expectedAdjusted: number[];
  };
}

const GOLDEN_PATH = path.resolve(__dirname, '../../../../test/fixtures/golden-stats.json');
const golden: GoldenFixture = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));

describe('StatisticalTestsEngine vs Golden Reference Vectors (tolerance <= 1e-9)', () => {
  it('matches Golden Chi-Square Uniformity statistic & p-value across df=9 and df=99', () => {
    for (const [, tc] of Object.entries(golden.chiSquareUniform)) {
      const actual = runChiSquareUniformityTest(tc.observed);
      expect(actual.degreesOfFreedom).toBe(tc.expected.df);
      expect(actual.expectedPerCell).toBeCloseTo(tc.expected.expectedPerCell, 10);
      expect(actual.statistic).toBeCloseTo(tc.expected.statistic, 10);
      expect(Math.abs(actual.pValue - tc.expected.pValue)).toBeLessThanOrEqual(1e-9);
    }
  });

  it('flags Cochran assumption violation when expectedPerCell < 5', () => {
    const smallCounts = Array.from({ length: 100 }, (_, i) => (i < 20 ? 1 : 0)); // N=20, E_i=0.2 < 5
    const actual = runChiSquareUniformityTest(smallCounts);
    expect(actual.assumptionsMet).toBe(false);
    expect(actual.rejectNull).toBe(false);
    expect(actual.warnings.length).toBeGreaterThan(0);
  });

  it('matches Golden Wald-Wolfowitz Runs Test statistic & p-value', () => {
    for (const [, tc] of Object.entries(golden.runsTest)) {
      const actual = runWaldWolfowitzRunsTest(tc.sequence);
      expect(actual.observedRuns).toBe(tc.expected.runs);
      expect(actual.expectedRuns).toBeCloseTo(tc.expected.expectedRuns, 10);
      expect(actual.variance).toBeCloseTo(tc.expected.variance, 10);
      expect(Math.abs(actual.zStatistic - tc.expected.zStatistic)).toBeLessThanOrEqual(1e-10);
      expect(Math.abs(actual.pValue - tc.expected.pValue)).toBeLessThanOrEqual(1e-9);
    }
  });

  it('handles constant sequence gracefully in Runs Test', () => {
    const actual = runWaldWolfowitzRunsTest([1, 1, 1, 1, 1, 1]);
    expect(actual.assumptionsMet).toBe(false);
    expect(actual.rejectNull).toBe(false);
  });

  it('matches Golden ACF & Ljung-Box Q statistic and p-value', () => {
    for (const [, tc] of Object.entries(golden.autocorrelationLjungBox)) {
      const actual = runAutocorrelationAndLjungBox(tc.series, tc.maxLag);
      expect(actual.lags).toHaveLength(tc.maxLag);
      for (let i = 0; i < tc.maxLag; i++) {
        expect(Math.abs(actual.lags[i].acf - tc.expected.acf[i].acf)).toBeLessThanOrEqual(1e-10);
      }
      expect(Math.abs(actual.ljungBoxQ - tc.expected.ljungBoxQ)).toBeLessThanOrEqual(1e-10);
      expect(Math.abs(actual.pValue - tc.expected.pValue)).toBeLessThanOrEqual(1e-9);
    }
  });

  it('matches Golden Benjamini-Hochberg FDR adjusted p-values', () => {
    const actual = applyBenjaminiHochbergFdr(golden.benjaminiHochbergFdr.pValues);
    expect(actual).toHaveLength(golden.benjaminiHochbergFdr.expectedAdjusted.length);
    for (let i = 0; i < actual.length; i++) {
      expect(
        Math.abs(actual[i] - golden.benjaminiHochbergFdr.expectedAdjusted[i]),
      ).toBeLessThanOrEqual(1e-12);
    }
  });

  it('controls false discoveries in 100-number scan via FDR & Bonferroni', () => {
    // Giả lập 100 số với N = 1000 kỳ, 1 số bị lệch cực mạnh (count = 35 vs expected 10)
    const entries = Array.from({ length: 100 }, (_, i) => ({
      label: String(i).padStart(2, '0'),
      count: i === 42 ? 35 : 10,
    }));
    const scan = runMultiNumberBinomialScan(entries, 1000, 0.01, 0.05);
    expect(scan.fdrSignificantCount).toBe(1);
    expect(scan.bonferroniSignificantCount).toBe(1);
    expect(scan.topDeviations[0].label).toBe('42');
  });
});
