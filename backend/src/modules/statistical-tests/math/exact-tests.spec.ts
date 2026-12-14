import { exactBinomialTwoSidedPValue, expectedPayout, minimumDetectableRateDiff, roiNullBand } from './exact-tests';
import { DT123_PRIZE_TABLE, DT123_THEORETICAL_RETURN_MULTIPLE, evaluateDt123TicketPayout } from '../../computerized-lottery/dt123-analytics.engine';
import { evaluateTt4TicketPayout, TT4_PRIZE_TABLE, TT4_THEORETICAL_RETURN_MULTIPLE } from '../../computerized-lottery/tt4-analytics.engine';

describe('exact tests & payout tables', () => {
  it('exact binomial p-value matches known values', () => {
    expect(exactBinomialTwoSidedPValue(5, 10, 0.5)).toBeCloseTo(1, 6);
    // P(X=0 | n=10,p=.5)=1/1024 per tail → two-sided 2/1024
    expect(exactBinomialTwoSidedPValue(0, 10, 0.5)).toBeCloseTo(2 / 1024, 8);
    expect(exactBinomialTwoSidedPValue(0, 100, 0.01)).toBeGreaterThan(0.5);
  });

  it('DT123 prize probabilities sum to <=1 and EV = 0.476356', () => {
    const win = DT123_PRIZE_TABLE.reduce((a, t) => a + t.probability, 0);
    expect(win).toBeLessThan(1);
    expect(DT123_THEORETICAL_RETURN_MULTIPLE).toBeCloseTo(0.476356, 6);
  });

  it('DT123 EV equals brute-force enumeration over all 1,000,000 outcomes', () => {
    const pred = { part1: '5', part2: '42', part3: '819' };
    let sum = 0;
    for (let a = 0; a < 10; a++) {
      for (let b = 0; b < 100; b++) {
        const p2 = String(b).padStart(2, '0');
        for (let c = 0; c < 1000; c++) {
          sum += evaluateDt123TicketPayout(pred, { part1: String(a), part2: p2, part3: String(c).padStart(3, '0') }).payoutMultiple;
        }
      }
    }
    expect(sum / 1_000_000).toBeCloseTo(expectedPayout(DT123_PRIZE_TABLE), 9);
  });

  it('TT4 EV equals brute-force enumeration over all 10,000 outcomes and per-tier probabilities match', () => {
    const counts: Record<string, number> = {};
    let sum = 0;
    for (let n = 0; n < 10000; n++) {
      const r = evaluateTt4TicketPayout('1234', String(n).padStart(4, '0'));
      sum += r.payoutMultiple;
      counts[r.prizeTier] = (counts[r.prizeTier] ?? 0) + 1;
    }
    expect(sum / 10000).toBeCloseTo(TT4_THEORETICAL_RETURN_MULTIPLE, 9);
    expect(TT4_THEORETICAL_RETURN_MULTIPLE).toBeCloseTo(0.5, 9);
    for (const t of TT4_PRIZE_TABLE) {
      expect(counts[t.tier] / 10000).toBeCloseTo(t.probability, 9);
    }
  });

  it('roiNullBand centers on EV and MDE shrinks with n', () => {
    const band = roiNullBand(DT123_PRIZE_TABLE, 500);
    expect(band.expected).toBeCloseTo(0.476356, 6);
    expect(band.upper).toBeGreaterThan(band.expected);
    expect(minimumDetectableRateDiff(0.02, 7000)).toBeLessThan(minimumDetectableRateDiff(0.02, 700));
  });
});
