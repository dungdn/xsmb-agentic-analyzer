import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { DrawDateSchema } from '../../common/schemas/draw.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ResultsService } from '../results/results.service';
import { formatUtcDate, toUtcDate } from '../sources/sources.service';
import {
  ALL_HEURISTIC_RULES,
  buildRangeAggregatedSuggestions,
  computeDualWindowZScoreWeights,
  HEURISTICS_ENGINE_VERSION,
  runEnsembleTopKBacktest,
  runWalkForwardBacktest,
  theoreticalFrameHitProbability,
} from './backtest.engine';
import {
  binomialConfidenceInterval,
  exactBinomialTwoSidedPValue,
} from '../statistical-tests/math/exact-tests';
import { DrawSnapshotForRules } from './rules/heuristic.types';

export const BacktestRequestSchema = z.object({
  fromDate: DrawDateSchema,
  toDate: DrawDateSchema,
  frameDays: z.number().int().min(1).max(5).optional(),
  ruleIds: z.array(z.string()).optional(),
  alpha: z.number().gt(0).lt(0.5).optional().default(0.05),
});

export const EnsembleBacktestRequestSchema = z.object({
  toDate: DrawDateSchema.optional(),
  evalDraws: z.number().int().min(30).max(7000).optional().default(200),
  excludeWeakRules: z.boolean().optional().default(false),
});

