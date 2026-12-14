import { buildPascalTriangle, getRuleDamper, pascalFromDbG1 } from './pascal.rule';
import { evaluateDeRules } from './de-rules';
import { evaluateDe3CangRules } from './de-3cang-rules';
import { evaluateLoRules } from './lo-rules';
import { DrawSnapshotForRules } from './heuristic.types';

function draw(db: string, g1: string): DrawSnapshotForRules {
  const mk = (prizeCode: string, v: string, sequenceNo = 1) => ({
    prizeCode, sequenceNo, resultValue: v, last2Digits: v.slice(-2), last3Digits: v.length >= 3 ? v.slice(-3) : null,
  });
  return { drawDate: '2026-12-03', results: [mk('DB', db), mk('G1', g1)] };
}

describe('Pascal rule', () => {
  it('reproduces the reference example 28649 + 58553 → 73', () => {
    const r = pascalFromDbG1('28649', '58553', 'DB_G1')!;
    expect(r.rows).toEqual(['2864958553', '040343308', '44377638', '8704391', '574720', '21192', '3201', '521', '73']);
    expect(r.pair).toBe('73');
    expect(r.threeDigits).toBe('521');
  });

  it('keeps leading zeros and supports reversed order', () => {
    expect(pascalFromDbG1('00000', '00000', 'DB_G1')!.pair).toBe('00');
    const a = pascalFromDbG1('12345', '67890', 'DB_G1')!;
    const b = pascalFromDbG1('12345', '67890', 'G1_DB')!;
    expect(buildPascalTriangle('1234567890')[0]).toBe('1234567890');
    expect(a.rows[0]).toBe('1234567890');
    expect(b.rows[0]).toBe('6789012345');
  });

  it('rejects invalid input', () => {
    expect(pascalFromDbG1(null, '12345', 'DB_G1')).toBeNull();
    expect(pascalFromDbG1('1234', '12345', 'DB_G1')).toBeNull();
    expect(pascalFromDbG1('12a45', '12345', 'DB_G1')).toBeNull();
  });

  it('emits Lo, De and De 3 Cang signals with reverse pair and cang digits', () => {
    const d = draw('28649', '58553');
    const lo = evaluateLoRules([d]).find((s) => s.ruleId === 'lo_pascal_db_g1');
    expect(lo?.candidates.sort()).toEqual(['37', '73']);
    expect(evaluateLoRules([d]).find((s) => s.ruleId === 'lo_pascal_g1_db')).toBeDefined();
    const de = evaluateDeRules([d]).find((s) => s.ruleId === 'de_pascal_db_g1');
    expect(de?.candidates).toEqual(['37', '73']);
    const c3 = evaluateDe3CangRules(d, ['37', '73']).find((s) => s.ruleId === 'de_3cang_pascal');
    expect(c3?.cangDigits).toEqual(['1', '2', '5']);
    expect(c3?.candidates).toContain('137');
    expect(c3?.candidates).toContain('573');
  });

  it('uses a single candidate when pair is a double and dampens Pascal weight', () => {
    // 00000+00000 → 00
    const lo = evaluateLoRules([draw('00000', '00000')]).find((s) => s.ruleId === 'lo_pascal_db_g1');
    expect(lo?.candidates).toEqual(['00']);
    expect(getRuleDamper('lo_pascal_db_g1')).toBeLessThan(1);
    expect(getRuleDamper('lo_tam_giac')).toBe(1);
  });
});
