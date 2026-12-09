import { z } from 'zod';
import { PRIZE_CODES } from '../domain/xsmb-prizes';

/**
 * Chuỗi ngày mở thưởng theo lịch Asia/Ho_Chi_Minh, định dạng YYYY-MM-DD.
 */
export const DrawDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'drawDate phải đúng định dạng YYYY-MM-DD');

export const PrizeCodeSchema = z.enum(PRIZE_CODES);

export const DrawResultInputSchema = z.object({
  prizeCode: PrizeCodeSchema,
  sequenceNo: z.number().int().positive(),
  resultValue: z
    .string()
    .regex(/^\d{2,6}$/, 'resultValue phải là chuỗi chữ số giữ nguyên leading zero'),
});

export const DatasetSnapshotSchema = z.object({
  fromDate: DrawDateSchema,
  toDate: DrawDateSchema,
  prizeCodes: z.array(PrizeCodeSchema).min(1),
  drawCount: z.number().int().nonnegative(),
  resultCount: z.number().int().nonnegative(),
  includeDrafts: z.boolean().default(false),
  dataChecksum: z.string().min(8),
});

export type DrawDate = z.infer<typeof DrawDateSchema>;
export type DrawResultInput = z.infer<typeof DrawResultInputSchema>;
export type DatasetSnapshot = z.infer<typeof DatasetSnapshotSchema>;
