import {
  binomialConfidenceInterval,
  exactBinomialTwoSidedPValue,
  minimumDetectableRateDiff,
} from '../statistical-tests/math/exact-tests';
import { twoSidedNormalPValue } from '../statistical-tests/math/special-functions';
import {
  applyBenjaminiHochbergFdr,
  applyBonferroniCorrection,
} from '../statistical-tests/math/statistical-tests.engine';
import { DE_3_CANG_RULES_META, evaluateDe3CangRules } from './rules/de-3cang-rules';
import { DE_RULES_META, evaluateDeRules } from './rules/de-rules';
import {
  DrawSnapshotForRules,
  getUtcDayOfWeek,
  HeuristicCategory,
  HeuristicRuleMeta,
  RankedCandidate,
  RuleSignal,
} from './rules/heuristic.types';
import { evaluateLoRules, LO_RULES_META } from './rules/lo-rules';
import { getRuleDamper } from './rules/pascal.rule';
import {
  evaluateMarkovDynamicRules,
  MARKOV_DYNAMIC_RULES_META,
} from './rules/markov-dynamic.rule';

export const HEURISTICS_ENGINE_VERSION = 'heuristics-zscore-station-v1.5.0';

export const ALL_HEURISTIC_RULES: HeuristicRuleMeta[] = [
  ...LO_RULES_META,
  ...DE_RULES_META,
  ...DE_3_CANG_RULES_META,
  ...MARKOV_DYNAMIC_RULES_META,
];

export interface StationInfo {
  code: string;
  label: string;
}

const DOW_TO_STATION: Record<number, StationInfo> = {
  0: { code: 'THAIBINH', label: 'Thái Bình (Chủ Nhật)' },
  1: { code: 'HANOI', label: 'Hà Nội (Thứ 2)' },
  2: { code: 'QUANGNINH', label: 'Quảng Ninh (Thứ 3)' },
  3: { code: 'BACNINH', label: 'Bắc Ninh (Thứ 4)' },
  4: { code: 'HANOI', label: 'Hà Nội (Thứ 5)' },
  5: { code: 'HAIPHONG', label: 'Hải Phòng (Thứ 6)' },
  6: { code: 'NAMDINH', label: 'Nam Định (Thứ 7)' },
};

export function getStationForDate(drawDate: string): StationInfo {
  const dow = getUtcDayOfWeek(drawDate);
  return DOW_TO_STATION[dow] ?? { code: 'HANOI', label: 'Hà Nội' };
}

export function getNextDrawStation(asOfDate: string): StationInfo {
  const nextDow = (getUtcDayOfWeek(asOfDate) + 1) % 7;
  return DOW_TO_STATION[nextDow] ?? { code: 'HANOI', label: 'Hà Nội' };
}

export function computeStationMomentumMaps(
  orderedHistory: DrawSnapshotForRules[],
  targetStationCode: string,
): { stationLoFreqMap: Map<string, number>; stationDeFreqMap: Map<string, number> } {
  const stationDraws = orderedHistory.filter(
    (d) => getStationForDate(d.drawDate).code === targetStationCode,
  );
  const stationLoFreqMap = new Map<string, number>();
  for (const d of stationDraws.slice(-30)) {
    for (const num of new Set(d.results.map((r) => r.last2Digits))) {
      stationLoFreqMap.set(num, (stationLoFreqMap.get(num) ?? 0) + 1);
    }
  }
  const stationDeFreqMap = new Map<string, number>();
  for (const d of stationDraws.slice(-60)) {
    const db = d.results.find((r) => r.prizeCode === 'DB');
    if (db?.last2Digits) {
      stationDeFreqMap.set(db.last2Digits, (stationDeFreqMap.get(db.last2Digits) ?? 0) + 1);
    }
  }
  return { stationLoFreqMap, stationDeFreqMap };
}

export interface RuleWeightDiagnostic {
  ruleId: string;
  zLong: number;
  zShort: number;
  blendedZ: number;
  weight: number;
  excluded: boolean;
}

export interface AggregatedSuggestions {
  asOfDate: string;
  startDate: string;
  endDate: string;
  windowDrawsCount: number;
  aggregationMode: 'SINGLE_DAY' | 'MULTI_DAY_DECAY';
  algorithmVersion: string;
  nextStation: StationInfo;
  excludeWeakRules: boolean;
  loSuggestions: RankedCandidate[];
  deSuggestions: RankedCandidate[];
  de3CangSuggestions: RankedCandidate[];
  cangDigitConfluence: Array<{ digit: string; count: number; matchedRules: string[] }>;
  activeSignals: RuleSignal[];
  ruleDiagnostics: RuleWeightDiagnostic[];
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
  /** p-value đã hiệu chỉnh đa kiểm định Benjamini–Hochberg trên toàn bộ rule trong lần chạy. */
  pValueAdjBH: number;
  /** p-value đã hiệu chỉnh Bonferroni trên toàn bộ rule trong lần chạy. */
  pValueAdjBonferroni: number;
  /** Vượt ngẫu nhiên sau hiệu chỉnh FDR (BH) — thay cho p thô. */
  fdrSignificant: boolean;
  /** @deprecated giữ tương thích; bằng fdrSignificant kể từ v1.4.0. */
  statisticallyBetterThanRandom: boolean;
}

export function computeCurrentDeGapMap(orderedHistory: DrawSnapshotForRules[]): Map<string, number> {
  const recentWindow = orderedHistory.slice(-120);
  const gapMap = new Map<string, number>();
  for (let num = 0; num < 100; num++) {
    const label = String(num).padStart(2, '0');
    let gap = recentWindow.length;
    for (let i = recentWindow.length - 1; i >= 0; i--) {
      const db = recentWindow[i].results.find((r) => r.prizeCode === 'DB');
      if (db && db.last2Digits === label) {
        gap = recentWindow.length - 1 - i;
        break;
      }
    }
    gapMap.set(label, gap);
  }
  return gapMap;
}

