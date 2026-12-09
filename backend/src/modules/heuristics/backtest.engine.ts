import { twoSidedNormalPValue } from '../statistical-tests/math/special-functions';
import { DE_3_CANG_RULES_META, evaluateDe3CangRules } from './rules/de-3cang-rules';
import { DE_RULES_META, evaluateDeRules } from './rules/de-rules';
import {
  DrawSnapshotForRules,
  HeuristicCategory,
  HeuristicRuleMeta,
  RankedCandidate,
  RuleSignal,
} from './rules/heuristic.types';
import { evaluateLoRules, LO_RULES_META } from './rules/lo-rules';
import {
  evaluateMarkovDynamicRules,
  MARKOV_DYNAMIC_RULES_META,
} from './rules/markov-dynamic.rule';

export const HEURISTICS_ENGINE_VERSION = 'heuristics-weighted-markov-v1.1.0';

export const ALL_HEURISTIC_RULES: HeuristicRuleMeta[] = [
  ...LO_RULES_META,
  ...DE_RULES_META,
  ...DE_3_CANG_RULES_META,
  ...MARKOV_DYNAMIC_RULES_META,
];

export interface AggregatedSuggestions {
  asOfDate: string;
  algorithmVersion: string;
  loSuggestions: RankedCandidate[];
  deSuggestions: RankedCandidate[];
  de3CangSuggestions: RankedCandidate[];
  cangDigitConfluence: Array<{ digit: string; count: number; matchedRules: string[] }>;
  activeSignals: RuleSignal[];
  disclaimer: string;
}

export interface RuleBacktestMetric {
  ruleId: string;
  ruleName: string;
  category: HeuristicCategory;
  frameDays: number;
  triggers: number;
  hits: number;
  avgCandidatesPerTrigger: number;
  empiricalHitRate: number;
  theoreticalBaselineRate: number;
  diffVsBaseline: number;
  zStatistic: number;
  pValue: number;
  statisticallyBetterThanRandom: boolean;
}

export function rankCandidatesFromSignals(
  signals: RuleSignal[],
  maxItems: number,
  options?: {
    currentGapByNumber?: Map<string, number>;
    ruleLiftWeights?: Map<string, number>;
  },
): RankedCandidate[] {
  const map = new Map<string, { rules: Set<string>; score: number }>();
  for (const sig of signals) {
    if (!sig.triggered || sig.candidates.length === 0) continue;
    // Mật độ thông tin: cầu nào cho ít số hơn (vd 2 số) có mật độ tín hiệu cao hơn dàn rộng (vd 19 số)
    const densityWeight = 1 / Math.sqrt(sig.candidates.length);
    // Trọng số Rolling Out-of-Sample Lift (mặc định 1.0 nếu chưa có lịch sử rolling)
    const liftWeight = options?.ruleLiftWeights?.get(sig.ruleId) ?? 1.0;
    const contribution = densityWeight * liftWeight;

    for (const num of sig.candidates) {
      if (!map.has(num)) map.set(num, { rules: new Set(), score: 0 });
      const entry = map.get(num)!;
      if (!entry.rules.has(sig.ruleId)) {
        entry.rules.add(sig.ruleId);
        entry.score += contribution;
      }
    }
  }

  return Array.from(map.entries())
    .map(([num, entry]) => {
      const gap = options?.currentGapByNumber?.get(num) ?? null;
      return {
        number: num,
        confluenceCount: entry.rules.size,
        weightedScore: Number(entry.score.toFixed(4)),
        matchedRules: Array.from(entry.rules),
        currentGapDraws: gap,
        isLoGanWarning: gap !== null ? gap >= 12 : undefined,
      };
    })
    .sort(
      (a, b) =>
        b.weightedScore - a.weightedScore ||
        b.confluenceCount - a.confluenceCount ||
        a.number.localeCompare(b.number),
    )
    .slice(0, maxItems);
}

/**
 * Tính trọng số Rolling Out-of-Sample Lift từ kết quả backtest quá khứ (không nhìn tương lai):
 * w_r = clamp(0.4, 1.8, 1 + 3 * diffVsBaseline)
 */
