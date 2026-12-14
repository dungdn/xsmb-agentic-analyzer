import {
  buildAggregatedSuggestions,
  buildRangeAggregatedSuggestions,
  computeDualWindowZScoreWeights,
  getNextDrawStation,
  rankCandidatesFromSignals,
  rankDe3CangCandidates,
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

  it('generates 5 De 3-Cang rule signals and aggregates confluent cang digits', () => {
    const draw = makeSyntheticDraw('2026-12-02'); // Wednesday -> next day Thursday (Thứ 5 -> càng 5)
    const signals = evaluateDe3CangRules(draw, ['33', '38']);
    expect(signals).toHaveLength(5);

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

  it('penalizes deep Lo Gan, breaks ties via momentum, and diversifies De 3-Cang with MMR', () => {
    // 1. Phạt mềm Lô Gan sâu & tie-breaker bằng tần suất gần đây
    const loRanked = rankCandidatesFromSignals(
      [
        {
          ruleId: 'lo_test',
          ruleName: 'Test',
          category: 'LO',
          triggered: true,
          frameDays: 2,
          candidates: ['05', '50', '88'],
          evidence: '',
        },
      ],
      3,
      {
        currentGapByNumber: new Map([
          ['05', 16], // Lô gan sâu (>= 15) -> phạt 0.75x
          ['50', 3],  // Nhịp cân bằng
          ['88', 2],  // Nhịp cân bằng + momentum cao hơn
        ]),
        recentFreqByNumber: new Map([
          ['05', 1],
          ['50', 3],
          ['88', 8],
        ]),
        applyLoGanPenalty: true,
        diversifyReversePairs: true,
      },
    );
    expect(loRanked[0].number).toBe('88');
    expect(loRanked[2].number).toBe('05');
    expect(loRanked[2].isLoGanWarning).toBe(true);

    // 2. Đề 3 càng kết hợp điểm Đề 2 số nền & MMR diversity (không tụm cùng 1 càng / cùng 1 đuôi)
    const rankedDe = [
      { number: '89', confluenceCount: 3, weightedScore: 1.5, matchedRules: ['a', 'b', 'c'], currentGapDraws: null },
      { number: '12', confluenceCount: 2, weightedScore: 0.9, matchedRules: ['a', 'b'], currentGapDraws: null },
      { number: '01', confluenceCount: 1, weightedScore: 0.3, matchedRules: ['a'], currentGapDraws: null },
    ];
    const de3Signals = [
      {
        ruleId: 'cang_1',
        ruleName: 'Cang 1',
        category: 'DE_3_CANG' as const,
        triggered: true,
        frameDays: 1,
        cangDigits: ['4', '7'],
        candidates: ['489', '412', '401', '789', '712', '701'],
        evidence: '',
      },
    ];
    const ranked3Cang = rankDe3CangCandidates(de3Signals, rankedDe, 4);
    // Số #1 phải gắn với Đề mạnh nhất ('89'), không bị số nhỏ '401' vượt mặt
    expect(ranked3Cang[0].number.slice(-2)).toBe('89');
    // Top 2 phải khác cả càng hàng trăm lẫn đuôi Đề 2 số nhờ MMR
    expect(ranked3Cang[0].number[0]).not.toBe(ranked3Cang[1].number[0]);
    expect(ranked3Cang[0].number.slice(-2)).not.toBe(ranked3Cang[1].number.slice(-2));
  });

  it('computes Dual-Window Z-Score weights, prunes weak rules (Z < -1), and identifies next XSMB station', () => {
    // 2026-12-02 là Thứ 4 -> kỳ kế tiếp Thứ 5 là Đài Hà Nội
    expect(getNextDrawStation('2026-12-02').code).toBe('HANOI');
    // 2026-12-05 là Thứ 7 -> kỳ kế tiếp Chủ Nhật là Đài Thái Bình
    expect(getNextDrawStation('2026-12-05').code).toBe('THAIBINH');

    const { weights, excludedRuleIds } = computeDualWindowZScoreWeights({
      longMetrics: [
        {
          ruleId: 'strong_rule',
          ruleName: 'Strong',
          category: 'LO',
          frameDays: 2,
          triggers: 120,
          hits: 90,
          avgCandidatesPerTrigger: 2,
          empiricalHitRate: 0.75,
          theoreticalBaselineRate: 0.65,
          diffVsBaseline: 0.1,
          zStatistic: 2.2,
          pValue: 0.027,
          pValueAdjBH: 0.04,
          pValueAdjBonferroni: 0.5,
          fdrSignificant: true,
          statisticallyBetterThanRandom: true,
        },
        {
          ruleId: 'weak_rule',
          ruleName: 'Weak',
          category: 'DE',
          frameDays: 3,
          triggers: 120,
          hits: 40,
          avgCandidatesPerTrigger: 19,
          empiricalHitRate: 0.33,
          theoreticalBaselineRate: 0.47,
          diffVsBaseline: -0.14,
          zStatistic: -1.8,
          pValue: 0.071,
          pValueAdjBH: 0.2,
          pValueAdjBonferroni: 1,
          fdrSignificant: false,
          statisticallyBetterThanRandom: false,
        },
      ],
      excludeWeakRules: true,
    });

    expect(weights.get('strong_rule')).toBeGreaterThan(1.4);
    expect(weights.get('weak_rule')).toBe(0);
    expect(excludedRuleIds.has('weak_rule')).toBe(true);
  });

  it('aggregates multi-day date range with Time-Decay, activeDaysCount and windowHits', () => {
    const history: DrawSnapshotForRules[] = [
      makeSyntheticDraw('2026-12-01', { DB: ['12345'] }),
      makeSyntheticDraw('2026-12-02', { DB: ['38391'] }),
      makeSyntheticDraw('2026-12-03', { DB: ['45188'] }),
      makeSyntheticDraw('2026-12-04', { DB: ['33819'] }),
    ];

    // 1 ngày (startDate === endDate) -> SINGLE_DAY
    const single = buildRangeAggregatedSuggestions(history, {
      startDate: '2026-12-04',
      endDate: '2026-12-04',
    });
    expect(single.aggregationMode).toBe('SINGLE_DAY');
    expect(single.windowDrawsCount).toBe(1);
    expect(single.startDate).toBe('2026-12-04');
    expect(single.endDate).toBe('2026-12-04');

    // Đa ngày (4 ngày) -> MULTI_DAY_DECAY
    const multi = buildRangeAggregatedSuggestions(history, {
      startDate: '2026-12-01',
      endDate: '2026-12-04',
    });
    expect(multi.aggregationMode).toBe('MULTI_DAY_DECAY');
    expect(multi.windowDrawsCount).toBe(4);
    expect(multi.startDate).toBe('2026-12-01');
    expect(multi.endDate).toBe('2026-12-04');
    expect(multi.loSuggestions.length).toBeGreaterThan(0);
    expect(multi.loSuggestions[0].activeDaysCount).toBeGreaterThanOrEqual(1);
    expect(multi.loSuggestions[0].activeDaysCount).toBeLessThanOrEqual(4);
    expect(multi.loSuggestions[0].windowHits).toBeGreaterThanOrEqual(0);
  });

  it('applies De Recency Cooldown and Confluence Bonus so just-hit De (gap=0) cannot beat 2-rule confluent De', () => {
    const ranked = rankCandidatesFromSignals(
      [
        {
          ruleId: 'de_markov_dynamic',
          ruleName: 'Markov De',
          category: 'DE',
          triggered: true,
          frameDays: 3,
          candidates: ['54', '39', '72', '69', '07', '43'],
          evidence: '',
        },
        {
          ruleId: 'de_cham_thu4',
          ruleName: 'Cham T4',
          category: 'DE',
          triggered: true,
          frameDays: 3,
          candidates: Array.from({ length: 19 }, (_, i) => (i < 10 ? `1${i}` : `${i - 9}1`)),
          evidence: '',
        },
        {
          ruleId: 'de_cham_cn_sum',
          ruleName: 'Cham CN',
          category: 'DE',
          triggered: true,
          frameDays: 3,
          candidates: Array.from({ length: 19 }, (_, i) => (i < 10 ? `8${i}` : `${i - 9}8`)),
          evidence: '',
        },
      ],
      6,
      {
        currentDeGapByNumber: new Map([
          ['54', 0], // Vừa về Đề hôm nay -> phải bị phạt 0.35x & không cộng self-momentum
          ['18', 25],
          ['81', 30],
          ['39', 15],
        ]),
        recentFreqByNumber: new Map([
          ['54', 2],
          ['18', 0],
          ['81', 0],
        ]),
        applyDeRecencyCooldown: true,
      },
    );

    // 18 và 81 (đồng thuận 2 cầu) phải đứng đầu, còn 54 (vừa nổ gap=0) tụt xuống cuối bảng
    expect(['18', '81']).toContain(ranked[0].number);
    expect(['18', '81']).toContain(ranked[1].number);
    expect(ranked[0].number).not.toBe('54');
    expect(ranked[1].number).not.toBe('54');
  });
});
