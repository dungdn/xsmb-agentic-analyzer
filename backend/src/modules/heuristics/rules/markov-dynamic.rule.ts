import {
  DrawSnapshotForRules,
  getPrizeValue,
  HeuristicRuleMeta,
  RuleSignal,
} from './heuristic.types';

export const MARKOV_DYNAMIC_RULES_META: HeuristicRuleMeta[] = [
  {
    id: 'lo_markov_dynamic',
    name: 'Bạc Nhớ Động Lô (Empirical Markov từ Đề kỳ trước)',
    category: 'LO',
    defaultFrameDays: 1,
    description:
      'Tính trực tiếp ma trận chuyển trạng thái P(Lô_{t+1} = b | Đề_t = a) từ lịch sử quá khứ với Laplace smoothing (α=12) + momentum 60 kỳ, chọn top 4 số có xác suất thực nghiệm cao nhất.',
  },
  {
    id: 'de_markov_dynamic',
    name: 'Bạc Nhớ Động Đề (Factorized Digit Markov bậc 1)',
    category: 'DE',
    defaultFrameDays: 3,
    description:
      'Kết hợp ma trận chuyển tiếp phân rã theo chữ số (hàng chục 0–9 × hàng đơn vị 0–9, Laplace α=15) với trạng thái Đề toàn phần và momentum 60 kỳ, chọn top 6 ứng viên Đề đa dạng.',
  },
];

/**
 * Tính tín hiệu Bạc Nhớ Động (Empirical 1st-Order Markov Transition với Laplace Smoothing)
 * chỉ sử dụng các kỳ lịch sử TRƯỚC kỳ hiện tại (orderedHistory[0 .. len-1], trong đó phần tử cuối là asOfDate).
 * Tuyệt đối không rò rỉ dữ liệu tương lai.
 */
