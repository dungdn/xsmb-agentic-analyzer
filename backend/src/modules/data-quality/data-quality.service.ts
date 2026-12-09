import { BadRequestException, Injectable } from '@nestjs/common';
import { DrawDateSchema } from '../../common/schemas/draw.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { formatUtcDate, toUtcDate } from '../sources/sources.service';

@Injectable()
export class DataQualityService {
  constructor(private readonly prisma: PrismaService) {}

  async auditDateCoverage(fromDate: string, toDate: string) {
    if (!DrawDateSchema.safeParse(fromDate).success || !DrawDateSchema.safeParse(toDate).success) {
      throw new BadRequestException('fromDate và toDate phải đúng định dạng YYYY-MM-DD');
    }
    if (fromDate > toDate) {
      throw new BadRequestException('fromDate không được lớn hơn toDate');
    }

    const start = toUtcDate(fromDate);
    const end = toUtcDate(toDate);

    const [draws, exceptions] = await Promise.all([
      this.prisma.draw.findMany({
        where: { drawDate: { gte: start, lte: end } },
        select: { drawDate: true },
      }),
      this.prisma.drawCalendarException.findMany({
        where: { exceptionDate: { gte: start, lte: end } },
        select: { exceptionDate: true, reasonCode: true },
      }),
    ]);

    const drawSet = new Set(draws.map((d) => formatUtcDate(d.drawDate)));
    const exceptionSet = new Set(exceptions.map((e) => formatUtcDate(e.exceptionDate)));

    const missingDrawDates: string[] = [];
    let totalCalendarDays = 0;

    const cursor = new Date(start.getTime());
    while (cursor <= end) {
      totalCalendarDays++;
      const iso = formatUtcDate(cursor);
      if (!drawSet.has(iso) && !exceptionSet.has(iso)) {
        missingDrawDates.push(iso);
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const expectedDrawDays = Math.max(0, totalCalendarDays - exceptionSet.size);
    const coverageRatio =
      expectedDrawDays === 0 ? 1 : Number((drawSet.size / expectedDrawDays).toFixed(6));

    return {
      fromDate,
      toDate,
      totalCalendarDays,
      expectedDrawDays,
      drawCount: drawSet.size,
      calendarExceptionCount: exceptionSet.size,
      missingDrawCount: missingDrawDates.length,
      coverageRatio,
      missingDrawDates: missingDrawDates.slice(0, 100),
      missingDatesTruncated: missingDrawDates.length > 100,
    };
  }

  async listIssues(severity?: string, limit = 50) {
    const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);
    return this.prisma.dataQualityIssue.findMany({
      where: severity ? { severity } : undefined,
      orderBy: { id: 'desc' },
      take: safeLimit,
    });
  }
}
