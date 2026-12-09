export const PRIZE_CODES = ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7'] as const;

export type PrizeCode = (typeof PRIZE_CODES)[number];

export interface PrizeTierRule {
  readonly code: PrizeCode;
  readonly expectedCount: number;
  readonly digitLength: number;
}

/**
 * Cấu trúc giải thưởng XSMB hiện đại: 27 giải mỗi kỳ quay.
 */
export const MODERN_27_PRIZE_RULES: readonly PrizeTierRule[] = [
  { code: 'DB', expectedCount: 1, digitLength: 5 },
  { code: 'G1', expectedCount: 1, digitLength: 5 },
  { code: 'G2', expectedCount: 2, digitLength: 5 },
  { code: 'G3', expectedCount: 6, digitLength: 5 },
  { code: 'G4', expectedCount: 4, digitLength: 4 },
  { code: 'G5', expectedCount: 6, digitLength: 4 },
  { code: 'G6', expectedCount: 3, digitLength: 3 },
  { code: 'G7', expectedCount: 4, digitLength: 2 },
] as const;

export const MODERN_TOTAL_PRIZES = 27;

export const XSMB_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function extractNormalizedDigits(resultValue: string): {
  digitLength: number;
  last2Digits: string;
  last3Digits: string | null;
} {
  const trimmed = resultValue.trim();
  if (!/^\d{2,6}$/.test(trimmed)) {
    throw new Error(`Invalid XSMB numeric result value: "${resultValue}"`);
  }

  return {
    digitLength: trimmed.length,
    last2Digits: trimmed.slice(-2),
    last3Digits: trimmed.length >= 3 ? trimmed.slice(-3) : null,
  };
}
