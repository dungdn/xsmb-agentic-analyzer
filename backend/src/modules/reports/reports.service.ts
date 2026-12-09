import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async listReports(limit = 20) {
    const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 100);
    return this.prisma.report.findMany({
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
      select: {
        id: true,
        title: true,
        sessionId: true,
        analysisRunId: true,
        createdAt: true,
      },
    });
  }

  async getReportById(id: string) {
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: {
        analysisRun: {
          select: {
            id: true,
            analysisType: true,
            algorithmVersion: true,
            datasetSnapshot: true,
            parameters: true,
          },
        },
        session: {
          select: {
            id: true,
            status: true,
            modelName: true,
            totalPromptTokens: true,
            totalCompletionTokens: true,
          },
        },
      },
    });
    if (!report) {
      throw new NotFoundException(`Report "${id}" không tồn tại`);
    }
    return report;
  }
}