export function rankCandidatesFromSignals(
  signals: RuleSignal[],
  maxItems: number,
  options?: {
    currentGapByNumber?: Map<string, number>;
    currentDeGapByNumber?: Map<string, number>;
    ruleLiftWeights?: Map<string, number>;
    recentFreqByNumber?: Map<string, number>;
    stationFreqByNumber?: Map<string, number>;
    excludedRuleIds?: Set<string>;
    applyLoGanPenalty?: boolean;
    applyDeRecencyCooldown?: boolean;
    diversifyReversePairs?: boolean;
  },
): RankedCandidate[] {
  const triggeredAll = signals.filter((sig) => sig.triggered && sig.candidates.length > 0);
  const filteredSignals = options?.excludedRuleIds?.size
    ? triggeredAll.filter((sig) => !options.excludedRuleIds!.has(sig.ruleId))
    : triggeredAll;
  // Safety fallback: nếu lọc hết mọi cầu trong hạng mục, giữ lại tập ban đầu để không trả rỗng
  const usableSignals = filteredSignals.length > 0 ? filteredSignals : triggeredAll;

  // Sắp xếp tín hiệu theo đóng góp mạnh trước để giảm trọng số cầu trùng hệt tập số (chống double-counting)
  const activeSignals = usableSignals
    .map((sig) => {
      const densityWeight = 1 / Math.sqrt(sig.candidates.length);
      const liftWeight = options?.ruleLiftWeights?.get(sig.ruleId) ?? 1.0;
      // Giảm nhẹ cầu Markov Đề đơn lẻ (0.80x) để không lấn át 2 cầu Chạm/Tổng đồng thuận
      const markovDamper = getRuleDamper(sig.ruleId);
      const signature = [...sig.candidates].sort().join(',');
      return { sig, baseContribution: densityWeight * liftWeight * markovDamper, signature };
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
  let maxStationFreq = 0;
  if (options?.stationFreqByNumber) {
    for (const v of options.stationFreqByNumber.values()) {
      if (v > maxStationFreq) maxStationFreq = v;
    }
  }

  const scoredPool = Array.from(map.entries())
    .map(([num, entry]) => {
      const gap = options?.currentGapByNumber?.get(num) ?? null;
      const deGap = options?.currentDeGapByNumber?.get(num) ?? null;
      // Thưởng đồng thuận đa cầu: ưu tiên rõ rệt số được 2-3 cầu cùng gọi
      let adjustedScore = entry.score * (1 + 0.18 * (entry.rules.size - 1));

      // Không cộng Self-Momentum cho con Đề vừa nổ ngay kỳ endDate (deGap === 0)
      const isJustHitDe = Boolean(options?.applyDeRecencyCooldown && deGap === 0);

      // Tie-breaker thống kê theo tần suất toàn cục gần đây (thay vì ưu tiên số nhỏ 00..09)
      if (!isJustHitDe && options?.recentFreqByNumber && maxFreq > 0) {
        const normFreq = (options.recentFreqByNumber.get(num) ?? 0) / maxFreq;
        adjustedScore += 0.025 * normFreq;
      }

      // Tín hiệu Station-Aware Momentum (tần suất của đúng Đài mở thưởng kỳ kế tiếp)
      if (!isJustHitDe && options?.stationFreqByNumber && maxStationFreq > 0) {
        const normStation = (options.stationFreqByNumber.get(num) ?? 0) / maxStationFreq;
        adjustedScore += 0.04 * normStation;
      }

      // Đề Recency Cooldown: xác suất Đề bệt 2 ngày liên tiếp chỉ ~1% -> phạt mạnh gap=0 (0.35x) & gap 1..3 (0.70x)
      if (options?.applyDeRecencyCooldown && deGap !== null) {
        if (deGap === 0) {
          adjustedScore *= 0.35;
        } else if (deGap >= 1 && deGap <= 3) {
          adjustedScore *= 0.7;
        }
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
  excludedRuleIds?: Set<string>,
): RankedCandidate[] {
  const deScoreMap = new Map<string, number>();
  let maxDeScore = 0;
  for (const d of rankedDe) {
    deScoreMap.set(d.number, d.weightedScore);
    if (d.weightedScore > maxDeScore) maxDeScore = d.weightedScore;
  }

  const triggeredAll = de3CangSignals.filter((sig) => sig.triggered && sig.candidates.length > 0);
  const filteredSignals = excludedRuleIds?.size
    ? triggeredAll.filter((sig) => !excludedRuleIds.has(sig.ruleId))
    : triggeredAll;
  const usableSignals = filteredSignals.length > 0 ? filteredSignals : triggeredAll;

  const cangMap = new Map<string, { rules: Set<string>; cangScore: number }>();
  for (const sig of usableSignals) {
    const cangCount = Math.max(1, sig.cangDigits?.length ?? 1);
    const densityWeight = 1 / Math.sqrt(cangCount);
    const liftWeight = ruleLiftWeights?.get(sig.ruleId) ?? 1.0;
    const contribution = densityWeight * liftWeight * getRuleDamper(sig.ruleId);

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
 * Tính trọng số chuẩn hóa theo Z-score kết hợp Dual-Window (60% dài hạn 365d + 40% ngắn hạn 60d):
 * w_r = clamp(0.25, 1.85, 1 + 0.25 * blendedZ)
 * Khi excludeWeakRules = true, các cầu có blendedZ < -1.0 (và triggers >= 25) sẽ bị loại khỏi tổ hợp.
 */
export function computeDualWindowZScoreWeights(params: {
  longMetrics: RuleBacktestMetric[];
  shortMetrics?: RuleBacktestMetric[];
  excludeWeakRules?: boolean;
}): {
  weights: Map<string, number>;
  excludedRuleIds: Set<string>;
  diagnostics: RuleWeightDiagnostic[];
} {
  const { longMetrics, shortMetrics = [], excludeWeakRules = false } = params;
  const shortMap = new Map(shortMetrics.map((m) => [m.ruleId, m]));
  const weights = new Map<string, number>();
  const excludedRuleIds = new Set<string>();
  const diagnostics: RuleWeightDiagnostic[] = [];

  for (const mLong of longMetrics) {
    const mShort = shortMap.get(mLong.ruleId);
    const zLong = mLong.triggers >= 15 ? mLong.zStatistic : 0;
    const zShort = mShort && mShort.triggers >= 8 ? mShort.zStatistic : zLong;
    const blendedZ = Number((0.6 * zLong + 0.4 * zShort).toFixed(3));
    const isWeak = excludeWeakRules && mLong.triggers >= 25 && blendedZ < -1.0;

    const raw = 1 + 0.25 * blendedZ;
    const clamped = isWeak ? 0 : Math.max(0.25, Math.min(1.85, raw));
    const roundedWeight = Number(clamped.toFixed(4));

    weights.set(mLong.ruleId, roundedWeight);
    if (isWeak) excludedRuleIds.add(mLong.ruleId);

    diagnostics.push({
      ruleId: mLong.ruleId,
      zLong: Number(zLong.toFixed(2)),
      zShort: Number(zShort.toFixed(2)),
      blendedZ,
      weight: roundedWeight,
      excluded: isWeak,
    });
  }

  diagnostics.sort((a, b) => b.blendedZ - a.blendedZ);
  return { weights, excludedRuleIds, diagnostics };
}

/**
 * Wrapper tương thích ngược: tính trọng số Z-score Shrinkage từ 1 bảng metric.
 */
export function computeRuleLiftWeights(metrics: RuleBacktestMetric[]): Map<string, number> {
  return computeDualWindowZScoreWeights({ longMetrics: metrics }).weights;
}

/**
 * Tổng hợp gợi ý tham khảo cho ngày asOfDate (dựa trên lịch sử orderedHistory tăng dần, phần tử cuối là asOfDate).
 */
export function buildAggregatedSuggestions(
  orderedHistory: DrawSnapshotForRules[],
  options?: {
    currentLoGapMap?: Map<string, number>;
    ruleLiftWeights?: Map<string, number>;
    excludedRuleIds?: Set<string>;
    ruleDiagnostics?: RuleWeightDiagnostic[];
    excludeWeakRules?: boolean;
    recentLoFreqMap?: Map<string, number>;
    recentDeFreqMap?: Map<string, number>;
    stationLoFreqMap?: Map<string, number>;
    stationDeFreqMap?: Map<string, number>;
  },
): AggregatedSuggestions {
  if (orderedHistory.length === 0) {
    throw new Error('Không có dữ liệu kỳ quay để tổng hợp tín hiệu tham khảo.');
  }
  const latest = orderedHistory[orderedHistory.length - 1];
  const recentWindow = orderedHistory.slice(-8);
  const nextStation = getNextDrawStation(latest.drawDate);

  const stationMaps =
    options?.stationLoFreqMap && options?.stationDeFreqMap
      ? {
          stationLoFreqMap: options.stationLoFreqMap,
          stationDeFreqMap: options.stationDeFreqMap,
        }
      : computeStationMomentumMaps(orderedHistory, nextStation.code);

  const markovSignals = evaluateMarkovDynamicRules(orderedHistory);
  const loSignals = [
    ...evaluateLoRules(recentWindow),
    ...markovSignals.filter((s) => s.category === 'LO'),
  ];
  const deSignals = [
    ...evaluateDeRules(recentWindow),
    ...markovSignals.filter((s) => s.category === 'DE'),
  ];

  const currentDeGapMap = computeCurrentDeGapMap(orderedHistory);

  const rankedLo = rankCandidatesFromSignals(loSignals, 12, {
    currentGapByNumber: options?.currentLoGapMap,
    ruleLiftWeights: options?.ruleLiftWeights,
    excludedRuleIds: options?.excludedRuleIds,
    recentFreqByNumber: options?.recentLoFreqMap,
    stationFreqByNumber: stationMaps.stationLoFreqMap,
    applyLoGanPenalty: true,
    diversifyReversePairs: true,
  });
  const rankedDe = rankCandidatesFromSignals(deSignals, 12, {
    currentDeGapByNumber: currentDeGapMap,
    ruleLiftWeights: options?.ruleLiftWeights,
    excludedRuleIds: options?.excludedRuleIds,
    recentFreqByNumber: options?.recentDeFreqMap,
    stationFreqByNumber: stationMaps.stationDeFreqMap,
    applyDeRecencyCooldown: true,
  });

  // Top 6 ứng viên Đề 2 số có Weighted Score cao nhất làm nền để ghép 4 phương pháp Đề 3 càng
  const topDeFor3Cang = rankedDe.slice(0, 6).map((d) => d.number);
  const de3CangSignals = evaluateDe3CangRules(latest, topDeFor3Cang);

  // Chấm điểm đồng thuận chữ số càng (0-9) từ 4 phương pháp ghép càng
  const cangMap = new Map<string, Set<string>>();
  for (const sig of de3CangSignals) {
    if (options?.excludedRuleIds?.has(sig.ruleId)) continue;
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
    options?.excludedRuleIds,
  );

  return {
    asOfDate: latest.drawDate,
    startDate: latest.drawDate,
    endDate: latest.drawDate,
    windowDrawsCount: 1,
    aggregationMode: 'SINGLE_DAY',
    algorithmVersion: HEURISTICS_ENGINE_VERSION,
    nextStation,
    excludeWeakRules: Boolean(options?.excludeWeakRules),
    loSuggestions: rankedLo.map((item) => ({
      ...item,
      activeDaysCount: 1,
      windowHits: latest.results.filter((r) => r.last2Digits === item.number).length,
    })),
    deSuggestions: rankedDe.map((item) => ({
      ...item,
      activeDaysCount: 1,
      windowHits: latest.results.some((r) => r.prizeCode === 'DB' && r.last2Digits === item.number) ? 1 : 0,
    })),
    de3CangSuggestions: rankedDe3Cang.map((item) => ({
      ...item,
      activeDaysCount: 1,
      windowHits: latest.results.some((r) => r.prizeCode === 'DB' && r.last3Digits === item.number) ? 1 : 0,
    })),
    cangDigitConfluence,
    activeSignals: [...loSignals, ...deSignals, ...de3CangSignals],
    ruleDiagnostics: options?.ruleDiagnostics ?? [],
    disclaimer:
      'CHỈ PHỤC VỤ THAM KHẢO & NGHIÊN CỨU LOCAL (ADR-012): Xếp hạng theo Dual-Window Z-Score Shrinkage (365d + 60d) + Station-Aware Momentum + Factorized Markov & MMR Diversity (v1.3.0). Kết quả xổ số thực tế là ngẫu nhiên; không sử dụng cho mục đích cá cược.',
  };
}

/**
 * Tổng hợp gợi ý đa ngày trong khoảng [startDate .. endDate] sử dụng:
 * - Time-Decayed Multi-Day Rule Confluence: w_time(d) = exp(-(ln 2 / H) * d), H = max(3, W/2)
 * - Post-Hit Cooldown: nếu tín hiệu ngày t < endDate đã nổ trong (t .. endDate], giảm trọng số 0.35x
 * - Không look-ahead bias: mỗi kỳ t chỉ dùng dữ liệu <= t.
 * Khi khoảng chỉ có 1 kỳ (startDate === endDate), ủy quyền thẳng cho buildAggregatedSuggestions.
 */
export function buildRangeAggregatedSuggestions(
  orderedHistory: DrawSnapshotForRules[],
  range: { startDate: string; endDate: string },
  options?: {
    currentLoGapMap?: Map<string, number>;
    ruleLiftWeights?: Map<string, number>;
    excludedRuleIds?: Set<string>;
    ruleDiagnostics?: RuleWeightDiagnostic[];
    excludeWeakRules?: boolean;
    recentLoFreqMap?: Map<string, number>;
    recentDeFreqMap?: Map<string, number>;
    stationLoFreqMap?: Map<string, number>;
    stationDeFreqMap?: Map<string, number>;
  },
): AggregatedSuggestions {
  if (orderedHistory.length === 0) {
    throw new Error('Không có dữ liệu kỳ quay để tổng hợp tín hiệu tham khảo.');
  }

  const windowIndices: number[] = [];
  for (let i = 0; i < orderedHistory.length; i++) {
    const dt = orderedHistory[i].drawDate;
    if (dt >= range.startDate && dt <= range.endDate) {
      windowIndices.push(i);
    }
  }

  if (windowIndices.length === 0) {
    throw new Error(
      `Không tìm thấy kỳ quay nào trong khoảng ${range.startDate} → ${range.endDate}.`,
    );
  }

  const endIdx = windowIndices[windowIndices.length - 1];
  const slicedToEnd = orderedHistory.slice(0, endIdx + 1);

  // Chế độ 1 ngày (mặc định): giữ nguyên 100% logic SINGLE_DAY
  if (windowIndices.length === 1) {
    return buildAggregatedSuggestions(slicedToEnd, options);
  }

  const startDrawDate = orderedHistory[windowIndices[0]].drawDate;
  const endDrawDate = orderedHistory[endIdx].drawDate;
  const windowDrawsCount = windowIndices.length;
  const halfLife = Math.max(3, windowDrawsCount / 2);
  const lambda = Math.LN2 / halfLife;

  const nextStation = getNextDrawStation(endDrawDate);
  const stationMaps =
    options?.stationLoFreqMap && options?.stationDeFreqMap
      ? {
          stationLoFreqMap: options.stationLoFreqMap,
          stationDeFreqMap: options.stationDeFreqMap,
        }
      : computeStationMomentumMaps(slicedToEnd, nextStation.code);

  // Pre-extract kết quả các kỳ trong khung để tính Post-Hit Cooldown & windowHits nhanh O(1)
  const windowLoSets = new Map<number, Set<string>>();
  const windowDeVals = new Map<number, string | null>();
  const windowDe3Vals = new Map<number, string | null>();
  const loWindowHitCounts = new Map<string, number>();
  const deWindowHitCounts = new Map<string, number>();
  const de3WindowHitCounts = new Map<string, number>();

  for (const idx of windowIndices) {
    const d = orderedHistory[idx];
    const loSet = new Set(d.results.map((r) => r.last2Digits));
    windowLoSets.set(idx, loSet);
    for (const num of loSet) {
      loWindowHitCounts.set(num, (loWindowHitCounts.get(num) ?? 0) + 1);
    }
    const db = d.results.find((r) => r.prizeCode === 'DB');
    const de2 = db?.last2Digits ?? null;
    const de3 = db?.last3Digits ?? null;
    windowDeVals.set(idx, de2);
    windowDe3Vals.set(idx, de3);
    if (de2) deWindowHitCounts.set(de2, (deWindowHitCounts.get(de2) ?? 0) + 1);
    if (de3) de3WindowHitCounts.set(de3, (de3WindowHitCounts.get(de3) ?? 0) + 1);
  }

  interface MultiDayAcc {
    rules: Set<string>;
    activeDays: Set<string>;
    score: number;
  }

  const loAcc = new Map<string, MultiDayAcc>();
  const deAcc = new Map<string, MultiDayAcc>();
  let totalTimeWeight = 0;
  let latestActiveSignals: RuleSignal[] = [];

  const accumulateCategorySignals = (
    category: 'LO' | 'DE',
    signals: RuleSignal[],
    drawIdx: number,
    drawDate: string,
    timeWeight: number,
    accMap: Map<string, MultiDayAcc>,
  ) => {
    const triggeredAll = signals.filter((s) => s.triggered && s.candidates.length > 0);
    const filtered = options?.excludedRuleIds?.size
      ? triggeredAll.filter((s) => !options.excludedRuleIds!.has(s.ruleId))
      : triggeredAll;
    const usable = filtered.length > 0 ? filtered : triggeredAll;

    const prepared = usable
      .map((sig) => {
        const densityWeight = 1 / Math.sqrt(sig.candidates.length);
        const liftWeight = options?.ruleLiftWeights?.get(sig.ruleId) ?? 1.0;
        const markovDamper = getRuleDamper(sig.ruleId);
        const signature = [...sig.candidates].sort().join(',');
        return { sig, baseContribution: densityWeight * liftWeight * markovDamper, signature };
      })
      .sort((a, b) => b.baseContribution - a.baseContribution);

    const seenSig = new Set<string>();
    const daySeenRuleNum = new Set<string>();

    for (const { sig, baseContribution, signature } of prepared) {
      const dupFactor = seenSig.has(signature) ? 0.35 : 1.0;
      seenSig.add(signature);
      const dayContrib = baseContribution * dupFactor * timeWeight;

      for (const num of sig.candidates) {
        const rnKey = `${sig.ruleId}:${num}`;
        if (daySeenRuleNum.has(rnKey)) continue;
        daySeenRuleNum.add(rnKey);

        // Post-Hit Cooldown: nếu số này đã nổ sau ngày drawIdx trong khung (drawIdx .. endIdx], giảm 0.35x
        let hitAfter = false;
        if (drawIdx < endIdx) {
          for (const laterIdx of windowIndices) {
            if (laterIdx <= drawIdx) continue;
            if (category === 'LO') {
              if (windowLoSets.get(laterIdx)?.has(num)) {
                hitAfter = true;
                break;
              }
            } else if (windowDeVals.get(laterIdx) === num) {
              hitAfter = true;
              break;
            }
          }
        }
        const cooldownFactor = hitAfter ? 0.35 : 1.0;

        if (!accMap.has(num)) {
          accMap.set(num, { rules: new Set(), activeDays: new Set(), score: 0 });
        }
        const entry = accMap.get(num)!;
        entry.rules.add(sig.ruleId);
        entry.activeDays.add(drawDate);
        entry.score += dayContrib * cooldownFactor;
      }
    }
  };

  for (let wPos = 0; wPos < windowIndices.length; wPos++) {
    const idx = windowIndices[wPos];
    const dist = windowIndices.length - 1 - wPos; // 0 tại endDate
    const timeWeight = Math.exp(-lambda * dist);
    totalTimeWeight += timeWeight;

    const histUpToIdx = orderedHistory.slice(0, idx + 1);
    const recentWin = histUpToIdx.slice(-8);
    const markovSigs = evaluateMarkovDynamicRules(histUpToIdx);
    const loSigs = [...evaluateLoRules(recentWin), ...markovSigs.filter((s) => s.category === 'LO')];
    const deSigs = [...evaluateDeRules(recentWin), ...markovSigs.filter((s) => s.category === 'DE')];

    const dt = orderedHistory[idx].drawDate;
    accumulateCategorySignals('LO', loSigs, idx, dt, timeWeight, loAcc);
    accumulateCategorySignals('DE', deSigs, idx, dt, timeWeight, deAcc);

    if (idx === endIdx) {
      latestActiveSignals = [...loSigs, ...deSigs];
    }
  }

  const finalizeMultiDayRanking = (
    accMap: Map<string, MultiDayAcc>,
    maxItems: number,
    params: {
      gapMap?: Map<string, number>;
      deGapMap?: Map<string, number>;
      recentFreqMap?: Map<string, number>;
      stationFreqMap?: Map<string, number>;
      windowHitCounts: Map<string, number>;
      applyLoGanPenalty?: boolean;
      applyDeRecencyCooldown?: boolean;
      diversifyReversePairs?: boolean;
    },
  ): RankedCandidate[] => {
    let maxFreq = 0;
    if (params.recentFreqMap) {
      for (const v of params.recentFreqMap.values()) if (v > maxFreq) maxFreq = v;
    }
    let maxStation = 0;
    if (params.stationFreqMap) {
      for (const v of params.stationFreqMap.values()) if (v > maxStation) maxStation = v;
    }

    const normDivisor = Math.max(1, totalTimeWeight * 0.45);
    const pool: RankedCandidate[] = Array.from(accMap.entries())
      .map(([num, entry]) => {
        const gap = params.gapMap?.get(num) ?? null;
        const deGap = params.deGapMap?.get(num) ?? null;
        const isJustHitDe = Boolean(params.applyDeRecencyCooldown && deGap === 0);

        // Chuẩn hóa điểm theo tổng trọng số thời gian + thưởng độ bền nhiều ngày & đồng thuận đa cầu
        let score =
          (entry.score / normDivisor) *
          (1 + 0.12 * Math.log1p(entry.activeDays.size)) *
          (1 + 0.12 * Math.min(4, entry.rules.size - 1));

        if (!isJustHitDe && params.recentFreqMap && maxFreq > 0) {
          score += 0.025 * ((params.recentFreqMap.get(num) ?? 0) / maxFreq);
        }
        if (!isJustHitDe && params.stationFreqMap && maxStation > 0) {
          score += 0.04 * ((params.stationFreqMap.get(num) ?? 0) / maxStation);
        }
        if (params.applyDeRecencyCooldown && deGap !== null) {
          if (deGap === 0) score *= 0.35;
          else if (deGap >= 1 && deGap <= 3) score *= 0.7;
        }
        if (params.applyLoGanPenalty && gap !== null) {
          if (gap >= 15) score *= 0.75;
          else if (gap >= 12) score *= 0.88;
          else if (gap >= 1 && gap <= 6) score += 0.015;
        }

        return {
          number: num,
          confluenceCount: entry.rules.size,
          weightedScore: Number(score.toFixed(4)),
          matchedRules: Array.from(entry.rules),
          currentGapDraws: gap,
          isLoGanWarning: gap !== null ? gap >= 12 : undefined,
          activeDaysCount: entry.activeDays.size,
          windowHits: params.windowHitCounts.get(num) ?? 0,
        };
      })
      .sort(
        (a, b) =>
          b.weightedScore - a.weightedScore ||
          (b.activeDaysCount ?? 0) - (a.activeDaysCount ?? 0) ||
          b.confluenceCount - a.confluenceCount ||
          a.number.localeCompare(b.number),
      );

    if (!params.diversifyReversePairs || pool.length <= 1) {
      return pool.slice(0, maxItems);
    }

    const selected: RankedCandidate[] = [];
    const remaining = [...pool];
    while (selected.length < maxItems && remaining.length > 0) {
      let bestIdx = 0;
      let bestEff = -1;
      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        const rev = cand.number.length === 2 ? `${cand.number[1]}${cand.number[0]}` : cand.number;
        const hasRev = rev !== cand.number && selected.some((s) => s.number === rev);
        const eff = cand.weightedScore * (hasRev ? 0.78 : 1.0);
        if (eff > bestEff) {
          bestEff = eff;
          bestIdx = i;
        }
      }
      selected.push(remaining.splice(bestIdx, 1)[0]);
    }
    return selected;
  };

  const rankedLo = finalizeMultiDayRanking(loAcc, 12, {
    gapMap: options?.currentLoGapMap,
    recentFreqMap: options?.recentLoFreqMap,
    stationFreqMap: stationMaps.stationLoFreqMap,
    windowHitCounts: loWindowHitCounts,
    applyLoGanPenalty: true,
    diversifyReversePairs: true,
  });

  const currentDeGapMap = computeCurrentDeGapMap(slicedToEnd);

  const rankedDe = finalizeMultiDayRanking(deAcc, 12, {
    deGapMap: currentDeGapMap,
    recentFreqMap: options?.recentDeFreqMap,
    stationFreqMap: stationMaps.stationDeFreqMap,
    windowHitCounts: deWindowHitCounts,
    applyDeRecencyCooldown: true,
  });

  // Ghép Đề 3 càng từ Top 6 Đề đa ngày + 4 phương pháp ghép càng tại kỳ endDate
  const latestDraw = orderedHistory[endIdx];
  const topDeFor3Cang = rankedDe.slice(0, 6).map((d) => d.number);
  const de3CangSignals = evaluateDe3CangRules(latestDraw, topDeFor3Cang);

  const cangMap = new Map<string, Set<string>>();
  for (const sig of de3CangSignals) {
    if (options?.excludedRuleIds?.has(sig.ruleId)) continue;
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

  const deActiveDaysMap = new Map(rankedDe.map((d) => [d.number, d.activeDaysCount ?? 1]));
  const rankedDe3Cang = rankDe3CangCandidates(
    de3CangSignals,
    rankedDe,
    18,
    options?.ruleLiftWeights,
    options?.excludedRuleIds,
  ).map((item) => ({
    ...item,
    activeDaysCount: deActiveDaysMap.get(item.number.slice(-2)) ?? 1,
    windowHits: de3WindowHitCounts.get(item.number) ?? 0,
  }));

  return {
    asOfDate: endDrawDate,
    startDate: startDrawDate,
    endDate: endDrawDate,
    windowDrawsCount,
    aggregationMode: 'MULTI_DAY_DECAY',
    algorithmVersion: HEURISTICS_ENGINE_VERSION,
    nextStation,
    excludeWeakRules: Boolean(options?.excludeWeakRules),
    loSuggestions: rankedLo,
    deSuggestions: rankedDe,
    de3CangSuggestions: rankedDe3Cang,
    cangDigitConfluence,
    activeSignals: [...latestActiveSignals, ...de3CangSignals],
    ruleDiagnostics: options?.ruleDiagnostics ?? [],
    disclaimer: `CHỈ PHỤC VỤ THAM KHẢO & NGHIÊN CỨU LOCAL (ADR-012): Tổng hợp đa ngày ${startDrawDate} → ${endDrawDate} (${windowDrawsCount} kỳ) bằng Time-Decayed Multi-Day Confluence + Post-Hit Cooldown + Dual-Window Z-Score & MMR Diversity. Kết quả xổ số thực tế là ngẫu nhiên; không sử dụng cho mục đích cá cược.`,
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
  /**
   * Mặc định true: mỗi rule chỉ tính trigger cách nhau ≥ frameDays kỳ để các khung đánh giá [t+1..t+F] không chồng lấn
   * (đảm bảo giả định độc lập của Z-test mà không bỏ phí 50% mẫu ở khung 1 ngày; xem docs/improvement/cp_*.md §5).
   */
  nonOverlapping?: boolean;
}): RuleBacktestMetric[] {
  const { orderedDraws, frameDaysOverride, alpha = 0.05, nonOverlapping = true } = params;
  const targetRuleSet = params.ruleIds && params.ruleIds.length > 0 ? new Set(params.ruleIds) : null;

  interface Accumulator {
    meta: HeuristicRuleMeta;
    frameDays: number;
    triggers: number;
    hits: number;
    totalCandidates: number;
    expectedHitsSum: number;
    varianceSum: number;
    lastCountedIdx: number;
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
      lastCountedIdx: -Infinity,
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
      if (nonOverlapping && t - acc.lastCountedIdx < frame) continue;
      acc.lastCountedIdx = t;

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
  const accList = Array.from(accMap.values());
  const rawPs = accList.map((acc) => {
    const std = Math.sqrt(acc.varianceSum);
    const z = std > 0 ? (acc.hits - acc.expectedHitsSum) / std : 0;
    return acc.triggers >= 10 ? twoSidedNormalPValue(z) : 1;
  });
  const bhPs = applyBenjaminiHochbergFdr(rawPs);
  const bonfPs = applyBonferroniCorrection(rawPs);
  for (let ai = 0; ai < accList.length; ai++) {
    const acc = accList[ai];
    const empiricalHitRate = acc.triggers > 0 ? acc.hits / acc.triggers : 0;
    const theoreticalBaselineRate = acc.triggers > 0 ? acc.expectedHitsSum / acc.triggers : 0;
    const std = Math.sqrt(acc.varianceSum);
    const zStatistic = std > 0 ? (acc.hits - acc.expectedHitsSum) / std : 0;
    const pValue = rawPs[ai];
    const fdrSignificant = acc.triggers >= 30 && zStatistic > 0 && bhPs[ai] < alpha;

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
      pValueAdjBH: bhPs[ai],
      pValueAdjBonferroni: bonfPs[ai],
      fdrSignificant: fdrSignificant,
      statisticallyBetterThanRandom: fdrSignificant,
    });
  }

  return metrics;
}

export interface EnsembleBucketMetric {
  label: string;
  category: HeuristicCategory;
  topK: number;
  frameDays: number;
  evaluatedDraws: number;
  hits: number;
  empiricalHitRate: number;
  theoreticalBaselineRate: number;
  diffVsBaseline: number;
  zStatistic: number;
  /** p-value nhị thức chính xác hai phía so với baseline ngẫu nhiên. */
  pValue: number;
  /** Khoảng tin cậy Wilson 95% của tỷ lệ trúng thực nghiệm. */
  hitRateCi95: { lower: number; upper: number };
  /** Chênh lệch tối thiểu so với baseline có thể phát hiện (power 80%, α=0.05) với cỡ mẫu hiện tại. */
  minDetectableDiff: number;
  avgHitsPerDraw?: number;
}

export interface EnsembleTopKBacktestResult {
  algorithmVersion: string;
  excludeWeakRules: boolean;
  evaluatedDraws: number;
  fromDate: string | null;
  toDate: string | null;
  buckets: EnsembleBucketMetric[];
}

function buildBucketMetric(params: {
  label: string;
  category: HeuristicCategory;
  topK: number;
  frameDays: number;
  evaluatedDraws: number;
  hits: number;
  avgHitsPerDraw?: number;
}): EnsembleBucketMetric {
  const { label, category, topK, frameDays, evaluatedDraws, hits, avgHitsPerDraw } = params;
  const empiricalHitRate = evaluatedDraws > 0 ? hits / evaluatedDraws : 0;
  const theoreticalBaselineRate = theoreticalFrameHitProbability(category, topK, frameDays);
  const expected = evaluatedDraws * theoreticalBaselineRate;
  const std = Math.sqrt(evaluatedDraws * theoreticalBaselineRate * (1 - theoreticalBaselineRate));
  const zStatistic = std > 0 ? (hits - expected) / std : 0;
  const pValue = evaluatedDraws >= 10 ? exactBinomialTwoSidedPValue(hits, evaluatedDraws, theoreticalBaselineRate) : 1;
  const ci = binomialConfidenceInterval(hits, evaluatedDraws);

  return {
    label,
    category,
    topK,
    frameDays,
    evaluatedDraws,
    hits,
    empiricalHitRate: Number(empiricalHitRate.toFixed(6)),
    theoreticalBaselineRate: Number(theoreticalBaselineRate.toFixed(6)),
    diffVsBaseline: Number((empiricalHitRate - theoreticalBaselineRate).toFixed(6)),
    zStatistic: Number(zStatistic.toFixed(3)),
    pValue: Number(pValue.toFixed(4)),
    hitRateCi95: { lower: Number(ci.lower.toFixed(6)), upper: Number(ci.upper.toFixed(6)) },
    minDetectableDiff: Number(minimumDetectableRateDiff(theoreticalBaselineRate, evaluatedDraws).toFixed(6)),
    ...(avgHitsPerDraw !== undefined ? { avgHitsPerDraw: Number(avgHitsPerDraw.toFixed(3)) } : {}),
  };
}

/**
 * End-to-End Walk-Forward Backtester cho chính bộ gợi ý tổng hợp cuối cùng
 * (Top 3 Lô lọc gan, Top 2 Đề, Top 2 Đề 3 càng), tuyệt đối không look-ahead bias.
 */
export function runEnsembleTopKBacktest(params: {
  orderedDraws: DrawSnapshotForRules[];
  evalDrawsCount: number;
  excludeWeakRules?: boolean;
  refreshIntervalDraws?: number;
}): EnsembleTopKBacktestResult {
  const {
    orderedDraws,
    evalDrawsCount,
    excludeWeakRules = true,
    refreshIntervalDraws = 21,
  } = params;

  const n = orderedDraws.length;
  // Cần ít nhất 3 kỳ phía sau để chấm trọn khung 3 ngày của Đề
  const maxEvalEnd = n - 4;
  const minStart = Math.max(45, maxEvalEnd - evalDrawsCount + 1);

  if (maxEvalEnd < minStart) {
    return {
      algorithmVersion: HEURISTICS_ENGINE_VERSION,
      excludeWeakRules,
      evaluatedDraws: 0,
      fromDate: null,
      toDate: null,
      buckets: [],
    };
  }

  // Pre-extract nhanh
  const loSets = orderedDraws.map((d) => new Set(d.results.map((r) => r.last2Digits)));
  const deVals = orderedDraws.map((d) => d.results.find((r) => r.prizeCode === 'DB')?.last2Digits ?? null);
  const de3Vals = orderedDraws.map((d) => d.results.find((r) => r.prizeCode === 'DB')?.last3Digits ?? null);

  let lo1dAny = 0;
  let lo1dTotalHits = 0;
  let lo2dAny = 0;
  let de1dHits = 0;
  let de3dHits = 0;
  let de3c1dHits = 0;
  let evaluated = 0;

  let cachedWeights = new Map<string, number>();
  let cachedExcluded = new Set<string>();

  for (let i = minStart; i <= maxEvalEnd; i++) {
    if ((i - minStart) % refreshIntervalDraws === 0) {
      const longWin = orderedDraws.slice(Math.max(0, i - 365), i + 1);
      const shortWin = orderedDraws.slice(Math.max(0, i - 60), i + 1);
      const longMetrics = longWin.length >= 40 ? runWalkForwardBacktest({ orderedDraws: longWin }) : [];
      const shortMetrics = shortWin.length >= 25 ? runWalkForwardBacktest({ orderedDraws: shortWin }) : [];
      const dual = computeDualWindowZScoreWeights({
        longMetrics,
        shortMetrics,
        excludeWeakRules,
      });
      cachedWeights = dual.weights;
      cachedExcluded = dual.excludedRuleIds;
    }

    const hist = orderedDraws.slice(0, i + 1);
    const recent40 = hist.slice(-40);
    const gapMap = new Map<string, number>();
    for (let num = 0; num < 100; num++) {
      const lbl = String(num).padStart(2, '0');
      let gap = recent40.length;
      for (let k = recent40.length - 1; k >= 0; k--) {
        if (loSets[i - (recent40.length - 1 - k)].has(lbl)) {
          gap = recent40.length - 1 - k;
          break;
        }
      }
      gapMap.set(lbl, gap);
    }

    const freqLo = new Map<string, number>();
    for (let k = Math.max(0, i - 29); k <= i; k++) {
      for (const num of loSets[k]) {
        freqLo.set(num, (freqLo.get(num) ?? 0) + 1);
      }
    }
    const freqDe = new Map<string, number>();
    for (let k = Math.max(0, i - 59); k <= i; k++) {
      const dv = deVals[k];
      if (dv) freqDe.set(dv, (freqDe.get(dv) ?? 0) + 1);
    }

    const sug = buildAggregatedSuggestions(hist, {
      currentLoGapMap: gapMap,
      ruleLiftWeights: cachedWeights,
      excludedRuleIds: cachedExcluded,
      excludeWeakRules,
      recentLoFreqMap: freqLo,
      recentDeFreqMap: freqDe,
    });

    const topDe = sug.deSuggestions.slice(0, 2).map((x) => x.number);
    const topDe3 = sug.de3CangSuggestions.slice(0, 2).map((x) => x.number);
    const nonGan = sug.loSuggestions.filter((x) => !x.isLoGanWarning);
    const topLo = (nonGan.length >= 3 ? nonGan : sug.loSuggestions).slice(0, 3).map((x) => x.number);

    const hits1 = topLo.filter((x) => loSets[i + 1].has(x)).length;
    if (hits1 > 0) lo1dAny++;
    lo1dTotalHits += hits1;
    if (topLo.some((x) => loSets[i + 1].has(x) || loSets[i + 2].has(x))) lo2dAny++;

    const d1 = deVals[i + 1];
    const d2 = deVals[i + 2];
    const d3 = deVals[i + 3];
    if (d1 && topDe.includes(d1)) de1dHits++;
    if ((d1 && topDe.includes(d1)) || (d2 && topDe.includes(d2)) || (d3 && topDe.includes(d3))) {
      de3dHits++;
    }

    const d3c1 = de3Vals[i + 1];
    if (d3c1 && topDe3.includes(d3c1)) de3c1dHits++;

    evaluated++;
  }

  return {
    algorithmVersion: HEURISTICS_ENGINE_VERSION,
    excludeWeakRules,
    evaluatedDraws: evaluated,
    fromDate: orderedDraws[minStart].drawDate,
    toDate: orderedDraws[maxEvalEnd].drawDate,
    buckets: [
      buildBucketMetric({
        label: 'Top 3 Lô (Khung 1 ngày)',
        category: 'LO',
        topK: 3,
        frameDays: 1,
        evaluatedDraws: evaluated,
        hits: lo1dAny,
        avgHitsPerDraw: evaluated > 0 ? lo1dTotalHits / evaluated : 0,
      }),
      buildBucketMetric({
        label: 'Top 3 Lô (Khung 2 ngày)',
        category: 'LO',
        topK: 3,
        frameDays: 2,
        evaluatedDraws: evaluated,
        hits: lo2dAny,
      }),
      buildBucketMetric({
        label: 'Top 2 Đề (Khung 1 ngày)',
        category: 'DE',
        topK: 2,
        frameDays: 1,
        evaluatedDraws: evaluated,
        hits: de1dHits,
      }),
      buildBucketMetric({
        label: 'Top 2 Đề (Khung 3 ngày)',
        category: 'DE',
        topK: 2,
        frameDays: 3,
        evaluatedDraws: evaluated,
        hits: de3dHits,
      }),
      buildBucketMetric({
        label: 'Top 2 Đề 3 Càng (Khung 1 ngày)',
        category: 'DE_3_CANG',
        topK: 2,
        frameDays: 1,
        evaluatedDraws: evaluated,
        hits: de3c1dHits,
      }),
    ],
  };
}
