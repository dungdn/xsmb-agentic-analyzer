import {
  buildAggregatedSuggestions,
  rankCandidatesFromSignals,
  theoreticalFrameHitProbability,
} from './backtest.engine';
import { evaluateDe3CangRules } from './rules/de-3cang-rules';
import { evaluateDeRules } from './rules/de-rules';
import { DrawSnapshotForRules } from './rules/heuristic.types';
import { evaluateLoRules } from './rules/lo-rules';

function makeSyntheticDraw(drawDate: string, overrides?: Partial<Record<string, string[]>>): DrawSnapshotForRules {
  const defaults: Record<string, string[]> = {
    DB: ['38391'], // Thứ 4 (2026-12-02): số giữa = 3, có kẹp 383
    G1: ['74215'], // đầu = 7, cuối = 5
    G2: ['12345', '67890'],
    G3: ['11111', '22222', '33333', '44444', '55555', '66666'],
    G4: ['4215', '7279', '8203', '5395'], // Quả Trám: 4(2)15 / (7)(2)(7)9 / 8(2)03 -> 27/72; Lô Kẹp: 5(39)5 -> 39/93
    G5: ['1023', '2045', '3067', '4089', '5012', '6034'],
    G6: ['123', '456', '789'],
    G7: ['42', '18', '50', '96'], // G7.1 đầu 4 + G7.4 đuôi 6 -> 46/64
  };
  const merged = { ...defaults, ...overrides };
  const results = Object.entries(merged).flatMap(([prizeCode, values]) =>
    (values ?? []).map((resultValue, idx) => ({
      prizeCode,
      sequenceNo: idx + 1,
      resultValue,
      last2Digits: resultValue.slice(-2),
      last3Digits: resultValue.length >= 3 ? resultValue.slice(-3) : null,
    })),
  );
  return { drawDate, results };
}