export function computeRuleLiftWeights(metrics: RuleBacktestMetric[]): Map<string, number> {
  const weights = new Map<string, number>();
  for (const m of metrics) {
    if (m.triggers < 15) {
      weights.set(m.ruleId, 1.0);
      continue;
    }
    const raw = 1 + 3 * m.diffVsBaseline;
    const clamped = Math.max(0.4, Math.min(1.8, raw));
    weights.set(m.ruleId, Number(clamped.toFixed(4)));
  }
  return weights;
}

/**
 * Tổng hợp gợi ý tham khảo cho ngày asOfDate (dựa trên lịch sử orderedHistory tăng dần, phần tử cuối là asOfDate).
 */
export function buildAggregatedSuggestions(
  orderedHistory: DrawSnapshotForRules[],
  options?: {
    currentLoGapMap?: Map<string, number>;
    ruleLiftWeights?: Map<string, number>;
  },
): AggregatedSuggestions {
  if (orderedHistory.length === 0) {
    throw new Error('Không có dữ liệu kỳ quay để tổng hợp tín hiệu tham khảo.');
  }
  const latest = orderedHistory[orderedHistory.length - 1];
  const recentWindow = orderedHistory.slice(-8);

  const markovSignals = evaluateMarkovDynamicRules(orderedHistory);
  const loSignals = [
    ...evaluateLoRules(recentWindow),
    ...markovSignals.filter((s) => s.category === 'LO'),
  ];
  const deSignals = [
    ...evaluateDeRules(recentWindow),
    ...markovSignals.filter((s) => s.category === 'DE'),
  ];

  const rankedLo = rankCandidatesFromSignals(loSignals, 12, {
    currentGapByNumber: options?.currentLoGapMap,
    ruleLiftWeights: options?.ruleLiftWeights,
  });
  const rankedDe = rankCandidatesFromSignals(deSignals, 12, {
    ruleLiftWeights: options?.ruleLiftWeights,
  });

  // Top 6 ứng viên Đề 2 số có Weighted Score cao nhất làm nền để ghép 4 phương pháp Đề 3 càng
  const topDeFor3Cang = rankedDe.slice(0, 6).map((d) => d.number);
  const de3CangSignals = evaluateDe3CangRules(latest, topDeFor3Cang);

  // Chấm điểm đồng thuận chữ số càng (0-9) từ 4 phương pháp ghép càng
  const cangMap = new Map<string, Set<string>>();
  for (const sig of de3CangSignals) {
    for (const d of sig.cangDigits ?? []) {
      if (!cangMap.has(d)) cangMap.set(d, new Set());
      cangMap.get(d)!.add(sig.ruleId);
    }
  }
  const cangDigitConfluence = Array.from(cangMap.entries())
    .map(([digit, rules]) => ({
      digit,
      count: rules.size,
      matchedRules: Array.from(rules),
    }))
    .sort((a, b) => b.count - a.count || a.digit.localeCompare(b.digit));

  const rankedDe3Cang = rankCandidatesFromSignals(de3CangSignals, 18, {
    ruleLiftWeights: options?.ruleLiftWeights,
  });

  return {
    asOfDate: latest.drawDate,
    algorithmVersion: HEURISTICS_ENGINE_VERSION,
    loSuggestions: rankedLo,
    deSuggestions: rankedDe,
    de3CangSuggestions: rankedDe3Cang,
    cangDigitConfluence,
    activeSignals: [...loSignals, ...deSignals, ...de3CangSignals],
    disclaimer:
      'CHỈ PHỤC VỤ THAM KHẢO & NGHIÊN CỨU LOCAL (ADR-012): Xếp hạng theo Weighted Score (mật độ cầu 1/√|C| × Rolling Lift + Bạc Nhớ Động Markov). Kết quả xổ số thực tế là ngẫu nhiên; không sử dụng cho mục đích cá cược.',
  };
}

/**
 * Tính xác suất trúng lý thuyết trong khung F kỳ quay cho k ứng viên ngẫu nhiên:
 * - DE: p_1 = min(1, k / 100)
 * - DE_3_CANG: p_1 = min(1, k / 1000)
 * - LO (27 giải): p_1 = 1 - (1 - min(1, k / 100))^27
 * Khung F kỳ độc lập: p_F = 1 - (1 - p_1)^F
 */
