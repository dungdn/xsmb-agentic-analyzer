import * as fs from 'fs';
import * as path from 'path';
import {
  computeFrequencyDistribution,
  computeInterArrivalGaps,
  LABELS_0_TO_9,
  XSMB_ALL_27_AT_LEAST_ONCE_PROB,
} from './analytics.engine';

const GOLDEN_PATH = path.resolve(__dirname, '../../../test/fixtures/golden-stats.json');
const golden = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));

describe('AnalyticsEngine', () => {
  it('computes exact XSMB 27-prize at-least-once probability (1 - 0.99^27 ≈ 0.237656)', () => {
    expect(
      Math.abs(
        XSMB_ALL_27_AT_LEAST_ONCE_PROB - golden.xsmbAll27PrizesProbability.atLeastOncePerDrawProb,
      ),
    ).toBeLessThanOrEqual(1e-12);
    expect(XSMB_ALL_27_AT_LEAST_ONCE_PROB).toBeCloseTo(0.2376572857, 8);
  });

  it('computes frequency distribution with Wilson 95% CI', () => {
    const sample = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '0'];
    const result = computeFrequencyDistribution(sample, LABELS_0_TO_9);
    expect(result.totalObservations).toBe(12);
    expect(result.summary.maxCount).toBe(3);
    expect(result.summary.top5MostFrequent[0]).toEqual({ label: '0', count: 3 });

    const bin0 = result.bins.find((b) => b.label === '0');
    expect(bin0?.wilson95Ci.lower).toBeGreaterThan(0);
    expect(bin0?.wilson95Ci.upper).toBeLessThan(1);
  });

  it('computes inter-arrival gaps accurately and includes Gambler Fallacy warning', () => {
    const dates = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05', '2026-01-06'];
    const hits = new Set(['2026-01-01', '2026-01-04']); // gap = 2 draws (02, 03); currentGap = 2 draws (05, 06)

    const result = computeInterArrivalGaps({
      targetNumber: '68',
      scope: 'ALL_27_PRIZES',
      orderedDrawDates: dates,
      hitDates: hits,
    });

    expect(result.hitDrawCount).toBe(2);
    expect(result.gapStats.minGap).toBe(2);
    expect(result.gapStats.maxGap).toBe(2);
    expect(result.gapStats.meanGap).toBe(2);
    expect(result.currentGapSinceLastHit).toBe(2);
    expect(result.lastHitDate).toBe('2026-01-04');
    expect(result.gamblersFallacyWarning).toContain('Memoryless');
  });
});
