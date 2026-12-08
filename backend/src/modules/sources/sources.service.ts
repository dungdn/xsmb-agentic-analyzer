import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { DrawDateSchema } from '../../common/schemas/draw.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export const CreateSourceSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[a-z0-9_-]+$/i, 'code chỉ gồm chữ, số, _ hoặc -'),
  name: z.string().min(2).max(150),
  sourceType: z.enum(['file', 'website', 'rss', 'manual']),
  referenceUrl: z.string().url().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const CreateCalendarExceptionSchema = z.object({
  exceptionDate: DrawDateSchema,
  reasonCode: z.enum(['TET_HOLIDAY', 'COVID_SUSPENSION', 'OTHER']),
  description: z.string().max(300).optional().nullable(),
});

export type CreateSourceInput = z.infer<typeof CreateSourceSchema>;
export type CreateCalendarExceptionInput = z.infer<typeof CreateCalendarExceptionSchema>;

export function toUtcDate(drawDate: string): Date {
  return new Date(`${drawDate}T00:00:00.000Z`);
}

export function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

@Injectable()
export class SourcesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    return this.prisma.dataSource.findMany({
      orderBy: { createdAt: 'asc' },
    });
  }

  async findByCode(code: string) {
    const source = await this.prisma.dataSource.findUnique({ where: { code } });
    if (!source) {
      throw new NotFoundException(`Data source "${code}" không tồn tại`);
    }
    return source;
  }

  async upsertSource(rawInput: unknown) {
    const parsed = CreateSourceSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const data = parsed.data;
    return this.prisma.dataSource.upsert({
      where: { code: data.code },
      update: {
        name: data.name,
        sourceType: data.sourceType,
        referenceUrl: data.referenceUrl ?? null,
        isActive: data.isActive,
      },
      create: {
        code: data.code,
        name: data.name,
        sourceType: data.sourceType,
        referenceUrl: data.referenceUrl ?? null,
        isActive: data.isActive,
      },
    });
  }

  async ensureDefaultSources() {
    const csvSource = await this.upsertSource({
      code: 'github_khiemdoan_csv',
      name: 'GitHub Open XSMB Historical CSV (khiemdoan)',
      sourceType: 'file',
      referenceUrl:
        'https://github.com/khiemdoan/vietnam-lottery-xsmb-analysis/blob/main/data/xsmb.csv',
      isActive: true,
    });

    const rssSource = await this.upsertSource({
      code: 'xskt_rss_daily',
      name: 'XSKT.com.vn Daily XSMB RSS Feed',
      sourceType: 'rss',
      referenceUrl: 'https://xskt.com.vn/rss-feed/mien-bac-xsmb.rss',
      isActive: true,
    });

    return { csvSource, rssSource };
  }

  async listCalendarExceptions(fromDate?: string, toDate?: string) {
    const where: { exceptionDate?: { gte?: Date; lte?: Date } } = {};
    if (fromDate || toDate) {
      where.exceptionDate = {};
      if (fromDate) {
        DrawDateSchema.parse(fromDate);
        where.exceptionDate.gte = toUtcDate(fromDate);
      }
      if (toDate) {
        DrawDateSchema.parse(toDate);
        where.exceptionDate.lte = toUtcDate(toDate);
      }
    }

    const rows = await this.prisma.drawCalendarException.findMany({
      where,
      orderBy: { exceptionDate: 'asc' },
    });

    return rows.map((row) => ({
      exceptionDate: formatUtcDate(row.exceptionDate),
      reasonCode: row.reasonCode,
      description: row.description,
    }));
  }

  async upsertCalendarException(rawInput: unknown) {
    const parsed = CreateCalendarExceptionSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { exceptionDate, reasonCode, description } = parsed.data;
    const saved = await this.prisma.drawCalendarException.upsert({
      where: { exceptionDate: toUtcDate(exceptionDate) },
      update: { reasonCode, description: description ?? null },
      create: {
        exceptionDate: toUtcDate(exceptionDate),
        reasonCode,
        description: description ?? null,
      },
    });
    return {
      exceptionDate: formatUtcDate(saved.exceptionDate),
      reasonCode: saved.reasonCode,
      description: saved.description,
    };
  }

  /**
   * Seed một số mốc nghỉ quay lịch sử nổi bật (giãn cách COVID-19 04/2020 và Tết Nguyên Đán gần đây).
   */
  async seedKnownCalendarExceptions(): Promise<number> {
    const exceptions: CreateCalendarExceptionInput[] = [];

    // Nghỉ quay do giãn cách xã hội COVID-19: 2020-04-01 đến 2020-04-22
    for (let day = 1; day <= 22; day++) {
      const dd = String(day).padStart(2, '0');
      exceptions.push({
        exceptionDate: `2020-04-${dd}`,
        reasonCode: 'COVID_SUSPENSION',
        description: 'Tạm dừng mở thưởng XSMB do giãn cách xã hội COVID-19 (04/2020)',
      });
    }

    // Nghỉ Tết Nguyên Đán 2023 - 2026 (30 Tết đến hết mùng 3 Tết)
    const tetDates = [
      '2023-01-21', '2023-01-22', '2023-01-23', '2023-01-24',
      '2024-02-09', '2024-02-10', '2024-02-11', '2024-02-12',
      '2025-01-28', '2025-01-29', '2025-01-30', '2025-01-31',
      '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
    ];
    for (const date of tetDates) {
      exceptions.push({
        exceptionDate: date,
        reasonCode: 'TET_HOLIDAY',
        description: 'Nghỉ mở thưởng Tết Nguyên Đán',
      });
    }

    const result = await this.prisma.drawCalendarException.createMany({
      data: exceptions.map((e) => ({
        exceptionDate: toUtcDate(e.exceptionDate),
        reasonCode: e.reasonCode,
        description: e.description ?? null,
      })),
      skipDuplicates: true,
    });

    return result.count;
  }
}
