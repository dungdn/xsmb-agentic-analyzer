import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { z } from 'zod';
import { DrawDateSchema } from '../../common/schemas/draw.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { formatUtcDate, toUtcDate } from '../sources/sources.service';
import {
  computeDt123Analytics,
  Dt123DrawItem,
  generateDt123Suggestions,
  runDt123WalkForwardBacktest,
} from './dt123-analytics.engine';
import { parseXsktDt123Html } from './parsers/xskt-dt123.parser';

export const GAME_TYPE_DT123 = 'DIEN_TOAN_123';

const BackfillDt123Schema = z.object({
  fromDate: DrawDateSchema,
  toDate: DrawDateSchema,
  delayMs: z.number().int().min(100).max(2000).optional().default(300),
});

const ManualDt123Schema = z.object({
  drawDate: DrawDateSchema,
  part1: z.string().regex(/^\d{1}$/, 'part1 phải là 1 chữ số (0-9)'),
  part2: z.string().regex(/^\d{1,2}$/, 'part2 phải là 1-2 chữ số (00-99)'),
  part3: z.string().regex(/^\d{1,3}$/, 'part3 phải là 1-3 chữ số (000-999)'),
});

@Injectable()
export class ComputerizedLotteryService {
  private readonly logger = new Logger(ComputerizedLotteryService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getDt123Summary() {
    const [totalDraws, earliest, latest, recentRows] = await Promise.all([
      this.prisma.computerizedDraw.count({ where: { gameType: GAME_TYPE_DT123 } }),
      this.prisma.computerizedDraw.findFirst({
        where: { gameType: GAME_TYPE_DT123 },
        orderBy: { drawDate: 'asc' },
        select: { drawDate: true },
      }),
      this.prisma.computerizedDraw.findFirst({
        where: { gameType: GAME_TYPE_DT123 },
        orderBy: { drawDate: 'desc' },
        select: { drawDate: true },
      }),
      this.prisma.computerizedDraw.findMany({
        where: { gameType: GAME_TYPE_DT123 },
        orderBy: { drawDate: 'desc' },
        take: 15,
      }),
    ]);

    return {
      gameType: GAME_TYPE_DT123,
      totalDraws,
      earliestDrawDate: earliest ? formatUtcDate(earliest.drawDate) : null,
      latestDrawDate: latest ? formatUtcDate(latest.drawDate) : null,
      recentDraws: recentRows.map((r) => ({
        drawDate: formatUtcDate(r.drawDate),
        part1: r.part1,
        part2: r.part2 ?? '',
        part3: r.part3 ?? '',
        fullCode: r.fullCode,
      })),
    };
  }

  async syncDt123FromXskt(days: 30 | 90 | 200 = 200) {
    const allowedDays = [30, 90, 200].includes(days) ? days : 200;
    const url = `https://xskt.com.vn/xsdt123/${allowedDays}-ngay`;

    let html: string;
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'XSMB-Research-Agent/0.9 (+educational-statistics)' },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      html = await response.text();
    } catch (err) {
      throw new BadRequestException(
        `Không thể tải dữ liệu Điện toán 1-2-3 từ ${url}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseXsktDt123Html(html);
    if (parsed.length === 0) {
      throw new BadRequestException('Không trích xuất được bản ghi Điện toán 1-2-3 nào từ HTML.');
    }

    const existing = await this.prisma.computerizedDraw.findMany({
      where: { gameType: GAME_TYPE_DT123 },
      select: { drawDate: true },
    });
    const existingSet = new Set(existing.map((e) => formatUtcDate(e.drawDate)));

    const newRecords = parsed.filter((p) => !existingSet.has(p.drawDate));

    if (newRecords.length > 0) {
      await this.prisma.computerizedDraw.createMany({
        data: newRecords.map((r) => ({
          gameType: GAME_TYPE_DT123,
          drawDate: toUtcDate(r.drawDate),
          part1: r.part1,
          part2: r.part2,
          part3: r.part3,
          fullCode: r.fullCode,
          status: 'verified',
          rawPayload: r.rawPayload as Prisma.InputJsonValue,
          payloadHash: r.payloadHash,
        })),
        skipDuplicates: true,
      });
    }

    this.logger.log(
      `Synced DIEN_TOAN_123 from ${url}: parsed=${parsed.length}, created=${newRecords.length}`,
    );

    return {
      sourceUrl: url,
      recordsSeen: parsed.length,
      recordsCreated: newRecords.length,
      recordsSkippedExisting: parsed.length - newRecords.length,
    };
  }

  private async loadOrderedDt123Draws(): Promise<Dt123DrawItem[]> {
    const rows = await this.prisma.computerizedDraw.findMany({
      where: { gameType: GAME_TYPE_DT123 },
      orderBy: { drawDate: 'asc' },
    });
    if (rows.length === 0) {
      throw new BadRequestException(
        'Chưa có dữ liệu Điện toán 1-2-3 trong database. Hãy bấm "Đồng bộ 200 kỳ Điện toán 1-2-3" trước.',
      );
    }
    return rows.map((r) => ({
      drawDate: formatUtcDate(r.drawDate),
      part1: r.part1,
      part2: r.part2 ?? '00',
      part3: r.part3 ?? '000',
      fullCode: r.fullCode,
    }));
  }

  async getDt123Analytics() {
    const draws = await this.loadOrderedDt123Draws();
    return computeDt123Analytics(draws);
  }

  async getDt123Suggestions() {
    const draws = await this.loadOrderedDt123Draws();
    return generateDt123Suggestions(draws);
  }

  async runDt123Backtest() {
    const draws = await this.loadOrderedDt123Draws();
    return runDt123WalkForwardBacktest(draws);
  }

  /**
   * Backfill tự động những ngày còn thiếu trong khoảng [fromDate, toDate]
   * bằng URL theo từng ngày của xskt.com.vn (/xsdt123/ngay-D-M-YYYY),
   * tự động bỏ qua ngày đã có trong DB và ngày nghỉ lễ (draw_calendar_exceptions).
   */
  async backfillDt123Range(rawInput: unknown, maxMissingPerCall = 120) {
    const parsed = BackfillDt123Schema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { fromDate, toDate, delayMs } = parsed.data;
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate không được lớn hơn toDate');
    }

    const start = toUtcDate(fromDate);
    const end = toUtcDate(toDate);

    const [existingDraws, exceptions] = await Promise.all([
      this.prisma.computerizedDraw.findMany({
        where: {
          gameType: GAME_TYPE_DT123,
          drawDate: { gte: start, lte: end },
        },
        select: { drawDate: true },
      }),
      this.prisma.drawCalendarException.findMany({
        where: { exceptionDate: { gte: start, lte: end } },
        select: { exceptionDate: true },
      }),
    ]);

    const existingSet = new Set(existingDraws.map((d) => formatUtcDate(d.drawDate)));
    const exceptionSet = new Set(exceptions.map((e) => formatUtcDate(e.exceptionDate)));

    const missingDates: string[] = [];
    let totalRangeDays = 0;
    const cursor = new Date(start.getTime());
    while (cursor <= end) {
      totalRangeDays++;
      const iso = formatUtcDate(cursor);
      if (!existingSet.has(iso) && !exceptionSet.has(iso)) {
        missingDates.push(iso);
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    if (missingDates.length > maxMissingPerCall) {
      throw new BadRequestException(
        `Khoảng ngày có ${missingDates.length} ngày thiếu (vượt giới hạn ${maxMissingPerCall} ngày/lần gọi API). Hãy chia nhỏ khoảng ngày hoặc chạy CLI script: pnpm exec ts-node src/scripts/backfill-dt123.ts ${fromDate} ${toDate}`,
      );
    }

    let recordsCreated = 0;
    const notFoundOrHolidayDates: string[] = [];

    for (let i = 0; i < missingDates.length; i++) {
      const iso = missingDates[i];
      const [yStr, mStr, dStr] = iso.split('-');
      const url = `https://xskt.com.vn/xsdt123/ngay-${Number(dStr)}-${Number(mStr)}-${Number(yStr)}`;

      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': 'XSMB-Research-Agent/0.9 (+educational-statistics)' },
        });
        if (!res.ok) {
          notFoundOrHolidayDates.push(iso);
        } else {
          const html = await res.text();
          const items = parseXsktDt123Html(html, Number(yStr));
          const exact = items.find((item) => item.drawDate === iso);
          if (!exact) {
            notFoundOrHolidayDates.push(iso);
          } else {
            await this.prisma.computerizedDraw.createMany({
              data: [
                {
                  gameType: GAME_TYPE_DT123,
                  drawDate: toUtcDate(exact.drawDate),
                  part1: exact.part1,
                  part2: exact.part2,
                  part3: exact.part3,
                  fullCode: exact.fullCode,
                  status: 'verified',
                  rawPayload: exact.rawPayload as Prisma.InputJsonValue,
                  payloadHash: exact.payloadHash,
                },
              ],
              skipDuplicates: true,
            });
            recordsCreated++;
          }
        }
      } catch {
        notFoundOrHolidayDates.push(iso);
      }

      if (i + 1 < missingDates.length) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    this.logger.log(
      `Backfill DIEN_TOAN_123 (${fromDate} -> ${toDate}): attempted=${missingDates.length}, created=${recordsCreated}, notFound=${notFoundOrHolidayDates.length}`,
    );

    return {
      fromDate,
      toDate,
      totalRangeDays,
      alreadyExisted: existingSet.size,
      skippedHolidays: exceptionSet.size,
      attemptedFetch: missingDates.length,
      recordsCreated,
      notFoundOrHolidayDates,
    };
  }

  /**
   * Nhập hoặc cập nhật thủ công 1 kỳ Điện toán 1-2-3 (bảo toàn leading zero).
   */
  async upsertManualDt123(rawInput: unknown) {
    const parsed = ManualDt123Schema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { drawDate } = parsed.data;
    const part1 = parsed.data.part1.padStart(1, '0');
    const part2 = parsed.data.part2.padStart(2, '0');
    const part3 = parsed.data.part3.padStart(3, '0');
    const fullCode = `${part1}-${part2}-${part3}`;
    const payloadHash = createHash('sha256')
      .update(`DIEN_TOAN_123|${drawDate}|${fullCode}`)
      .digest('hex');

    const saved = await this.prisma.computerizedDraw.upsert({
      where: {
        gameType_drawDate: {
          gameType: GAME_TYPE_DT123,
          drawDate: toUtcDate(drawDate),
        },
      },
      update: {
        part1,
        part2,
        part3,
        fullCode,
        rawPayload: { drawDate, part1, part2, part3, source: 'manual' },
        payloadHash,
      },
      create: {
        gameType: GAME_TYPE_DT123,
        drawDate: toUtcDate(drawDate),
        part1,
        part2,
        part3,
        fullCode,
        status: 'verified',
        rawPayload: { drawDate, part1, part2, part3, source: 'manual' },
        payloadHash,
      },
    });

    return {
      id: saved.id,
      drawDate: formatUtcDate(saved.drawDate),
      part1: saved.part1,
      part2: saved.part2,
      part3: saved.part3,
      fullCode: saved.fullCode,
    };
  }
}