describe('Heuristics Rules & Backtest Math (HEU-002..HEU-003)', () => {
  it('detects Qua Tram (27-72), Lo Kep G4 (39-93), G7 Dau-Duoi (46-64) and Tam Giac accurately', () => {
    const draw = makeSyntheticDraw('2026-12-02');
    const signals = evaluateLoRules([draw]);

    const quaTram = signals.find((s) => s.ruleId === 'lo_qua_tram');
    expect(quaTram?.candidates).toEqual(['27', '72']);

    const loKep = signals.find((s) => s.ruleId === 'lo_kep_g4_g5');
    expect(loKep?.candidates).toEqual(['39', '93']);

    const g7 = signals.find((s) => s.ruleId === 'lo_g7_dau_duoi');
    expect(g7?.candidates).toEqual(['46', '64']);

    const tamGiac = signals.find((s) => s.ruleId === 'lo_tam_giac');
    expect(tamGiac?.candidates).toEqual(['35', '37', '53', '73']);
  });

  it('detects De Cham Thu 4 and De Kep Bang from DB = 38391', () => {
    const draw = makeSyntheticDraw('2026-12-02'); // Wednesday
    const signals = evaluateDeRules([draw]);

    const chamT4 = signals.find((s) => s.ruleId === 'de_cham_thu4');
    expect(chamT4?.candidates).toHaveLength(19);
    expect(chamT4?.candidates).toContain('30');
    expect(chamT4?.candidates).toContain('03');

    const kepBang = signals.find((s) => s.ruleId === 'de_kep_bang');
    expect(kepBang?.candidates).toEqual(['00', '11', '22', '33', '44', '55', '66', '77', '88', '99']);
  });

  it('generates 4 De 3-Cang rule signals and aggregates confluent cang digits', () => {
    const draw = makeSyntheticDraw('2026-12-02'); // Wednesday -> next day Thursday (Thứ 5 -> càng 5)
    const signals = evaluateDe3CangRules(draw, ['33', '38']);
    expect(signals).toHaveLength(4);

    const thu = signals.find((s) => s.ruleId === 'de_3cang_ghep_thu');
    expect(thu?.cangDigits).toEqual(['5']);
    expect(thu?.candidates).toEqual(['533', '538']);

    const aggregated = buildAggregatedSuggestions([draw]);
    expect(aggregated.loSuggestions.length).toBeGreaterThan(0);
    expect(aggregated.deSuggestions.length).toBeGreaterThan(0);
    expect(aggregated.de3CangSuggestions.length).toBeGreaterThan(0);
    expect(aggregated.disclaimer).toContain('ADR-012');
  });

  it('computes exact theoretical random frame hit probabilities for LO, DE, DE_3_CANG', () => {
    // 1 số Lô khung 1 ngày: 1 - 0.99^27 ≈ 0.237657
    expect(theoreticalFrameHitProbability('LO', 1, 1)).toBeCloseTo(1 - Math.pow(0.99, 27), 10);
    // 10 số Đề khung 3 ngày: 1 - 0.9^3 = 0.271
    expect(theoreticalFrameHitProbability('DE', 10, 3)).toBeCloseTo(0.271, 10);
    // 10 số Đề 3 càng khung 1 ngày: 10/1000 = 0.01
    expect(theoreticalFrameHitProbability('DE_3_CANG', 10, 1)).toBeCloseTo(0.01, 10);
  });

  it('weights compact signals higher than broad signals in Weighted Scoring', () => {
    const ranked = rankCandidatesFromSignals(
      [
        {
          ruleId: 'broad_19_nums',
          ruleName: 'Broad',
          category: 'DE',
          triggered: true,
          frameDays: 3,
          candidates: Array.from({ length: 19 }, (_, i) => String(i).padStart(2, '0')),
          evidence: '',
        },
        {
          ruleId: 'compact_2_nums',
          ruleName: 'Compact',
          category: 'DE',
          triggered: true,
          frameDays: 2,
          candidates: ['88', '99'],
          evidence: '',
        },
      ],
      5,
    );

    expect(ranked[0].number).toBe('88');
    expect(ranked[0].weightedScore).toBeGreaterThan(ranked.find((r) => r.number === '00')!.weightedScore);
  });

  it('triggers GDB Kep Lo & De rules accurately for tail kep (45188, 45144) and head kep (33819)', () => {
    const tailKep88 = makeSyntheticDraw('2026-12-03', { DB: ['45188'] });
    expect(evaluateLoRules([tailKep88]).find((s) => s.ruleId === 'lo_gdb_kep_ghep')?.candidates).toEqual([
      '45',
      '48',
      '54',
      '58',
      '84',
      '85',
    ]);

    const tailKepDraw = makeSyntheticDraw('2026-12-03', { DB: ['45144'] });
    const loTailSignals = evaluateLoRules([tailKepDraw]);
    const deTailSignals = evaluateDeRules([tailKepDraw]);

    expect(loTailSignals.find((s) => s.ruleId === 'lo_gdb_kep_ghep')?.candidates).toEqual([
      '44',
      '45',
      '54',
    ]);
    expect(loTailSignals.find((s) => s.ruleId === 'lo_gdb_kep_roi_bong')?.candidates).toEqual([
      '11',
      '44',
      '99',
    ]);
    expect(deTailSignals.find((s) => s.ruleId === 'de_gdb_kep_cham_ke')?.candidates).toHaveLength(19);
    expect(deTailSignals.find((s) => s.ruleId === 'de_gdb_kep_cham_bong')?.candidates).toHaveLength(36);

    const headKepDraw = makeSyntheticDraw('2026-12-04', { DB: ['33819'] });
    const loHeadSignals = evaluateLoRules([headKepDraw]);
    expect(loHeadSignals.find((s) => s.ruleId === 'lo_gdb_kep_ghep')?.candidates).toEqual([
      '19',
      '39',
      '91',
      '93',
    ]);
    expect(loHeadSignals.find((s) => s.ruleId === 'lo_gdb_kep_roi_bong')).toBeUndefined();
  });
});