@Injectable()
export class HeuristicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resultsService: ResultsService,
  ) {}

  isEnabled(): boolean {
    return process.env.ENABLE_LOCAL_HEURISTICS === 'true';
  }

  private assertEnabled(): void {
    if (!this.isEnabled()) {
      throw new ForbiddenException(
        'Chế độ Local Heuristics đang tắt. Đặt ENABLE_LOCAL_HEURISTICS=true trong backend/.env để sử dụng ở môi trường nghiên cứu local.',
      );
    }
  }

  listRules() {
    this.assertEnabled();
    return {
      algorithmVersion: HEURISTICS_ENGINE_VERSION,
      count: ALL_HEURISTIC_RULES.length,
      rules: ALL_HEURISTIC_RULES,
    };
  }

  async getSuggestions(
    asOfDate?: string,
    options?: { startDate?: string; endDate?: string; excludeWeakRules?: boolean },
  ) {
    this.assertEnabled();
    const resolvedEndDate = options?.endDate ?? asOfDate;
    const resolvedStartDate = options?.startDate ?? resolvedEndDate;

    if (resolvedEndDate && !DrawDateSchema.safeParse(resolvedEndDate).success) {
      throw new BadRequestException('endDate / asOfDate phải đúng định dạng YYYY-MM-DD');
    }
    if (resolvedStartDate && !DrawDateSchema.safeParse(resolvedStartDate).success) {
      throw new BadRequestException('startDate phải đúng định dạng YYYY-MM-DD');
    }
    if (resolvedStartDate && resolvedEndDate) {
      if (resolvedStartDate > resolvedEndDate) {
        throw new BadRequestException('startDate không được lớn hơn endDate');
      }
      const diffDays =
        Math.round(
          (toUtcDate(resolvedEndDate).getTime() - toUtcDate(resolvedStartDate).getTime()) /
            (24 * 3600 * 1000),
        ) + 1;
      if (diffDays > 60) {
        throw new BadRequestException(
          'Khoảng ngày tổng hợp gợi ý tối đa 60 ngày để đảm bảo hiệu năng và độ sát nhịp cầu.',
        );
      }
    }

    const excludeWeakRules = options?.excludeWeakRules ?? false;

    // Lấy tối đa 1.500 kỳ gần nhất tính đến endDate:
    // - Toàn bộ cửa sổ phục vụ Bạc Nhớ Động Markov (không rò rỉ tương lai)
    // - 365 kỳ gần nhất tính Dual-Window Z-Score Weight cho từng cầu
    // - 40 kỳ gần nhất tính Lô gan
    const draws = await this.prisma.draw.findMany({
      where: {
        ...(resolvedEndDate ? { drawDate: { lte: toUtcDate(resolvedEndDate) } } : {}),
        status: { in: ['verified', 'corrected'] },
      },
      orderBy: { drawDate: 'desc' },
      take: 1500,
      include: {
        results: {
          orderBy: [{ prizeCode: 'asc' }, { sequenceNo: 'asc' }],
          select: {
            prizeCode: true,
            sequenceNo: true,
            resultValue: true,
            last2Digits: true,
            last3Digits: true,
          },
        },
      },
    });

    if (draws.length === 0) {
      throw new BadRequestException('Không tìm thấy kỳ quay phù hợp để tổng hợp gợi ý.');
    }

    const orderedAsc: DrawSnapshotForRules[] = [...draws].reverse().map((d) => ({
      drawDate: formatUtcDate(d.drawDate),
      results: d.results,
    }));

    // Tính số kỳ chưa về hiện tại (current gap) cho từng số 00-99 trong 40 kỳ gần nhất
    const recent40 = orderedAsc.slice(-40);
    const currentGapMap = new Map<string, number>();
    for (let num = 0; num < 100; num++) {
      const label = String(num).padStart(2, '0');
      let gap = recent40.length;
      for (let i = recent40.length - 1; i >= 0; i--) {
        if (recent40[i].results.some((r) => r.last2Digits === label)) {
          gap = recent40.length - 1 - i;
          break;
        }
      }
      currentGapMap.set(label, gap);
    }

    // Tính tần suất 30 kỳ gần nhất (Lô) & 60 kỳ gần nhất (Đề) làm tie-breaker thống kê (chỉ dùng dữ liệu <= asOfDate)
    const recentLoFreqMap = new Map<string, number>();
    for (const d of orderedAsc.slice(-30)) {
      const uniq = new Set(d.results.map((r) => r.last2Digits));
      for (const num of uniq) {
        recentLoFreqMap.set(num, (recentLoFreqMap.get(num) ?? 0) + 1);
      }
    }
    const recentDeFreqMap = new Map<string, number>();
    for (const d of orderedAsc.slice(-60)) {
      const db = d.results.find((r) => r.prizeCode === 'DB');
      if (db?.last2Digits) {
        recentDeFreqMap.set(db.last2Digits, (recentDeFreqMap.get(db.last2Digits) ?? 0) + 1);
      }
    }

    // Tính trọng số Dual-Window Z-Score Shrinkage (60% dài hạn 365d + 40% ngắn hạn 60d, chỉ dùng dữ liệu <= asOfDate)
    const longWindow = orderedAsc.slice(-365);
    const shortWindow = orderedAsc.slice(-60);
    const longMetrics =
      longWindow.length >= 40 ? runWalkForwardBacktest({ orderedDraws: longWindow }) : [];
    const shortMetrics =
      shortWindow.length >= 25 ? runWalkForwardBacktest({ orderedDraws: shortWindow }) : [];
    const {
      weights: ruleLiftWeights,
      excludedRuleIds,
      diagnostics: ruleDiagnostics,
    } = computeDualWindowZScoreWeights({
      longMetrics,
      shortMetrics,
      excludeWeakRules,
    });

    const latestAvailableDate = orderedAsc[orderedAsc.length - 1].drawDate;
    const effectiveEndDate = resolvedEndDate ?? latestAvailableDate;
    const effectiveStartDate = resolvedStartDate ?? effectiveEndDate;

    const suggestions = buildRangeAggregatedSuggestions(
      orderedAsc,
      { startDate: effectiveStartDate, endDate: effectiveEndDate },
      {
        currentLoGapMap: currentGapMap,
        ruleLiftWeights,
        excludedRuleIds,
        ruleDiagnostics,
        excludeWeakRules,
        recentLoFreqMap,
        recentDeFreqMap,
      },
    );

    // Nếu đã có kỳ quay kế tiếp sau asOfDate trong DB, trả kèm kết quả thực tế để đối chiếu nhanh
    const latestAsOfUtc = toUtcDate(suggestions.asOfDate);
    const nextDraw = await this.prisma.draw.findFirst({
      where: {
        drawDate: { gt: latestAsOfUtc },
        status: { in: ['verified', 'corrected'] },
      },
      orderBy: { drawDate: 'asc' },
      include: {
        results: {
          select: { prizeCode: true, last2Digits: true, last3Digits: true },
        },
      },
    });

    let nextActualDraw: {
      drawDate: string;
      actualDe: string | null;
      actualDe3Cang: string | null;
      topDeHits: string[];
      topDe3CangHits: string[];
      topLoHits: string[];
    } | null = null;

    if (nextDraw) {
      const dbRes = nextDraw.results.find((r) => r.prizeCode === 'DB');
      const actualDe = dbRes?.last2Digits ?? null;
      const actualDe3Cang = dbRes?.last3Digits ?? null;
      const loSet = new Set(nextDraw.results.map((r) => r.last2Digits));

      const topDe = suggestions.deSuggestions.slice(0, 2).map((x) => x.number);
      const topDe3Cang = suggestions.de3CangSuggestions.slice(0, 2).map((x) => x.number);
      const nonGanLo = suggestions.loSuggestions.filter((x) => !x.isLoGanWarning);
      const topLo = (nonGanLo.length >= 3 ? nonGanLo : suggestions.loSuggestions)
        .slice(0, 3)
        .map((x) => x.number);

      nextActualDraw = {
        drawDate: formatUtcDate(nextDraw.drawDate),
        actualDe,
        actualDe3Cang,
        topDeHits: actualDe && topDe.includes(actualDe) ? [actualDe] : [],
        topDe3CangHits: actualDe3Cang && topDe3Cang.includes(actualDe3Cang) ? [actualDe3Cang] : [],
        topLoHits: topLo.filter((n) => loSet.has(n)),
      };
    }

    return {
      ...suggestions,
      nextActualDraw,
    };
  }

  async runBacktest(rawInput: unknown) {
    this.assertEnabled();
    const parsed = BacktestRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { fromDate, toDate, frameDays, ruleIds, alpha } = parsed.data;
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate không được lớn hơn toDate');
    }

    const snapshot = await this.resultsService.buildDatasetSnapshot({
      fromDate,
      toDate,
    });

    const draws = await this.prisma.draw.findMany({
      where: {
        drawDate: { gte: toUtcDate(fromDate), lte: toUtcDate(toDate) },
        status: { in: ['verified', 'corrected'] },
      },
      orderBy: { drawDate: 'asc' },
      select: {
        drawDate: true,
        results: {
          orderBy: [{ prizeCode: 'asc' }, { sequenceNo: 'asc' }],
          select: {
            prizeCode: true,
            sequenceNo: true,
            resultValue: true,
            last2Digits: true,
            last3Digits: true,
          },
        },
      },
    });

    const orderedDraws: DrawSnapshotForRules[] = draws.map((d) => ({
      drawDate: formatUtcDate(d.drawDate),
      results: d.results,
    }));

    const metrics = runWalkForwardBacktest({
      orderedDraws,
      frameDaysOverride: frameDays,
      ruleIds,
      alpha,
    });

    const summary = `Walk-Forward Backtest ${metrics.length} phương pháp soi cầu trên ${orderedDraws.length} kỳ (${fromDate} → ${toDate}).`;
    const limitations = [
      'Backtest walk-forward chỉ phản ánh hiệu suất lịch sử; không đảm bảo kết quả cho các kỳ mở thưởng tương lai.',
      `Khi đồng thời backtest ${ALL_HEURISTIC_RULES.length} quy tắc ở mức alpha = 0.05, xác suất có ít nhất 1 quy tắc vô tình vượt ngưỡng ngẫu nhiên (Multiple Testing) là khá cao.`,
    ];

    const run = await this.prisma.analysisRun.create({
      data: {
        analysisType: 'heuristic_walk_forward_backtest',
        datasetSnapshot: snapshot as unknown as Prisma.InputJsonValue,
        parameters: { fromDate, toDate, frameDays: frameDays ?? 'rule_default', ruleIds, alpha } as Prisma.InputJsonValue,
        algorithmVersion: HEURISTICS_ENGINE_VERSION,
        status: 'succeeded',
        completedAt: new Date(),
        results: {
          create: {
            resultPayload: metrics as unknown as Prisma.InputJsonValue,
            summary,
            limitations: limitations as Prisma.InputJsonValue,
          },
        },
      },
    });

    return {
      analysisRunId: run.id,
      datasetSnapshot: snapshot,
      algorithmVersion: HEURISTICS_ENGINE_VERSION,
      summary,
      limitations,
      metrics,
    };
  }

  /**
   * End-to-End Walk-Forward Backtest cho chính bộ số tổng hợp cuối cùng
   * (Top 3 Lô lọc gan, Top 2 Đề, Top 2 Đề 3 càng) — không look-ahead bias.
   */
  async runEnsembleBacktest(rawInput: unknown) {
    this.assertEnabled();
    const parsed = EnsembleBacktestRequestSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { toDate, evalDraws, excludeWeakRules } = parsed.data;

    // Tải đủ cửa sổ warm-up (evalDraws + 400 kỳ) để rolling 365d luôn đầy đủ ngay từ kỳ đầu tiên
    const takeCount = Math.min(8000, evalDraws + 400);
    const draws = await this.prisma.draw.findMany({
      where: {
        ...(toDate ? { drawDate: { lte: toUtcDate(toDate) } } : {}),
        status: { in: ['verified', 'corrected'] },
      },
      orderBy: { drawDate: 'desc' },
      take: takeCount,
      select: {
        drawDate: true,
        results: {
          orderBy: [{ prizeCode: 'asc' }, { sequenceNo: 'asc' }],
          select: {
            prizeCode: true,
            sequenceNo: true,
            resultValue: true,
            last2Digits: true,
            last3Digits: true,
          },
        },
      },
    });

    if (draws.length < 60) {
      throw new BadRequestException('Cần tối thiểu 60 kỳ quay để chạy End-to-End Ensemble Backtest.');
    }

    const orderedDraws: DrawSnapshotForRules[] = [...draws].reverse().map((d) => ({
      drawDate: formatUtcDate(d.drawDate),
      results: d.results,
    }));

    const result = runEnsembleTopKBacktest({
      orderedDraws,
      evalDrawsCount: evalDraws,
      excludeWeakRules,
    });

    return {
      ...result,
      summary: `End-to-End Top-K Walk-Forward Backtest trên ${result.evaluatedDraws} kỳ (${result.fromDate ?? '—'} → ${result.toDate ?? '—'}) • Lọc cầu âm (Z < -1): ${excludeWeakRules ? 'BẬT' : 'TẮT'}.`,
      disclaimer:
        'Đánh giá trực tiếp bộ Top 3 Lô (lọc gan), Top 2 Đề, Top 2 Ba càng hoàn toàn Out-of-Sample. Luôn đối chiếu với cột Ngẫu nhiên lý thuyết và p-value.',
    };
  }

  /**
   * Lưu snapshot gợi ý tham khảo (Top 2 Đề, Top 2 Đề 3 càng, Top 3 Lô lọc lô gan)
   * vào Forward-Testing Journal để đối soát Out-of-Sample khi kỳ quay tiếp theo về.
   */
  async createJournalSnapshot(
    asOfDate?: string,
    options?: { startDate?: string; endDate?: string; excludeWeakRules?: boolean },
  ) {
    this.assertEnabled();
    const suggestions = await this.getSuggestions(asOfDate, options);

    const topDe = suggestions.deSuggestions.slice(0, 2).map((x) => x.number);
    const topDe3Cang = suggestions.de3CangSuggestions.slice(0, 2).map((x) => x.number);
    const nonGanLo = suggestions.loSuggestions.filter((x) => !x.isLoGanWarning);
    const topLo = (nonGanLo.length >= 3 ? nonGanLo : suggestions.loSuggestions)
      .slice(0, 3)
      .map((x) => x.number);

    const created = await this.prisma.forwardTestEntry.create({
      data: {
        asOfDate: toUtcDate(suggestions.asOfDate),
        algorithmVersion: suggestions.algorithmVersion,
        topDe: topDe as unknown as Prisma.InputJsonValue,
        topDe3Cang: topDe3Cang as unknown as Prisma.InputJsonValue,
        topLo: topLo as unknown as Prisma.InputJsonValue,
        status: 'pending',
      },
    });

    // Nếu kỳ quay tiếp theo sau asOfDate đã có sẵn trong DB thì chấm điểm ngay
    await this.reconcileJournalEntries();

    const refreshed = await this.prisma.forwardTestEntry.findUniqueOrThrow({
      where: { id: created.id },
    });

    return this.formatJournalEntry(refreshed);
  }

  /**
   * Tự động đối soát tất cả các snapshot đang ở trạng thái "pending"
   * khi đã có kỳ quay thực tế kế tiếp (drawDate > asOfDate) trong PostgreSQL.
   */
  async reconcileJournalEntries() {
    this.assertEnabled();
    const pending = await this.prisma.forwardTestEntry.findMany({
      where: { status: 'pending' },
      orderBy: { asOfDate: 'asc' },
    });

    let evaluatedCount = 0;

    for (const entry of pending) {
      const nextDraw = await this.prisma.draw.findFirst({
        where: {
          drawDate: { gt: entry.asOfDate },
          status: { in: ['verified', 'corrected'] },
        },
        orderBy: { drawDate: 'asc' },
        include: {
          results: {
            select: { prizeCode: true, last2Digits: true, last3Digits: true },
          },
        },
      });

      if (!nextDraw) continue;

      const dbRes = nextDraw.results.find((r) => r.prizeCode === 'DB');
      const actualDe = dbRes?.last2Digits ?? null;
      const actualDe3Cang = dbRes?.last3Digits ?? null;
      const loSet = new Set(nextDraw.results.map((r) => r.last2Digits));

      const topDe = Array.isArray(entry.topDe) ? (entry.topDe as string[]) : [];
      const topDe3Cang = Array.isArray(entry.topDe3Cang) ? (entry.topDe3Cang as string[]) : [];
      const topLo = Array.isArray(entry.topLo) ? (entry.topLo as string[]) : [];

      const deHit = actualDe ? topDe.includes(actualDe) : false;
      const de3CangHit = actualDe3Cang ? topDe3Cang.includes(actualDe3Cang) : false;
      const loHitNumbers = topLo.filter((n) => loSet.has(n));

      await this.prisma.forwardTestEntry.update({
        where: { id: entry.id },
        data: {
          status: 'evaluated',
          evaluatedDrawDate: nextDraw.drawDate,
          actualDe,
          actualDe3Cang,
          deHit,
          de3CangHit,
          loHitsCount: loHitNumbers.length,
          loHitNumbers: loHitNumbers as unknown as Prisma.InputJsonValue,
          evaluatedAt: new Date(),
        },
      });
      evaluatedCount++;
    }

    return {
      checkedPending: pending.length,
      newlyEvaluated: evaluatedCount,
    };
  }

  async listJournalEntries(limit = 30) {
    this.assertEnabled();
    const safeLimit = Math.min(Math.max(1, Number(limit) || 30), 100);
    const rows = await this.prisma.forwardTestEntry.findMany({
      orderBy: [{ asOfDate: 'desc' }, { createdAt: 'desc' }],
      take: safeLimit,
    });

    const evaluated = rows.filter((r) => r.status === 'evaluated');
    const evalCount = evaluated.length;
    const deHits = evaluated.filter((r) => r.deHit === true).length;
    const de3CangHits = evaluated.filter((r) => r.de3CangHit === true).length;
    const loAnyHitDraws = evaluated.filter((r) => (r.loHitsCount ?? 0) > 0).length;
    const totalLoHits = evaluated.reduce((acc, r) => acc + (r.loHitsCount ?? 0), 0);

    const bucket = (hits: number, baseline: number) => ({
      baselineRate: baseline,
      hitRateCi95: binomialConfidenceInterval(hits, evalCount),
      pValueExact: evalCount > 0 ? exactBinomialTwoSidedPValue(hits, evalCount, baseline) : 1,
    });
    const MIN_EVALUATED_FOR_CONCLUSION = 100;

    return {
      summary: {
        statistics: {
          minEvaluatedForConclusion: MIN_EVALUATED_FOR_CONCLUSION,
          sufficientSample: evalCount >= MIN_EVALUATED_FOR_CONCLUSION,
          note:
            evalCount >= MIN_EVALUATED_FOR_CONCLUSION
              ? 'Đủ cỡ mẫu tối thiểu; vẫn cần đọc cùng khoảng tin cậy và baseline ngẫu nhiên.'
              : `Mới ${evalCount} kỳ đã đối soát (<${MIN_EVALUATED_FOR_CONCLUSION}): chưa đủ để kết luận bất kỳ điều gì.`,
          de: bucket(deHits, theoreticalFrameHitProbability('DE', 2, 1)),
          de3Cang: bucket(de3CangHits, theoreticalFrameHitProbability('DE_3_CANG', 2, 1)),
          loAny: bucket(loAnyHitDraws, theoreticalFrameHitProbability('LO', 3, 1)),
        },
        totalEntries: rows.length,
        evaluatedCount: evalCount,
        pendingCount: rows.length - evalCount,
        deHits,
        deHitRate: evalCount > 0 ? deHits / evalCount : 0,
        de3CangHits,
        de3CangHitRate: evalCount > 0 ? de3CangHits / evalCount : 0,
        loAnyHitDraws,
        loAnyHitRate: evalCount > 0 ? loAnyHitDraws / evalCount : 0,
        avgLoHitsPerDraw: evalCount > 0 ? totalLoHits / evalCount : 0,
      },
      entries: rows.map((r) => this.formatJournalEntry(r)),
    };
  }

  private formatJournalEntry(row: {
    id: string;
    asOfDate: Date;
    algorithmVersion: string;
    topDe: Prisma.JsonValue;
    topDe3Cang: Prisma.JsonValue;
    topLo: Prisma.JsonValue;
    status: string;
    evaluatedDrawDate: Date | null;
    actualDe: string | null;
    actualDe3Cang: string | null;
    deHit: boolean | null;
    de3CangHit: boolean | null;
    loHitsCount: number | null;
    loHitNumbers: Prisma.JsonValue | null;
    evaluatedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: row.id,
      asOfDate: formatUtcDate(row.asOfDate),
      algorithmVersion: row.algorithmVersion,
      topDe: row.topDe as string[],
      topDe3Cang: row.topDe3Cang as string[],
      topLo: row.topLo as string[],
      status: row.status,
      evaluatedDrawDate: row.evaluatedDrawDate ? formatUtcDate(row.evaluatedDrawDate) : null,
      actualDe: row.actualDe,
      actualDe3Cang: row.actualDe3Cang,
      deHit: row.deHit,
      de3CangHit: row.de3CangHit,
      loHitsCount: row.loHitsCount,
      loHitNumbers: (row.loHitNumbers as string[] | null) ?? [],
      evaluatedAt: row.evaluatedAt ? row.evaluatedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
