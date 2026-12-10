import {
  DT123_THEORETICAL_RETURN_MULTIPLE,
  evaluateDt123TicketPayout,
  generateDt123Suggestions,
  runDt123WalkForwardBacktest,
} from './dt123-analytics.engine';
import { parseXsktDt123Html } from './parsers/xskt-dt123.parser';

const SAMPLE_HTML = `
<h2>1. <a href="/xsdt123">Xổ số Điện toán 123</a> <a href="/xsdt123/ngay-9-12"> ngày 09/12</a></h2>
<table>
  <tr><td class="w35">Bộ số thứ 1</td><td>7</td></tr>
  <tr><td>Bộ số thứ 2</td><td>08</td></tr>
  <tr><td>Bộ số thứ 3</td><td>013</td></tr>
</table>
<h2>2. <a href="/xsdt123">XSDT123</a> <a href="/xsdt123/ngay-8-12"> ngày 08/12</a></h2>
<table>
  <tr><td class="w35">Bộ số thứ 1</td><td>0</td></tr>
  <tr><td>Bộ số thứ 2</td><td>78</td></tr>
  <tr><td>Bộ số thứ 3</td><td>009</td></tr>
</table>
`;

describe('DienToan123 Parser & Factorized Analytics Engine (DT-002..DT-003)', () => {
  it('parses HTML preserving leading zeros for Part 1, Part 2, and Part 3', () => {
    const parsed = parseXsktDt123Html(SAMPLE_HTML, 2026);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      drawDate: '2026-12-09',
      part1: '7',
      part2: '08',
      part3: '013',
      fullCode: '7-08-013',
    });
    expect(parsed[1]).toMatchObject({
      drawDate: '2026-12-08',
      part1: '0',
      part2: '78',
      part3: '009',
      fullCode: '0-78-009',
    });
  });

  it('evaluates all 7 official Dien Toan 123 prize tiers accurately', () => {
    const actual = { part1: '7', part2: '08', part3: '013' };
    expect(evaluateDt123TicketPayout({ part1: '7', part2: '08', part3: '013' }, actual).payoutMultiple).toBe(40000);
    expect(evaluateDt123TicketPayout({ part1: '1', part2: '08', part3: '013' }, actual).payoutMultiple).toBe(6000);
    expect(evaluateDt123TicketPayout({ part1: '7', part2: '99', part3: '013' }, actual).payoutMultiple).toBe(500);
    expect(evaluateDt123TicketPayout({ part1: '1', part2: '99', part3: '013' }, actual).payoutMultiple).toBe(100);
    expect(evaluateDt123TicketPayout({ part1: '7', part2: '08', part3: '999' }, actual).payoutMultiple).toBe(100);
    expect(evaluateDt123TicketPayout({ part1: '1', part2: '08', part3: '999' }, actual).payoutMultiple).toBe(5);
    expect(evaluateDt123TicketPayout({ part1: '7', part2: '99', part3: '999' }, actual).payoutMultiple).toBe(1);
    expect(evaluateDt123TicketPayout({ part1: '1', part2: '99', part3: '999' }, actual).payoutMultiple).toBe(0);
  });

  it('generates factorized suggestions and runs walk-forward backtest cleanly', () => {
    const synthetic = Array.from({ length: 60 }, (_, i) => {
      const p1 = String(i % 10);
      const p2 = String((i * 7) % 100).padStart(2, '0');
      const p3 = String((i * 37) % 1000).padStart(3, '0');
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = String(Math.floor(i / 28) + 1).padStart(2, '0');
      return { drawDate: `2026-${month}-${day}`, part1: p1, part2: p2, part3: p3, fullCode: `${p1}-${p2}-${p3}` };
    });

    const sug = generateDt123Suggestions(synthetic);
    expect(sug.part1Top).toHaveLength(3);
    expect(sug.part2Top).toHaveLength(5);
    expect(sug.part3Top).toHaveLength(5);
    expect(sug.recommendedTickets).toHaveLength(3);

    const bt = runDt123WalkForwardBacktest(synthetic);
    expect(bt.evaluatedDraws).toBeGreaterThan(0);
    expect(bt.theoreticalReturnMultiple).toBeCloseTo(DT123_THEORETICAL_RETURN_MULTIPLE, 6);
  });
});
