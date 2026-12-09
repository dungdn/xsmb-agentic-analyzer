import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PRIZE_CODES, PrizeCode } from '../../common/domain/xsmb-prizes';
import { DrawDateSchema, PrizeCodeSchema } from '../../common/schemas/draw.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  LABELS_00_TO_99,
  LABELS_0_TO_9,
  XSMB_ALL_27_AT_LEAST_ONCE_PROB,
  XSMB_SINGLE_PRIZE_PROB,
} from '../analytics/analytics.engine';
import { ResultsService } from '../results/results.service';
import { toUtcDate } from '../sources/sources.service';
import {
  runAutocorrelationAndLjungBox,
  runChiSquareUniformityTest,
  runMultiNumberBinomialScan,
  runWaldWolfowitzRunsTest,
  STAT_ENGINE_VERSION,
} from './math/statistical-tests.engine';

export const UniformityTestSchema = z.object({
  fromDate: DrawDateSchema,
  toDate: DrawDateSchema,
  prizeCodes: z.array(PrizeCodeSchema).min(1).optional().default(['DB']),
  mode: z.enum(['last2', 'last_digit']).optional().default('last2'),
  alpha: z.number().gt(0).lt(0.5).optional().default(0.05),
});

export const RunsTestSchema = z.object({
  fromDate: DrawDateSchema,
  toDate: DrawDateSchema,
  dichotomy: z.enum(['even_odd', 'high_low_50']).optional().default('even_odd'),
  alpha: z.number().gt(0).lt(0.5).optional().default(0.05),
});

export const AutocorrelationTestSchema = z.object({
  fromDate: DrawDateSchema,
  toDate: DrawDateSchema,
  maxLag: z.number().int().min(1).max(30).optional().default(10),
  alpha: z.number().gt(0).lt(0.5).optional().default(0.05),
});

export const MultiNumberScanSchema = z.object({
  fromDate: DrawDateSchema,
  toDate: DrawDateSchema,
  scope: z.enum(['DB_ONLY', 'ALL_27_PRIZES']).optional().default('DB_ONLY'),
  alpha: z.number().gt(0).lt(0.5).optional().default(0.05),
});

