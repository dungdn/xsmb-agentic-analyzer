import { validateNormalizedDraw } from './data-quality.validator';

describe('DataQualityValidator', () => {
  it('rejects incomplete draw with fewer than 27 prizes', () => {
    const result = validateNormalizedDraw('2026-12-04', [
      {
        prizeCode: 'DB',
        sequenceNo: 1,
        resultValue: '00125',
        digitLength: 5,
        last2Digits: '25',
        last3Digits: '125',
      },
    ]);

    expect(result.isValid).toBe(false);
    expect(result.issues.some((i) => i.issueCode === 'INVALID_TOTAL_PRIZE_COUNT')).toBe(true);
  });

  it('flags invalid digit length and duplicate prize sequence', () => {
    const result = validateNormalizedDraw('2026-12-04', [
      {
        prizeCode: 'DB',
        sequenceNo: 1,
        resultValue: '123', // thiếu độ dài 5 chữ số
        digitLength: 3,
        last2Digits: '23',
        last3Digits: '123',
      },
      {
        prizeCode: 'DB',
        sequenceNo: 1, // trùng sequenceNo
        resultValue: '00125',
        digitLength: 5,
        last2Digits: '25',
        last3Digits: '125',
      },
    ]);

    expect(result.isValid).toBe(false);
    expect(result.issues.some((i) => i.issueCode === 'INVALID_RESULT_FORMAT')).toBe(true);
    expect(result.issues.some((i) => i.issueCode === 'DUPLICATE_PRIZE_SEQUENCE')).toBe(true);
  });
});
