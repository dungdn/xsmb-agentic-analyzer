import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { PRIZE_CODES, PrizeCode } from '../../common/domain/xsmb-prizes';
import {
  DatasetSnapshot,
  DrawDateSchema,
  PrizeCodeSchema,
} from '../../common/schemas/draw.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { formatUtcDate, toUtcDate } from '../sources/sources.service';

export interface QueryDrawsParams {
  fromDate?: string;
  toDate?: string;
  prizeCode?: string;
  last2Digits?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class ResultsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDatasetSummary() {
    const [totalDraws, totalResults, earliest, latest] = await Promise.all([
      this.prisma.draw.count(),
      this.prisma.drawResult.count(),
      this.prisma.draw.findFirst({ orderBy: { drawDate: 'asc' }, select: { drawDate: true } }),
      this.prisma.draw.findFirst({ orderBy: { drawDate: 'desc' }, select: { drawDate: true } }),
    ]);

    return {
      totalDraws,
      totalResults,
      earliestDrawDate: earliest ? formatUtcDate(earliest.drawDate) : null,
      latestDrawDate: latest ? formatUtcDate(latest.drawDate) : null,
    };
  }

  async getDrawByDate(drawDate: string) {
    if (!DrawDateSchema.safeParse(drawDate).success) {
      throw new BadRequestException('drawDate phải đúng định dạng YYYY-MM-DD');
    }

    const draw = await this.prisma.draw.findUnique({
      where: { drawDate: toUtcDate(drawDate) },
      include: {
        source: { select: { code: true, name: true, sourceType: true } },
        results: {
          orderBy: [{ prizeCode: 'asc' }, { sequenceNo: 'asc' }],
        },
      },
    });

    if (!draw) {
      throw new NotFoundException(`Không tìm thấy kỳ quay XSMB ngày ${drawDate}`);
    }

    return {
      id: draw.id,
      drawDate: formatUtcDate(draw.drawDate),
      stationCode: draw.stationCode,
      prizeSchemaVersion: draw.prizeSchemaVersion,
      status: draw.status,
      revisionNo: draw.revisionNo,
      source: draw.source,
      sourceReference: draw.sourceReference,
      results: draw.results.map((r) => ({
        prizeCode: r.prizeCode,
        sequenceNo: r.sequenceNo,
        resultValue: r.resultValue,
        digitLength: r.digitLength,
        last2Digits: r.last2Digits,
        last3Digits: r.last3Digits,
      })),
    };
  }

  async queryDraws(params: QueryDrawsParams) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.min(Math.max(1, Number(params.limit) || 20), 100);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};
    if (params.fromDate || params.toDate) {
      const dateFilter: { gte?: Date; lte?: Date } = {};
      if (params.fromDate) {
        if (!DrawDateSchema.safeParse(params.fromDate).success) {
          throw new BadRequestException('fromDate phải đúng định dạng YYYY-MM-DD');
        }
        dateFilter.gte = toUtcDate(params.fromDate);
      }
      if (params.toDate) {
        if (!DrawDateSchema.safeParse(params.toDate).success) {
          throw new BadRequestException('toDate phải đúng định dạng YYYY-MM-DD');
        }
        dateFilter.lte = toUtcDate(params.toDate);
      }
      where.drawDate = dateFilter;
    }

    const resultFilter: Record<string, unknown> = {};
    if (params.prizeCode) {
      if (!PrizeCodeSchema.safeParse(params.prizeCode).success) {
        throw new BadRequestException(`prizeCode không hợp lệ: ${params.prizeCode}`);
      }
      resultFilter.prizeCode = params.prizeCode;
    }
    if (params.last2Digits) {
      if (!/^\d{2}$/.test(params.last2Digits)) {
        throw new BadRequestException('last2Digits phải gồm đúng 2 chữ số (00-99)');
      }
      resultFilter.last2Digits = params.last2Digits;
    }

    if (Object.keys(resultFilter).length > 0) {
      where.results = { some: resultFilter };
    }

    const [total, draws] = await Promise.all([
      this.prisma.draw.count({ where }),
      this.prisma.draw.findMany({
        where,
        orderBy: { drawDate: 'desc' },
        skip,
        take: limit,
        include: {
          results: {
            where: Object.keys(resultFilter).length > 0 ? resultFilter : undefined,
            orderBy: [{ prizeCode: 'asc' }, { sequenceNo: 'asc' }],
          },
        },
      }),
    ]);

    return {
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      items: draws.map((d) => ({
        id: d.id,
        drawDate: formatUtcDate(d.drawDate),
        stationCode: d.stationCode,
        status: d.status,
        results: d.results.map((r) => ({
          prizeCode: r.prizeCode,
          sequenceNo: r.sequenceNo,
          resultValue: r.resultValue,
          last2Digits: r.last2Digits,
          last3Digits: r.last3Digits,
        })),
      })),
    };
  }

  async buildDatasetSnapshot(params: {
    fromDate: string;
    toDate: string;
    prizeCodes?: PrizeCode[];
    includeDrafts?: boolean;
  }): Promise<DatasetSnapshot> {
    if (
      !DrawDateSchema.safeParse(params.fromDate).success ||
      !DrawDateSchema.safeParse(params.toDate).success
    ) {
      throw new BadRequestException('fromDate và toDate phải đúng định dạng YYYY-MM-DD');
    }
    if (params.fromDate > params.toDate) {
      throw new BadRequestException('fromDate không được lớn hơn toDate');
    }

    const prizeCodes: PrizeCode[] =
      params.prizeCodes && params.prizeCodes.length > 0 ? params.prizeCodes : [...PRIZE_CODES];
    const includeDrafts = params.includeDrafts ?? false;

    const draws = await this.prisma.draw.findMany({
      where: {
        drawDate: {
          gte: toUtcDate(params.fromDate),
          lte: toUtcDate(params.toDate),
        },
        ...(includeDrafts ? {} : { status: { in: ['verified', 'corrected'] } }),
      },
      orderBy: { drawDate: 'asc' },
      select: {
        drawDate: true,
        results: {
          where: { prizeCode: { in: prizeCodes } },
          orderBy: [{ prizeCode: 'asc' }, { sequenceNo: 'asc' }],
          select: {
            prizeCode: true,
            sequenceNo: true,
            resultValue: true,
          },
        },
      },
    });

    const hash = createHash('sha256');
    let resultCount = 0;

    for (const d of draws) {
      const dateStr = formatUtcDate(d.drawDate);
      for (const r of d.results) {
        resultCount++;
        hash.update(`${dateStr}|${r.prizeCode}|${r.sequenceNo}|${r.resultValue}\n`);
      }
    }

    return {
      fromDate: params.fromDate,
      toDate: params.toDate,
      prizeCodes,
      drawCount: draws.length,
      resultCount,
      includeDrafts,
      dataChecksum: hash.digest('hex'),
    };
  }
}
