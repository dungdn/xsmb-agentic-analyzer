export type HeuristicCategory = 'LO' | 'DE' | 'DE_3_CANG';

export interface DrawPrizeItem {
  prizeCode: string;
  sequenceNo: number;
  resultValue: string;
  last2Digits: string;
  last3Digits: string | null;
}

export interface DrawSnapshotForRules {
  drawDate: string; // YYYY-MM-DD
  results: DrawPrizeItem[];
}

export interface HeuristicRuleMeta {
  id: string;
  name: string;
  category: HeuristicCategory;
  defaultFrameDays: number;
  description: string;
}

export interface RuleSignal {
  ruleId: string;
  ruleName: string;
  category: HeuristicCategory;
  triggered: boolean;
  frameDays: number;
  candidates: string[]; // 2 chữ số cho LO/DE, 3 chữ số cho DE_3_CANG
  evidence: string;
  /** Dành riêng cho nhóm DE_3_CANG: danh sách chữ số càng (0-9) được đề xuất */
  cangDigits?: string[];
}

export interface RankedCandidate {
  number: string;
  confluenceCount: number;
  weightedScore: number;
  matchedRules: string[];
  currentGapDraws?: number | null;
  isLoGanWarning?: boolean;
  /** Số kỳ trong khung [startDate..endDate] mà số này được các cầu gợi ý */
  activeDaysCount?: number;
  /** Số lần số này đã về thực tế trong chính khung [startDate..endDate] */
  windowHits?: number;
}

export function getReversePair(twoDigits: string): string[] {
  const rev = twoDigits[1] + twoDigits[0];
  return rev === twoDigits ? [twoDigits] : [twoDigits, rev];
}

export function dedupeSorted(items: string[]): string[] {
  return Array.from(new Set(items)).sort();
}

export function getPrizeValue(draw: DrawSnapshotForRules, prizeCode: string, seq = 1): string | null {
  const found = draw.results.find((r) => r.prizeCode === prizeCode && r.sequenceNo === seq);
  return found ? found.resultValue : null;
}

export function getPrizeGroup(draw: DrawSnapshotForRules, prizeCode: string): string[] {
  return draw.results
    .filter((r) => r.prizeCode === prizeCode)
    .sort((a, b) => a.sequenceNo - b.sequenceNo)
    .map((r) => r.resultValue);
}

/**
 * Thứ trong tuần theo chuẩn JS UTC (0=CN, 1=T2, 2=T3, 3=T4, 4=T5, 5=T6, 6=T7)
 */
export function getUtcDayOfWeek(drawDate: string): number {
  return new Date(`${drawDate}T00:00:00.000Z`).getUTCDay();
}
