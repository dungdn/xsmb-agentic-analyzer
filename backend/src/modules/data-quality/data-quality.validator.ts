import {
  MODERN_27_PRIZE_RULES,
  MODERN_TOTAL_PRIZES,
  PrizeCode,
} from '../../common/domain/xsmb-prizes';
import { DrawDateSchema } from '../../common/schemas/draw.schema';

export interface NormalizedDrawResultItem {
  prizeCode: PrizeCode;
  sequenceNo: number;
  resultValue: string;
  digitLength: number;
  last2Digits: string;
  last3Digits: string | null;
}

export interface QualityIssueCandidate {
  issueCode: string;
  severity: 'info' | 'warning' | 'error';
  details: Record<string, unknown>;
}

export interface DrawValidationResult {
  isValid: boolean;
  issues: QualityIssueCandidate[];
}

const RULE_BY_CODE = new Map(MODERN_27_PRIZE_RULES.map((r) => [r.code, r]));

export function validateNormalizedDraw(
  drawDate: string,
  results: NormalizedDrawResultItem[],
): DrawValidationResult {
  const issues: QualityIssueCandidate[] = [];

  if (!DrawDateSchema.safeParse(drawDate).success) {
    issues.push({
      issueCode: 'INVALID_DRAW_DATE',
      severity: 'error',
      details: { drawDate },
    });
  }

  if (results.length !== MODERN_TOTAL_PRIZES) {
    issues.push({
      issueCode: 'INVALID_TOTAL_PRIZE_COUNT',
      severity: 'error',
      details: { expected: MODERN_TOTAL_PRIZES, actual: results.length, drawDate },
    });
  }

  const counts = new Map<PrizeCode, number>();
  const seenKeys = new Set<string>();

  for (const item of results) {
    const key = `${item.prizeCode}:${item.sequenceNo}`;
    if (seenKeys.has(key)) {
      issues.push({
        issueCode: 'DUPLICATE_PRIZE_SEQUENCE',
        severity: 'error',
        details: { drawDate, prizeCode: item.prizeCode, sequenceNo: item.sequenceNo },
      });
    }
    seenKeys.add(key);

    counts.set(item.prizeCode, (counts.get(item.prizeCode) ?? 0) + 1);

    const rule = RULE_BY_CODE.get(item.prizeCode);
    if (!rule) {
      issues.push({
        issueCode: 'UNKNOWN_PRIZE_CODE',
        severity: 'error',
        details: { drawDate, prizeCode: item.prizeCode },
      });
      continue;
    }

    if (!/^\d+$/.test(item.resultValue) || item.resultValue.length !== rule.digitLength) {
      issues.push({
        issueCode: 'INVALID_RESULT_FORMAT',
        severity: 'error',
        details: {
          drawDate,
          prizeCode: item.prizeCode,
          sequenceNo: item.sequenceNo,
          expectedLength: rule.digitLength,
          actualValue: item.resultValue,
        },
      });
    }
  }

  for (const rule of MODERN_27_PRIZE_RULES) {
    const actualCount = counts.get(rule.code) ?? 0;
    if (actualCount !== rule.expectedCount) {
      issues.push({
        issueCode: 'INVALID_PRIZE_TIER_COUNT',
        severity: 'error',
        details: {
          drawDate,
          prizeCode: rule.code,
          expectedCount: rule.expectedCount,
          actualCount,
        },
      });
    }
  }

  const hasError = issues.some((i) => i.severity === 'error');
  return { isValid: !hasError, issues };
}
