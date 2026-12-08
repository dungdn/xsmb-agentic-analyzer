import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PRIZE_CODES, PrizeCode } from '../../common/domain/xsmb-prizes';
import { DrawDateSchema, PrizeCodeSchema } from '../../common/schemas/draw.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ResultsService } from '../results/results.service';
import { formatUtcDate, toUtcDate } from '../sources/sources.service';
import {
  ANALYTICS_ENGINE_VERSION,
  computeFrequencyDistribution,
  computeInterArrivalGaps,
  computeRollingWindowSummary,
  LABELS_00_TO_99,
  LABELS_0_TO_9,
} from './analytics.engine';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resultsService: ResultsService,
  ) {}

  async listAnalysisRuns(limit = 20) {
    const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 100);
    return this.prisma.analysisRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: safeLimit,
      include: {
        results: {
          select: { id: true, summary: true, limitations: true },
        },
      },
    });
  }

  async runFrequencyAnalysis(params: {
    fromDate: string;
    toDate: string;
    prizeCodes?: PrizeCode[];
    mode?: 'last2' | 'last_digit';
    persist?: boolean;
  }) {
    this.validateDateRange(params.fromDate, params.toDate);
    const prizeCodes: PrizeCode[] =
      params.prizeCodes && params.prizeCodes.length > 0 ? params.prizeCodes : ['DB'];
    const mode = params.mode ?? 'last2';

    const snapshot = await this.resultsService.buildDatasetSnapshot({
      fromDate: params.fromDate,
      toDate: params.toDate,
      prizeCodes,
    });

    const rows = await this.prisma.drawResult.findMany({
      where: {
        prizeCode: { in: prizeCodes },
        draw: {
          drawDate: { gte: toUtcDate(params.fromDate), lte: toUtcDate(params.toDate) },
          status: { in: ['verified', 'corrected'] },
        },
      },
      select: { last2Digits: true },
    });

    const values =
      mode === 'last_digit' ? rows.map((r) => r.last2Digits.slice(-1)) : rows.map((r) => r.last2Digits);
    const domain = mode === 'last_digit' ? LABELS_0_TO_9 : LABELS_00_TO_99;

    const result = computeFrequencyDistribution(values, domain);
    const limitations = [
      'Thống kê mô tả chỉ phản ánh tần suất quá khứ trong phạm vi dataset_snapshot, không hàm ý xác suất cho kỳ mở thưởng tương lai.',
      ...(prizeCodes.length > 1
        ? [
            'Khi gộp nhiều giải trong cùng một kỳ quay, cần lưu ý số lượng quan sát là tổng lượt xuất hiện qua các giải, không đồng nhất với xác suất xuất hiện trên mỗi kỳ quay.',
          ]
        : []),
    ];

    const summary = `Phân tích tần suất (${mode === 'last_digit' ? 'chữ số cuối 0-9' : '2 số cuối 00-99'}) trên ${snapshot.drawCount} kỳ quay (${params.fromDate} → ${params.toDate}, giải: ${prizeCodes.join(', ')}), tổng N = ${result.totalObservations} quan sát.`;

    const analysisRunId =
      params.persist !== false
        ? await this.persistAnalysisRun({
            analysisType: `frequency_distribution_${mode}`,
            datasetSnapshot: snapshot,
            parameters: { fromDate: params.fromDate, toDate: params.toDate, prizeCodes, mode },
            algorithmVersion: ANALYTICS_ENGINE_VERSION,
            resultPayload: result,
            summary,
            limitations,
          })
        : null;

    return { analysisRunId, datasetSnapshot: snapshot, summary, limitations, result };
  }

  async runInterArrivalGapAnalysis(params: {
    fromDate: string;
    toDate: string;
    targetNumber: string;
    scope?: 'DB_ONLY' | 'ALL_27_PRIZES';
    persist?: boolean;
  }) {
    this.validateDateRange(params.fromDate, params.toDate);
    if (!/^\d{2}$/.test(params.targetNumber)) {
      throw new BadRequestException('targetNumber phải gồm đúng 2 chữ số (00-99)');
    }
    const scope = params.scope ?? 'ALL_27_PRIZES';
    const prizeCodes: PrizeCode[] = scope === 'DB_ONLY' ? ['DB'] : [...PRIZE_CODES];

    const snapshot = await this.resultsService.buildDatasetSnapshot({
      fromDate: params.fromDate,
      toDate: params.toDate,
      prizeCodes,
    });

    const draws = await this.prisma.draw.findMany({
      where: {
        drawDate: { gte: toUtcDate(params.fromDate), lte: toUtcDate(params.toDate) },
        status: { in: ['verified', 'corrected'] },
      },
      orderBy: { drawDate: 'asc' },
      select: {
        drawDate: true,
        results: {
          where: {
            prizeCode: { in: prizeCodes },
            last2Digits: params.targetNumber,
          },
          select: { id: true },
        },
      },
    });

    const orderedDrawDates = draws.map((d) => formatUtcDate(d.drawDate));
    const hitDates = new Set(
      draws.filter((d) => d.results.length > 0).map((d) => formatUtcDate(d.drawDate)),
    );

    const result = computeInterArrivalGaps({
      targetNumber: params.targetNumber,
      scope,
      orderedDrawDates,
      hitDates,
    });

    const limitations = [
      result.gamblersFallacyWarning,
      'Khoảng cách được tính theo số kỳ mở thưởng thực tế có trong cơ sở dữ liệu (không tính các ngày nghỉ lễ/Tết).',
    ];
    const summary = `Phân tích khoảng cách xuất hiện cho số "${params.targetNumber}" (${scope}) từ ${params.fromDate} đến ${params.toDate}: xuất hiện ${result.hitDrawCount}/${result.totalDrawsAnalyzed} kỳ (${(result.empiricalDrawHitRate * 100).toFixed(2)}% vs lý thuyết ${(result.theoreticalDrawHitRate * 100).toFixed(2)}%).`;

    const analysisRunId =
      params.persist !== false
        ? await this.persistAnalysisRun({
            analysisType: 'inter_arrival_gap_analysis',
            datasetSnapshot: snapshot,
            parameters: {
              fromDate: params.fromDate,
              toDate: params.toDate,
              targetNumber: params.targetNumber,
              scope,
            },
            algorithmVersion: ANALYTICS_ENGINE_VERSION,
            resultPayload: result,
            summary,
            limitations,
          })
        : null;

    return { analysisRunId, datasetSnapshot: snapshot, summary, limitations, result };
  }

  async runRollingSummary(params: {
    fromDate: string;
    toDate: string;
    windowSize?: number;
    step?: number;
  }) {
    this.validateDateRange(params.fromDate, params.toDate);
    const windowSize = Math.min(Math.max(5, Number(params.windowSize) || 30), 365);
    const step = Math.min(Math.max(1, Number(params.step) || 7), 90);

    const snapshot = await this.resultsService.buildDatasetSnapshot({
      fromDate: params.fromDate,
      toDate: params.toDate,
      prizeCodes: ['DB'],
    });

    const draws = await this.prisma.draw.findMany({
      where: {
        drawDate: { gte: toUtcDate(params.fromDate), lte: toUtcDate(params.toDate) },
        status: { in: ['verified', 'corrected'] },
      },
      orderBy: { drawDate: 'asc' },
      select: {
        drawDate: true,
        results: {
          where: { prizeCode: 'DB' },
          select: { last2Digits: true },
        },
      },
    });

    const orderedEntries = draws
      .filter((d) => d.results.length > 0)
      .map((d) => ({
        drawDate: formatUtcDate(d.drawDate),
        value: Number(d.results[0].last2Digits),
      }));

    const points = computeRollingWindowSummary(orderedEntries, windowSize, step);

    return {
      datasetSnapshot: snapshot,
      algorithmVersion: ANALYTICS_ENGINE_VERSION,
      windowSize,
      step,
      theoreticalMean: 49.5,
      theoreticalEvenRate: 0.5,
      theoreticalHighHalfRate: 0.5,
      pointsCount: points.length,
      points,
    };
  }

  parsePrizeCodesParam(prizeCodesRaw?: string): PrizeCode[] | undefined {
    if (!prizeCodesRaw) return undefined;
    const parts = prizeCodesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const out: PrizeCode[] = [];
    for (const p of parts) {
      const parsed = PrizeCodeSchema.safeParse(p);
      if (!parsed.success) {
        throw new BadRequestException(`prizeCode không hợp lệ: ${p}`);
      }
      out.push(parsed.data);
    }
    return out;
  }

  private validateDateRange(fromDate: string, toDate: string) {
    if (!DrawDateSchema.safeParse(fromDate).success || !DrawDateSchema.safeParse(toDate).success) {
      throw new BadRequestException('fromDate và toDate phải đúng định dạng YYYY-MM-DD');
    }
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate không được lớn hơn toDate');
    }
  }

  private async persistAnalysisRun(input: {
    analysisType: string;
    datasetSnapshot: unknown;
    parameters: Record<string, unknown>;
    algorithmVersion: string;
    resultPayload: unknown;
    summary: string;
    limitations: string[];
  }): Promise<string> {
    const run = await this.prisma.analysisRun.create({
      data: {
        analysisType: input.analysisType,
        datasetSnapshot: input.datasetSnapshot as Prisma.InputJsonValue,
        parameters: input.parameters as Prisma.InputJsonValue,
        algorithmVersion: input.algorithmVersion,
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
