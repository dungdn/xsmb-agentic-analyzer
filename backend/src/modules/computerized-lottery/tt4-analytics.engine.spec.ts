import { parseXsktTt4Html } from './parsers/xskt-tt4.parser';
import {
  evaluateTt4TicketPayout,
  generateTt4Suggestions,
  runTt4WalkForwardBacktest,
  TT4_THEORETICAL_RETURN_MULTIPLE,
} from './tt4-analytics.engine';

const SAMPLE_TT4_HTML = `
<h2>1. <a href="/xstt4">Xổ số Thần tài 4</a> <a href="/xstt4/ngay-10-12"> ngày 10/12</a></h2>
<table class="trunggiai dtmb">
<tr><td class="w35">KQXS thần tài 4</td><td class="megaresult">0632</td></tr>
</table>
<h2>2. <a href="/xstt4">XSTT4</a> <a href="/xstt4/ngay-9-12"> ngày 09/12</a></h2>
<table class="trunggiai dtmb">
<tr><td class="w35">KQXS thần tài 4</td><td class="megaresult">0044</td></tr>
</table>
`;

describe('ThanTai4 Parser & Factorized Analytics Engine', () => {
  it('parses HTML preserving leading zeros for 4-digit results', () => {
    const parsed = parseXsktTt4Html(SAMPLE_TT4_HTML, 2026);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ drawDate: '2026-12-10', fullCode: '0632' });
    expect(parsed[1]).toMatchObject({ drawDate: '2026-12-09', fullCode: '0044' });
  });

  it('evaluates all 5 official Than Tai 4 prize tiers accurately', () => {
    expect(evaluateTt4TicketPayout('0632', '0632').payoutMultiple).toBe(1220);
    expect(evaluateTt4TicketPayout('0639', '0632').payoutMultiple).toBe(110);
    expect(evaluateTt4TicketPayout('9632', '0632').payoutMultiple).toBe(110);
    expect(evaluateTt4TicketPayout('0699', '0632').payoutMultiple).toBe(10);
    expect(evaluateTt4TicketPayout('9932', '0632').payoutMultiple).toBe(10);
    expect(evaluateTt4TicketPayout('1111', '0632').payoutMultiple).toBe(0);
  });

  it('generates 4-digit suggestions and runs walk-forward backtest', () => {
    const synthetic = Array.from({ length: 60 }, (_, i) => {
      const code = String((i * 137) % 10000).padStart(4, '0');
      const day = String((i % 28) + 1).padStart(2, '0');
      const month = String(Math.floor(i / 28) + 1).padStart(2, '0');
      return { drawDate: `2026-${month}-${day}`, fullCode: code };
    });

    const sug = generateTt4Suggestions(synthetic);
    expect(sug.first2Top).toHaveLength(5);
    expect(sug.last2Top).toHaveLength(5);
    expect(sug.recommendedNumbers).toHaveLength(5);
    // MMR Diversity: Top 5 bộ Thần Tài 4 phải phủ 5 cặp 2-số-đầu và 5 cặp 2-số-cuối khác nhau
    expect(new Set(sug.recommendedNumbers.map((x) => x.fullCode.slice(0, 2))).size).toBe(5);
    expect(new Set(sug.recommendedNumbers.map((x) => x.fullCode.slice(2, 4))).size).toBe(5);

    const bt = runTt4WalkForwardBacktest(synthetic);
    expect(bt.evaluatedDraws).toBeGreaterThan(0);
    expect(bt.theoreticalReturnMultiple).toBe(TT4_THEORETICAL_RETURN_MULTIPLE);
  });
});
