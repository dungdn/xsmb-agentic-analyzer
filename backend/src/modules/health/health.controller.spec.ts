import { extractNormalizedDigits } from '../../common/domain/xsmb-prizes';
import { DrawDateSchema } from '../../common/schemas/draw.schema';
import { HealthController } from './health.controller';

describe('HealthController & XSMB Domain Rules', () => {
  it('returns healthy status with XSMB domain metadata', () => {
    const controller = new HealthController();
    const res = controller.check();

    expect(res.status).toBe('ok');
    expect(res.timezone).toBe('Asia/Ho_Chi_Minh');
    expect(res.expectedPrizesPerDraw).toBe(27);
  });

  it('preserves leading zeros when extracting normalized digits', () => {
    expect(extractNormalizedDigits('00005')).toEqual({
      digitLength: 5,
      last2Digits: '05',
      last3Digits: '005',
    });

    expect(extractNormalizedDigits('00')).toEqual({
      digitLength: 2,
      last2Digits: '00',
      last3Digits: null,
    });
  });

  it('validates YYYY-MM-DD draw date format strictly', () => {
    expect(DrawDateSchema.safeParse('2026-12-05').success).toBe(true);
    expect(DrawDateSchema.safeParse('05-12-2026').success).toBe(false);
  });
});