export function evaluateMarkovDynamicRules(
  orderedHistory: DrawSnapshotForRules[],
): RuleSignal[] {
  if (orderedHistory.length < 30) return [];

  const latest = orderedHistory[orderedHistory.length - 1];
  const latestDb = getPrizeValue(latest, 'DB');
  if (!latestDb || latestDb.length < 2) return [];

  const currentState = latestDb.slice(-2);
  const curTens = currentState[0];
  const curUnits = currentState[1];
  const signals: RuleSignal[] = [];

  // Đếm các cặp chuyển trạng thái (t -> t+1) trong toàn bộ lịch sử quá khứ
  let stateOccurrences = 0;
  let tensOccurrences = 0;
  let unitsOccurrences = 0;

  const nextLoHits = new Map<string, number>();
  const nextDeHits = new Map<string, number>();
  const nextTensHits = new Map<string, number>();
  const nextUnitsHits = new Map<string, number>();

  // Momentum 60 kỳ gần nhất làm tie-breaker thống kê (tránh thiên lệch số nhỏ 00, 01...)
  const recentLo60 = new Map<string, number>();
  const recentDe60 = new Map<string, number>();
  const recentStart = Math.max(0, orderedHistory.length - 60);

  for (let i = 0; i < orderedHistory.length; i++) {
    const draw = orderedHistory[i];
    if (i >= recentStart) {
      const uniq = new Set(draw.results.map((r) => r.last2Digits));
      for (const num of uniq) {
        recentLo60.set(num, (recentLo60.get(num) ?? 0) + 1);
      }
      const dbCur = getPrizeValue(draw, 'DB');
      if (dbCur && dbCur.length >= 2) {
        const de2 = dbCur.slice(-2);
        recentDe60.set(de2, (recentDe60.get(de2) ?? 0) + 1);
      }
    }

    if (i >= orderedHistory.length - 1) continue;
    const dbCur = getPrizeValue(draw, 'DB');
    if (!dbCur || dbCur.length < 2) continue;
    const curDe2 = dbCur.slice(-2);

    const nextDraw = orderedHistory[i + 1];
    const dbNext = getPrizeValue(nextDraw, 'DB');
    const nextDe = dbNext && dbNext.length >= 2 ? dbNext.slice(-2) : null;

    if (nextDe) {
      if (curDe2[0] === curTens) {
        tensOccurrences++;
        nextTensHits.set(nextDe[0], (nextTensHits.get(nextDe[0]) ?? 0) + 1);
      }
      if (curDe2[1] === curUnits) {
        unitsOccurrences++;
        nextUnitsHits.set(nextDe[1], (nextUnitsHits.get(nextDe[1]) ?? 0) + 1);
      }
    }

    if (curDe2 !== currentState) continue;

    stateOccurrences++;
    // Tập Lô duy nhất ở kỳ kế tiếp (tránh đếm trùng nhiều nháy trong cùng 1 kỳ)
    const uniqueNextLo = new Set(nextDraw.results.map((r) => r.last2Digits));
    for (const num of uniqueNextLo) {
      nextLoHits.set(num, (nextLoHits.get(num) ?? 0) + 1);
    }

    if (nextDe) {
      nextDeHits.set(nextDe, (nextDeHits.get(nextDe) ?? 0) + 1);
    }
  }

  // 1. Bạc Nhớ Động Lô (Laplace alpha = 12 chống overfit khi mẫu ít)
  if (stateOccurrences >= 5) {
    const loPrior = 1 - Math.pow(0.99, 27);
    const loAlpha = 12;
    const loRanked = Array.from({ length: 100 }, (_, idx) => {
      const label = String(idx).padStart(2, '0');
      const hits = nextLoHits.get(label) ?? 0;
      const smoothedProb = (hits + loAlpha * loPrior) / (stateOccurrences + loAlpha);
      const mom = (recentLo60.get(label) ?? 0) / 60;
      const rankScore = smoothedProb + 0.015 * mom;
      return { label, hits, smoothedProb, rankScore };
    }).sort((a, b) => b.rankScore - a.rankScore || a.label.localeCompare(b.label));

    const topLo = loRanked.slice(0, 4);
    signals.push({
      ruleId: 'lo_markov_dynamic',
      ruleName: MARKOV_DYNAMIC_RULES_META[0].name,
      category: 'LO',
      triggered: true,
      frameDays: 1,
      candidates: topLo.map((x) => x.label),
      evidence: `Trong ${stateOccurrences} lần Đề về "${currentState}" ở quá khứ, top Lô kỳ sau (Laplace α=12): ${topLo
        .map((x) => `${x.label} (${x.hits}/${stateOccurrences}, ${(x.smoothedProb * 100).toFixed(1)}%)`)
        .join(', ')}.`,
    });
  }

  // 2. Bạc Nhớ Động Đề: Phân rã chữ số (chục × đơn vị, α=15) + trạng thái toàn phần (α=20) + đa dạng chữ số hàng chục
  if (tensOccurrences >= 10 && unitsOccurrences >= 10) {
    const digitAlpha = 15;
    const exactAlpha = 20;
    const dePool = Array.from({ length: 100 }, (_, idx) => {
      const label = String(idx).padStart(2, '0');
      const pTens = ((nextTensHits.get(label[0]) ?? 0) + digitAlpha * 0.1) / (tensOccurrences + digitAlpha);
      const pUnits = ((nextUnitsHits.get(label[1]) ?? 0) + digitAlpha * 0.1) / (unitsOccurrences + digitAlpha);
      const factorizedProb = pTens * pUnits;

      const exactHits = nextDeHits.get(label) ?? 0;
      const exactProb =
        stateOccurrences >= 5
          ? (exactHits + exactAlpha * 0.01) / (stateOccurrences + exactAlpha)
          : 0.01;

      const mom = label === currentState ? 0 : (recentDe60.get(label) ?? 0) / 60;
      const selfRepeatDamper = label === currentState ? 0.55 : 1.0;
      const blendedProb =
        (0.75 * factorizedProb + 0.25 * exactProb + 0.002 * mom) * selfRepeatDamper;
      return { label, exactHits, blendedProb };
    }).sort((a, b) => b.blendedProb - a.blendedProb || a.label.localeCompare(b.label));

    // MMR nhẹ: tránh dồn cả 6 số vào cùng 1 đầu chục hoặc cùng 1 đuôi đơn vị
    const topDe: typeof dePool = [];
    const remaining = dePool.slice(0, 25);
    while (topDe.length < 6 && remaining.length > 0) {
      let bestIdx = 0;
      let bestAdj = -1;
      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i];
        let penalty = 1.0;
        for (const chosen of topDe) {
          if (chosen.label[0] === cand.label[0]) penalty *= 0.85;
          if (chosen.label[1] === cand.label[1]) penalty *= 0.85;
        }
        const adj = cand.blendedProb * penalty;
        if (adj > bestAdj) {
          bestAdj = adj;
          bestIdx = i;
        }
      }
      topDe.push(remaining.splice(bestIdx, 1)[0]);
    }

    signals.push({
      ruleId: 'de_markov_dynamic',
      ruleName: MARKOV_DYNAMIC_RULES_META[1].name,
      category: 'DE',
      triggered: true,
      frameDays: 3,
      candidates: topDe.map((x) => x.label),
      evidence: `Factorized Digit Markov sau Đề "${currentState}" (chục ${curTens}: ${tensOccurrences} mẫu, đơn vị ${curUnits}: ${unitsOccurrences} mẫu): ${topDe
        .map((x) => `${x.label} (${(x.blendedProb * 100).toFixed(2)}%)`)
        .join(', ')}.`,
    });
  }

  return signals;
}