export function theoreticalFrameHitProbability(
  category: HeuristicCategory,
  candidatesCount: number,
  frameDays: number,
): number {
  if (candidatesCount <= 0 || frameDays <= 0) return 0;
  let p1 = 0;
  if (category === 'DE') {
    p1 = Math.min(1, candidatesCount / 100);
  } else if (category === 'DE_3_CANG') {
    p1 = Math.min(1, candidatesCount / 1000);
  } else {
    const qSingleSlot = Math.max(0, 1 - Math.min(1, candidatesCount / 100));
    p1 = 1 - Math.pow(qSingleSlot, 27);
  }
  return 1 - Math.pow(1 - p1, frameDays);
}

/**
 * Walk-Forward Historical Backtester (tuyệt đối không look-ahead bias):
 * Với mỗi kỳ t, chỉ dùng dữ liệu [t-6 .. t] để sinh tín hiệu, sau đó kiểm tra trúng trên [t+1 .. t+F].
 */
export function runWalkForwardBacktest(params: {
  orderedDraws: DrawSnapshotForRules[];
  frameDaysOverride?: number;
  ruleIds?: string[];
  alpha?: number;
}): RuleBacktestMetric[] {
  const { orderedDraws, frameDaysOverride, alpha = 0.05 } = params;
  const targetRuleSet = params.ruleIds && params.ruleIds.length > 0 ? new Set(params.ruleIds) : null;

  interface Accumulator {
    meta: HeuristicRuleMeta;
    frameDays: number;
    triggers: number;
    hits: number;
    totalCandidates: number;
    expectedHitsSum: number;
    varianceSum: number;
  }

  const accMap = new Map<string, Accumulator>();
  for (const meta of ALL_HEURISTIC_RULES) {
    if (targetRuleSet && !targetRuleSet.has(meta.id)) continue;
    accMap.set(meta.id, {
      meta,
      frameDays: frameDaysOverride ?? meta.defaultFrameDays,
      triggers: 0,
      hits: 0,
      totalCandidates: 0,
      expectedHitsSum: 0,
      varianceSum: 0,
    });
  }

  // Pre-extract nhanh tập kết quả mỗi kỳ để vòng lặp 7.634 kỳ chạy < 250ms
  const loSets: Set<string>[] = [];
  const deValues: (string | null)[] = [];
  const de3Values: (string | null)[] = [];

  for (const draw of orderedDraws) {
    loSets.push(new Set(draw.results.map((r) => r.last2Digits)));
    const db = draw.results.find((r) => r.prizeCode === 'DB');
    deValues.push(db ? db.last2Digits : null);
    de3Values.push(db ? db.last3Digits : null);
  }

  const n = orderedDraws.length;

  // Bảng đếm chuyển trạng thái tăng dần O(1) cho Bạc Nhớ Động (tuyệt đối không look-ahead bias)
  const stateCount = new Map<string, number>();
  const loTrans = new Map<string, Map<string, number>>();
  const deTrans = new Map<string, Map<string, number>>();
  const loPrior = 1 - Math.pow(0.99, 27);

  for (let t = 1; t < n - 1; t++) {
    // Cập nhật chuyển tiếp (t-1 -> t) vào bộ đếm quá khứ TRƯỚC khi sinh tín hiệu cho kỳ t
    const prevDe = deValues[t - 1];
    if (prevDe) {
      stateCount.set(prevDe, (stateCount.get(prevDe) ?? 0) + 1);
      if (!loTrans.has(prevDe)) loTrans.set(prevDe, new Map());
      if (!deTrans.has(prevDe)) deTrans.set(prevDe, new Map());

      const loRow = loTrans.get(prevDe)!;
      for (const num of loSets[t]) {
        loRow.set(num, (loRow.get(num) ?? 0) + 1);
      }
      const curDe = deValues[t];
      if (curDe) {
        const deRow = deTrans.get(prevDe)!;
        deRow.set(curDe, (deRow.get(curDe) ?? 0) + 1);
      }
    }

    const windowStart = Math.max(0, t - 6);
    const recentWindow = orderedDraws.slice(windowStart, t + 1);

    const markovSignals: RuleSignal[] = [];
    const curState = deValues[t];
    const occ = curState ? (stateCount.get(curState) ?? 0) : 0;
    if (curState && occ >= 5) {
      const loRow = loTrans.get(curState)!;
      const topLo = Array.from({ length: 100 }, (_, i) => {
        const lbl = String(i).padStart(2, '0');
        const h = loRow.get(lbl) ?? 0;
        return { lbl, p: (h + 2 * loPrior) / (occ + 2) };
      })
        .sort((a, b) => b.p - a.p || a.lbl.localeCompare(b.lbl))
        .slice(0, 4)
        .map((x) => x.lbl);

      markovSignals.push({
        ruleId: 'lo_markov_dynamic',
        ruleName: MARKOV_DYNAMIC_RULES_META[0].name,
        category: 'LO',
        triggered: true,
        frameDays: 1,
        candidates: topLo,
        evidence: '',
      });

      const deRow = deTrans.get(curState)!;
      const topDe = Array.from({ length: 100 }, (_, i) => {
        const lbl = String(i).padStart(2, '0');
        const h = deRow.get(lbl) ?? 0;
        return { lbl, p: (h + 0.05) / (occ + 5) };
      })
        .sort((a, b) => b.p - a.p || a.lbl.localeCompare(b.lbl))
        .slice(0, 6)
        .map((x) => x.lbl);

      markovSignals.push({
        ruleId: 'de_markov_dynamic',
        ruleName: MARKOV_DYNAMIC_RULES_META[1].name,
        category: 'DE',
        triggered: true,
        frameDays: 3,
        candidates: topDe,
        evidence: '',
      });
    }

    const loSignals = [...evaluateLoRules(recentWindow), ...markovSignals.filter((s) => s.category === 'LO')];
    const deSignals = [...evaluateDeRules(recentWindow), ...markovSignals.filter((s) => s.category === 'DE')];
    const topDe2 = rankCandidatesFromSignals(deSignals, 6).map((d) => d.number);
    const de3Signals = evaluateDe3CangRules(orderedDraws[t], topDe2);

    const allSignals = [...loSignals, ...deSignals, ...de3Signals];

    for (const sig of allSignals) {
      const acc = accMap.get(sig.ruleId);
      if (!acc || !sig.triggered || sig.candidates.length === 0) continue;

      const frame = acc.frameDays;
      if (t + frame >= n) continue; // Không đủ kỳ tương lai để đánh giá trọn khung

      let isHit = false;
      for (let step = 1; step <= frame; step++) {
        const futureIdx = t + step;
        if (sig.category === 'LO') {
          const futureLo = loSets[futureIdx];
          if (sig.candidates.some((c) => futureLo.has(c))) {
            isHit = true;
            break;
          }
        } else if (sig.category === 'DE') {
          const futureDe = deValues[futureIdx];
          if (futureDe && sig.candidates.includes(futureDe)) {
            isHit = true;
            break;
          }
        } else {
          const futureDe3 = de3Values[futureIdx];
          if (futureDe3 && sig.candidates.includes(futureDe3)) {
            isHit = true;
            break;
          }
        }
      }

      const pExpected = theoreticalFrameHitProbability(sig.category, sig.candidates.length, frame);
      acc.triggers++;
      if (isHit) acc.hits++;
      acc.totalCandidates += sig.candidates.length;
      acc.expectedHitsSum += pExpected;
      acc.varianceSum += pExpected * (1 - pExpected);
    }
  }

  const metrics: RuleBacktestMetric[] = [];
  for (const acc of accMap.values()) {
    const empiricalHitRate = acc.triggers > 0 ? acc.hits / acc.triggers : 0;
    const theoreticalBaselineRate = acc.triggers > 0 ? acc.expectedHitsSum / acc.triggers : 0;
    const std = Math.sqrt(acc.varianceSum);
    const zStatistic = std > 0 ? (acc.hits - acc.expectedHitsSum) / std : 0;
    const pValue = acc.triggers >= 10 ? twoSidedNormalPValue(zStatistic) : 1;

    metrics.push({
      ruleId: acc.meta.id,
      ruleName: acc.meta.name,
      category: acc.meta.category,
      frameDays: acc.frameDays,
      triggers: acc.triggers,
      hits: acc.hits,
      avgCandidatesPerTrigger: acc.triggers > 0 ? acc.totalCandidates / acc.triggers : 0,
      empiricalHitRate,
      theoreticalBaselineRate,
      diffVsBaseline: empiricalHitRate - theoreticalBaselineRate,
      zStatistic,
      pValue,
      statisticallyBetterThanRandom: acc.triggers >= 30 && zStatistic > 0 && pValue < alpha,
    });
  }

  return metrics;
}