@Injectable()
export class StatisticalTestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resultsService: ResultsService,
  ) {}

  async runUniformityChiSquare(rawInput: unknown) {
    const parsed = UniformityTestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { fromDate, toDate, prizeCodes, mode, alpha } = parsed.data;
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate không được lớn hơn toDate');
    }

    const snapshot = await this.resultsService.buildDatasetSnapshot({
      fromDate,
      toDate,
      prizeCodes,
    });

    const rows = await this.prisma.drawResult.findMany({
      where: {
        prizeCode: { in: prizeCodes },
        draw: {
          drawDate: { gte: toUtcDate(fromDate), lte: toUtcDate(toDate) },
          status: { in: ['verified', 'corrected'] },
        },
      },
      select: { last2Digits: true },
    });

    const labels = mode === 'last_digit' ? LABELS_0_TO_9 : LABELS_00_TO_99;
    const countMap = new Map<string, number>(labels.map((l) => [l, 0]));
    for (const r of rows) {
      const key = mode === 'last_digit' ? r.last2Digits.slice(-1) : r.last2Digits;
      if (countMap.has(key)) {
        countMap.set(key, (countMap.get(key) ?? 0) + 1);
      }
    }

    const observedCounts = labels.map((l) => countMap.get(l) ?? 0);
    const result = runChiSquareUniformityTest(observedCounts, alpha);

    const limitations = [
      ...result.warnings,
      'p-value KHÔNG phải là xác suất giả thuyết H0 đúng; p >= alpha chỉ có nghĩa chưa đủ bằng chứng bác bỏ H0 trên mẫu hiện tại.',
      'Kết quả kiểm định tính đồng đều trên lịch sử không mang lại thông tin dự đoán cho kỳ quay tiếp theo.',
    ];

    const analysisRunId = await this.persistTestRun({
      analysisType: result.testName,
      datasetSnapshot: snapshot,
      parameters: { fromDate, toDate, prizeCodes, mode, alpha },
      resultPayload: result,
      summary: result.interpretation,
      limitations,
    });

    return { analysisRunId, datasetSnapshot: snapshot, result, limitations };
  }

  async runRunsTest(rawInput: unknown) {
    const parsed = RunsTestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { fromDate, toDate, dichotomy, alpha } = parsed.data;
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate không được lớn hơn toDate');
    }

    const snapshot = await this.resultsService.buildDatasetSnapshot({
      fromDate,
      toDate,
      prizeCodes: ['DB'],
    });

    const draws = await this.prisma.draw.findMany({
      where: {
        drawDate: { gte: toUtcDate(fromDate), lte: toUtcDate(toDate) },
        status: { in: ['verified', 'corrected'] },
      },
      orderBy: { drawDate: 'asc' },
      select: {
        results: {
          where: { prizeCode: 'DB' },
          select: { last2Digits: true },
        },
      },
    });

    const binarySequence: Array<0 | 1> = [];
    for (const d of draws) {
      if (d.results.length === 0) continue;
      const val = Number(d.results[0].last2Digits);
      if (dichotomy === 'even_odd') {
        binarySequence.push(val % 2 === 0 ? 1 : 0);
      } else {
        binarySequence.push(val >= 50 ? 1 : 0);
      }
    }

    const result = runWaldWolfowitzRunsTest(binarySequence, alpha);
    const limitations = [
      ...result.warnings,
      `Phép kiểm định chỉ đánh giá tính độc lập nhị phân theo tiêu chí "${dichotomy}" trên 2 số cuối Giải Đặc Biệt.`,
    ];

    const analysisRunId = await this.persistTestRun({
      analysisType: result.testName,
      datasetSnapshot: snapshot,
      parameters: { fromDate, toDate, dichotomy, alpha },
      resultPayload: result,
      summary: result.interpretation,
      limitations,
    });

    return { analysisRunId, datasetSnapshot: snapshot, result, limitations };
  }

  async runAutocorrelation(rawInput: unknown) {
    const parsed = AutocorrelationTestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { fromDate, toDate, maxLag, alpha } = parsed.data;
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate không được lớn hơn toDate');
    }

    const snapshot = await this.resultsService.buildDatasetSnapshot({
      fromDate,
      toDate,
      prizeCodes: ['DB'],
    });

    const draws = await this.prisma.draw.findMany({
      where: {
        drawDate: { gte: toUtcDate(fromDate), lte: toUtcDate(toDate) },
        status: { in: ['verified', 'corrected'] },
      },
      orderBy: { drawDate: 'asc' },
      select: {
        results: {
          where: { prizeCode: 'DB' },
          select: { last2Digits: true },
        },
      },
    });

    const series = draws
      .filter((d) => d.results.length > 0)
      .map((d) => Number(d.results[0].last2Digits));

    const result = runAutocorrelationAndLjungBox(series, maxLag, alpha);
    const limitations = [
      ...result.warnings,
      'Tự tương quan tuyến tính (ACF/Ljung–Box) không phát hiện được các quan hệ phi tuyến nếu có; đồng thời một độ trễ đơn lẻ vượt dải Bartlett 95% có thể xảy ra hoàn toàn do ngẫu nhiên khi kiểm tra nhiều độ trễ.',
    ];

    const analysisRunId = await this.persistTestRun({
      analysisType: result.testName,
      datasetSnapshot: snapshot,
      parameters: { fromDate, toDate, maxLag, alpha },
      resultPayload: result,
      summary: result.interpretation,
      limitations,
    });

    return { analysisRunId, datasetSnapshot: snapshot, result, limitations };
  }

  async runMultiNumberScan(rawInput: unknown) {
    const parsed = MultiNumberScanSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { fromDate, toDate, scope, alpha } = parsed.data;
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate không được lớn hơn toDate');
    }

    const prizeCodes: PrizeCode[] = scope === 'DB_ONLY' ? ['DB'] : [...PRIZE_CODES];
    const snapshot = await this.resultsService.buildDatasetSnapshot({
      fromDate,
      toDate,
      prizeCodes,
    });

    // Đếm số KỲ QUAY mà mỗi bộ số 00-99 xuất hiện ít nhất 1 lần (tránh nhầm xác suất 27% vs 1 - 0.99^27)
    const draws = await this.prisma.draw.findMany({
      where: {
        drawDate: { gte: toUtcDate(fromDate), lte: toUtcDate(toDate) },
        status: { in: ['verified', 'corrected'] },
      },
      select: {
        results: {
          where: { prizeCode: { in: prizeCodes } },
          select: { last2Digits: true },
        },
      },
    });

    const hitCounts = new Map<string, number>(LABELS_00_TO_99.map((l) => [l, 0]));
    for (const d of draws) {
      const uniqueInDraw = new Set(d.results.map((r) => r.last2Digits));
      for (const num of uniqueInDraw) {
        if (hitCounts.has(num)) {
          hitCounts.set(num, (hitCounts.get(num) ?? 0) + 1);
        }
      }
    }

    const expectedProb =
      scope === 'DB_ONLY' ? XSMB_SINGLE_PRIZE_PROB : XSMB_ALL_27_AT_LEAST_ONCE_PROB;

    const entries = LABELS_00_TO_99.map((label) => ({
      label,
      count: hitCounts.get(label) ?? 0,
    }));

    const result = runMultiNumberBinomialScan(entries, draws.length, expectedProb, alpha);
    const limitations = [
      ...result.warnings,
      'Bắt buộc áp dụng hiệu chỉnh đa kiểm định Benjamini–Hochberg (FDR) / Bonferroni khi kiểm định đồng thời 100 bộ số (ADR-009) để tránh ngụy biện Data Snooping.',
      'Ngay cả khi một bộ số có raw p < 0.05 trong quá khứ, điều đó không tạo ra lợi thế xác suất cho các kỳ mở thưởng tương lai.',
    ];

    const analysisRunId = await this.persistTestRun({
      analysisType: result.testName,
      datasetSnapshot: snapshot,
      parameters: { fromDate, toDate, scope, alpha },
      resultPayload: result,
      summary: result.interpretation,
      limitations,
    });

    return { analysisRunId, datasetSnapshot: snapshot, result, limitations };
  }

  private async persistTestRun(input: {
    analysisType: string;
    datasetSnapshot: unknown;
    parameters: Record<string, unknown>;
    resultPayload: unknown;
    summary: string;
    limitations: string[];
  }): Promise<string> {
    const run = await this.prisma.analysisRun.create({
      data: {
        analysisType: input.analysisType,
        datasetSnapshot: input.datasetSnapshot as Prisma.InputJsonValue,
        parameters: input.parameters as Prisma.InputJsonValue,
        algorithmVersion: STAT_ENGINE_VERSION,
        status: 'succeeded',
        completedAt: new Date(),
        results: {
          create: {
            resultPayload: input.resultPayload as Prisma.InputJsonValue,
            summary: input.summary,
            limitations: input.limitations as Prisma.InputJsonValue,
          },
        },
      },
    });
    return run.id;
  }
}
