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
      'Tính trực tiếp ma trận chuyển trạng thái P(Lô_{t+1} = b | Đề_t = a) từ lịch sử quá khứ với Laplace smoothing, chọn top 4 số có xác suất thực nghiệm cao nhất.',
  },
  {
    id: 'de_markov_dynamic',
    name: 'Bạc Nhớ Động Đề (Empirical Markov bậc 1)',
    category: 'DE',
    defaultFrameDays: 3,
    description:
      'Tính trực tiếp xác suất chuyển tiếp Đề P(Đề_{t+1} = b | Đề_t = a) từ dữ liệu quá khứ với Laplace smoothing, chọn top 6 ứng viên Đề 2 số.',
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
  const signals: RuleSignal[] = [];

  // Đếm các cặp chuyển trạng thái (t -> t+1) trong toàn bộ lịch sử quá khứ có Đề_t === currentState
  let stateOccurrences = 0;
  const nextLoHits = new Map<string, number>();
  const nextDeHits = new Map<string, number>();

  for (let i = 0; i < orderedHistory.length - 1; i++) {
    const dbCur = getPrizeValue(orderedHistory[i], 'DB');
    if (!dbCur || dbCur.slice(-2) !== currentState) continue;

    stateOccurrences++;
    const nextDraw = orderedHistory[i + 1];

    // Tập Lô duy nhất ở kỳ kế tiếp (tránh đếm trùng nhiều nháy trong cùng 1 kỳ)
    const uniqueNextLo = new Set(nextDraw.results.map((r) => r.last2Digits));
    for (const num of uniqueNextLo) {
      nextLoHits.set(num, (nextLoHits.get(num) ?? 0) + 1);
    }

    const dbNext = getPrizeValue(nextDraw, 'DB');
    if (dbNext && dbNext.length >= 2) {
      const nextDe = dbNext.slice(-2);
      nextDeHits.set(nextDe, (nextDeHits.get(nextDe) ?? 0) + 1);
    }
  }

  if (stateOccurrences < 5) {
    return [];
  }

  // Laplace Smoothing: P_smooth(b | a) = (count + alpha_prior) / (N + 1)
  // Với Lô 27 giải, prior = 0.237657; với Đề, prior = 0.01
  const loPrior = 1 - Math.pow(0.99, 27);
  const loRanked = Array.from({ length: 100 }, (_, idx) => {
    const label = String(idx).padStart(2, '0');
    const hits = nextLoHits.get(label) ?? 0;
    const smoothedProb = (hits + 2 * loPrior) / (stateOccurrences + 2);
    return { label, hits, smoothedProb };
  }).sort((a, b) => b.smoothedProb - a.smoothedProb || a.label.localeCompare(b.label));

  const topLo = loRanked.slice(0, 4);
  signals.push({
    ruleId: 'lo_markov_dynamic',
    ruleName: MARKOV_DYNAMIC_RULES_META[0].name,
    category: 'LO',
    triggered: true,
    frameDays: 1,
    candidates: topLo.map((x) => x.label),
    evidence: `Trong ${stateOccurrences} lần Đề về "${currentState}" ở quá khứ, top Lô kỳ sau (Laplace smoothed): ${topLo
      .map((x) => `${x.label} (${x.hits}/${stateOccurrences}, ${(x.smoothedProb * 100).toFixed(1)}%)`)
      .join(', ')}.`,
  });

  const dePrior = 0.01;
  const deRanked = Array.from({ length: 100 }, (_, idx) => {
    const label = String(idx).padStart(2, '0');
    const hits = nextDeHits.get(label) ?? 0;
    const smoothedProb = (hits + 5 * dePrior) / (stateOccurrences + 5);
    return { label, hits, smoothedProb };
  }).sort((a, b) => b.smoothedProb - a.smoothedProb || a.label.localeCompare(b.label));

  const topDe = deRanked.slice(0, 6);
  signals.push({
    ruleId: 'de_markov_dynamic',
    ruleName: MARKOV_DYNAMIC_RULES_META[1].name,
    category: 'DE',
    triggered: true,
    frameDays: 3,
    candidates: topDe.map((x) => x.label),
    evidence: `Ma trận Markov Đề sau trạng thái "${currentState}" (${stateOccurrences} mẫu quá khứ): ${topDe
      .map((x) => `${x.label} (${x.hits}/${stateOccurrences})`)
      .join(', ')}.`,
  });

  return signals;
}
