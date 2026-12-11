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

export const HEURISTICS_ENGINE_VERSION = 'heuristics-ensemble-mmr-v1.2.0';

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
    recentFreqByNumber?: Map<string, number>;
    applyLoGanPenalty?: boolean;
    diversifyReversePairs?: boolean;
  },
): RankedCandidate[] {
  // Sắp xếp tín hiệu theo đóng góp mạnh trước để giảm trọng số cầu trùng hệt tập số (chống double-counting)
  const activeSignals = signals
    .filter((sig) => sig.triggered && sig.candidates.length > 0)
    .map((sig) => {
      const densityWeight = 1 / Math.sqrt(sig.candidates.length);
      const liftWeight = options?.ruleLiftWeights?.get(sig.ruleId) ?? 1.0;
      const signature = [...sig.candidates].sort().join(',');
      return { sig, baseContribution: densityWeight * liftWeight, signature };
    })
    .sort((a, b) => b.baseContribution - a.baseContribution);

  const seenSignatures = new Set<string>();
  const map = new Map<string, { rules: Set<string>; score: number }>();

  for (const { sig, baseContribution, signature } of activeSignals) {
    // Nếu 2 cầu sinh ra tập ứng viên giống hệt 100% (vd Chạm T4 & Chạm kề kép cùng ra 19 số chạm 1),
    // giảm hệ số cầu trùng xuống 0.35x để tránh cộng điểm gấp đôi.
    const dupFactor = seenSignatures.has(signature) ? 0.35 : 1.0;
    seenSignatures.add(signature);
    const contribution = baseContribution * dupFactor;

    for (const num of sig.candidates) {
      if (!map.has(num)) map.set(num, { rules: new Set(), score: 0 });
      const entry = map.get(num)!;
      if (!entry.rules.has(sig.ruleId)) {
        entry.rules.add(sig.ruleId);
        entry.score += contribution;
      }
    }
  }

  let maxFreq = 0;
  if (options?.recentFreqByNumber) {
    for (const v of options.recentFreqByNumber.values()) {
      if (v > maxFreq) maxFreq = v;
    }
  }

  const scoredPool = Array.from(map.entries())
    .map(([num, entry]) => {
      const gap = options?.currentGapByNumber?.get(num) ?? null;
      let adjustedScore = entry.score;

      // Tie-breaker thống kê theo tần suất gần đây (thay vì ưu tiên số nhỏ 00..09)
      if (options?.recentFreqByNumber && maxFreq > 0) {
        const normFreq = (options.recentFreqByNumber.get(num) ?? 0) / maxFreq;
        adjustedScore += 0.03 * normFreq;
      }

      // Phạt mềm Lô gan sâu & thưởng nhẹ nhịp gap cân bằng (1..6 kỳ)
      if (options?.applyLoGanPenalty && gap !== null) {
        if (gap >= 15) {
          adjustedScore *= 0.75;
        } else if (gap >= 12) {
          adjustedScore *= 0.88;
        } else if (gap >= 1 && gap <= 6) {
          adjustedScore += 0.015;
        }
      }

      return {
        number: num,
        confluenceCount: entry.rules.size,
        weightedScore: Number(adjustedScore.toFixed(4)),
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
    );

  if (!options?.diversifyReversePairs || scoredPool.length <= 1) {
    return scoredPool.slice(0, maxItems);
  }

  // Greedy MMR nhẹ cho Lô: giảm hệ số cặp số đảo (AB vs BA) nếu số đảo đã được chọn,
  // tránh Top 3 Lô bị chiếm 2/3 vị trí bởi cùng 1 cặp thuận-nghịch đồng điểm.
  const selected: RankedCandidate[] = [];
  const remaining = [...scoredPool];
  while (selected.length < maxItems && remaining.length > 0) {
    let bestIdx = 0;
    let bestEff = -1;
    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const rev = cand.number.length === 2 ? `${cand.number[1]}${cand.number[0]}` : cand.number;
      const hasReversePicked =
        rev !== cand.number && selected.some((s) => s.number === rev);
      const eff = cand.weightedScore * (hasReversePicked ? 0.78 : 1.0);
      if (eff > bestEff) {
        bestEff = eff;
        bestIdx = i;
      }
    }
    selected.push(remaining.splice(bestIdx, 1)[0]);
  }
  return selected;
}

/**
 * Chấm điểm Đề 3 Càng bằng kết hợp điểm Càng (4 phương pháp ghép càng) × điểm Đề 2 số nền,
 * sau đó rerank bằng MMR Diversity để Top 2–3 phủ đa dạng cả càng hàng trăm lẫn đuôi Đề 2 số.
 */
export function rankDe3CangCandidates(
  de3CangSignals: RuleSignal[],
  rankedDe: RankedCandidate[],
  maxItems: number,
  ruleLiftWeights?: Map<string, number>,
): RankedCandidate[] {
  const deScoreMap = new Map<string, number>();
  let maxDeScore = 0;
  for (const d of rankedDe) {
    deScoreMap.set(d.number, d.weightedScore);
    if (d.weightedScore > maxDeScore) maxDeScore = d.weightedScore;
  }

  const cangMap = new Map<string, { rules: Set<string>; cangScore: number }>();
  for (const sig of de3CangSignals) {
    if (!sig.triggered || sig.candidates.length === 0) continue;
    const cangCount = Math.max(1, sig.cangDigits?.length ?? 1);
    const densityWeight = 1 / Math.sqrt(cangCount);
    const liftWeight = ruleLiftWeights?.get(sig.ruleId) ?? 1.0;
    const contribution = densityWeight * liftWeight;

    for (const num3 of sig.candidates) {
      if (!cangMap.has(num3)) cangMap.set(num3, { rules: new Set(), cangScore: 0 });
      const entry = cangMap.get(num3)!;
      if (!entry.rules.has(sig.ruleId)) {
        entry.rules.add(sig.ruleId);
        entry.cangScore += contribution;
      }
    }
  }

  const pool: RankedCandidate[] = Array.from(cangMap.entries())
    .map(([num3, entry]) => {
      const de2 = num3.slice(-2);
      const normDe = maxDeScore > 0 ? (deScoreMap.get(de2) ?? 0) / maxDeScore : 0.5;
      // Kết hợp điểm Càng và điểm Đề 2 số nền (không để Đề yếu xếp trên Đề mạnh khi trùng càng)
      const combined = entry.cangScore * (0.55 + 0.45 * normDe) + 0.35 * normDe;
      return {
        number: num3,
        confluenceCount: entry.rules.size,
        weightedScore: Number(combined.toFixed(4)),
        matchedRules: Array.from(entry.rules),
        currentGapDraws: null,
      };
    })
    .sort(
      (a, b) =>
        b.weightedScore - a.weightedScore ||
        b.confluenceCount - a.confluenceCount ||
        a.number.localeCompare(b.number),
    );

  // MMR Diversity: phạt trùng càng hàng trăm (0.62x) và trùng đuôi 2 số (0.52x)
  const selected: RankedCandidate[] = [];
  const remaining = [...pool];
  while (selected.length < maxItems && remaining.length > 0) {
    let bestIdx = 0;
    let bestEff = -1;
    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const cang = cand.number[0];
      const de2 = cand.number.slice(-2);
      let penalty = 1.0;
      for (const chosen of selected) {
        if (chosen.number[0] === cang) penalty *= 0.62;
        if (chosen.number.slice(-2) === de2) penalty *= 0.52;
      }
      const eff = cand.weightedScore * penalty;
      if (eff > bestEff) {
        bestEff = eff;
        bestIdx = i;
      }
    }
    selected.push(remaining.splice(bestIdx, 1)[0]);
  }

  return selected;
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
    recentLoFreqMap?: Map<string, number>;
    recentDeFreqMap?: Map<string, number>;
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
    recentFreqByNumber: options?.recentLoFreqMap,
    applyLoGanPenalty: true,
    diversifyReversePairs: true,
  });
  const rankedDe = rankCandidatesFromSignals(deSignals, 12, {
    ruleLiftWeights: options?.ruleLiftWeights,
    recentFreqByNumber: options?.recentDeFreqMap,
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

  const rankedDe3Cang = rankDe3CangCandidates(
    de3CangSignals,
    rankedDe,
    18,
    options?.ruleLiftWeights,
  );

  return {
    asOfDate: latest.drawDate,
    algorithmVersion: HEURISTICS_ENGINE_VERSION,
    loSuggestions: rankedLo,
    deSuggestions: rankedDe,
    de3CangSuggestions: rankedDe3Cang,
    cangDigitConfluence,
    activeSignals: [...loSignals, ...deSignals, ...de3CangSignals],
    disclaimer:
      'CHỈ PHỤC VỤ THAM KHẢO & NGHIÊN CỨU LOCAL (ADR-012): Xếp hạng theo Weighted Score v1.2 (mật độ 1/√|C| × Rolling Lift + Factorized Markov + chống trùng lặp & MMR Diversity). Kết quả xổ số thực tế là ngẫu nhiên; không sử dụng cho mục đích cá cược.',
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
  const tensCount = new Map<string, number>();
  const unitsCount = new Map<string, number>();
  const loTrans = new Map<string, Map<string, number>>();
  const deTrans = new Map<string, Map<string, number>>();
  const tensTrans = new Map<string, Map<string, number>>();
  const unitsTrans = new Map<string, Map<string, number>>();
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

        const pt = prevDe[0];
        const pu = prevDe[1];
        tensCount.set(pt, (tensCount.get(pt) ?? 0) + 1);
        unitsCount.set(pu, (unitsCount.get(pu) ?? 0) + 1);
        if (!tensTrans.has(pt)) tensTrans.set(pt, new Map());
        if (!unitsTrans.has(pu)) unitsTrans.set(pu, new Map());
        const tRow = tensTrans.get(pt)!;
        const uRow = unitsTrans.get(pu)!;
        tRow.set(curDe[0], (tRow.get(curDe[0]) ?? 0) + 1);
        uRow.set(curDe[1], (uRow.get(curDe[1]) ?? 0) + 1);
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
        return { lbl, p: (h + 12 * loPrior) / (occ + 12) };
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
    }

    if (curState) {
      const tOcc = tensCount.get(curState[0]) ?? 0;
      const uOcc = unitsCount.get(curState[1]) ?? 0;
      if (tOcc >= 10 && uOcc >= 10) {
        const tRow = tensTrans.get(curState[0])!;
        const uRow = unitsTrans.get(curState[1])!;
        const deRow = deTrans.get(curState);
        const topDe = Array.from({ length: 100 }, (_, i) => {
          const lbl = String(i).padStart(2, '0');
          const pT = ((tRow.get(lbl[0]) ?? 0) + 15 * 0.1) / (tOcc + 15);
          const pU = ((uRow.get(lbl[1]) ?? 0) + 15 * 0.1) / (uOcc + 15);
          const pExact = occ >= 5 && deRow ? ((deRow.get(lbl) ?? 0) + 20 * 0.01) / (occ + 20) : 0.01;
          return { lbl, p: 0.75 * pT * pU + 0.25 * pExact };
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
