import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { validateNormalizedDraw } from '../data-quality/data-quality.validator';
import { formatUtcDate, SourcesService, toUtcDate } from '../sources/sources.service';
import {
  CSV_PARSER_VERSION,
  ParsedDrawRecord,
  parseXsmbCsvContent,
} from './parsers/xsmb-csv.parser';
import {
  isDrawDateEligibleForSync,
  parseXsktRssXml,
  RSS_PARSER_VERSION,
} from './parsers/xskt-rss.parser';

export interface ImportSummary {
  ingestionRunId: string;
  sourceCode: string;
  parserVersion: string;
  recordsSeen: number;
  recordsCreated: number;
  recordsSkippedExisting: number;
  recordsRejected: number;
  paddedLeadingZeroValues: number;
  durationMs: number;
}

const BATCH_SIZE = 300;
const DEFAULT_CSV_PATH = path.resolve(process.cwd(), 'data/xsmb.csv');
const DEFAULT_RSS_URL = 'https://xskt.com.vn/rss-feed/mien-bac-xsmb.rss';

@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sourcesService: SourcesService,
  ) {}

  async listRuns(limit = 20) {
    const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 100);
    return this.prisma.ingestionRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: safeLimit,
      include: {
        source: { select: { code: true, name: true, sourceType: true } },
      },
    });
  }

  async importCsvFile(options?: { filePath?: string }): Promise<ImportSummary> {
    const resolvedPath = options?.filePath
      ? path.resolve(process.cwd(), options.filePath)
      : DEFAULT_CSV_PATH;

    let csvContent: string;
    try {
      csvContent = await fs.readFile(resolvedPath, 'utf8');
    } catch {
      throw new BadRequestException(`Không tìm thấy file CSV tại: ${resolvedPath}`);
    }

    const { csvSource } = await this.sourcesService.ensureDefaultSources();
    await this.sourcesService.seedKnownCalendarExceptions();

    const records = parseXsmbCsvContent(csvContent, path.basename(resolvedPath));
    return this.persistParsedRecords({
      sourceId: csvSource.id,
      sourceCode: csvSource.code,
      parserVersion: CSV_PARSER_VERSION,
      records,
    });
  }

  async syncFromRss(options?: { feedUrl?: string; forceBeforeCutoff?: boolean }): Promise<ImportSummary> {
    const feedUrl = options?.feedUrl ?? DEFAULT_RSS_URL;
    const force = options?.forceBeforeCutoff ?? false;

    const { rssSource } = await this.sourcesService.ensureDefaultSources();

    let xmlContent: string;
    try {
      const response = await fetch(feedUrl, {
        headers: { 'User-Agent': 'XSMB-Research-Agent/0.2 (+educational-statistics)' },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      xmlContent = await response.text();
    } catch (error) {
      throw new BadRequestException(
        `Không thể tải RSS feed từ ${feedUrl}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    const allParsed = parseXsktRssXml(xmlContent, feedUrl);
    const eligible = force
      ? allParsed
      : allParsed.filter((r) => isDrawDateEligibleForSync(r.drawDate));

    return this.persistParsedRecords({
      sourceId: rssSource.id,
      sourceCode: rssSource.code,
      parserVersion: RSS_PARSER_VERSION,
      records: eligible,
    });
  }

  async persistParsedRecords(params: {
    sourceId: string;
    sourceCode: string;
    parserVersion: string;
    records: ParsedDrawRecord[];
  }): Promise<ImportSummary> {
    const startedMs = Date.now();
    const run = await this.prisma.ingestionRun.create({
      data: {
        sourceId: params.sourceId,
        status: 'running',
        parserVersion: params.parserVersion,
        recordsSeen: params.records.length,
      },
    });

    try {
      const existingDraws = await this.prisma.draw.findMany({
        select: { drawDate: true },
      });
      const existingDateSet = new Set(existingDraws.map((d) => formatUtcDate(d.drawDate)));

      const validNewRecords: ParsedDrawRecord[] = [];
      const qualityIssuesToInsert: Prisma.DataQualityIssueCreateManyInput[] = [];
      let recordsSkippedExisting = 0;
      let recordsRejected = 0;
      let paddedLeadingZeroValues = 0;

      for (const rec of params.records) {
        if (existingDateSet.has(rec.drawDate)) {
          recordsSkippedExisting++;
          continue;
        }

        const validation = validateNormalizedDraw(rec.drawDate, rec.results);
        if (!validation.isValid) {
          recordsRejected++;
          for (const issue of validation.issues) {
            qualityIssuesToInsert.push({
              ingestionRunId: run.id,
              drawId: null,
              issueCode: issue.issueCode,
              severity: issue.severity,
              details: issue.details as Prisma.InputJsonValue,
            });
          }
          continue;
        }

        existingDateSet.add(rec.drawDate);
        paddedLeadingZeroValues += rec.paddedLeadingZeroCount;
        validNewRecords.push(rec);
      }

      // Chèn theo batch để đạt tốc độ cao trên PostgreSQL (7.600+ kỳ quay trong vài giây)
      for (let i = 0; i < validNewRecords.length; i += BATCH_SIZE) {
        const chunk = validNewRecords.slice(i, i + BATCH_SIZE);

        const rawPayloadsData: Prisma.RawDrawPayloadCreateManyInput[] = [];
        const drawsData: Prisma.DrawCreateManyInput[] = [];
        const drawResultsData: Prisma.DrawResultCreateManyInput[] = [];

        for (const rec of chunk) {
          const rawPayloadId = randomUUID();
          const drawId = randomUUID();
          const utcDate = toUtcDate(rec.drawDate);

          rawPayloadsData.push({
            id: rawPayloadId,
            ingestionRunId: run.id,
            drawDate: utcDate,
            payload: rec.rawPayload as Prisma.InputJsonValue,
            payloadHash: rec.payloadHash,
          });

          drawsData.push({
            id: drawId,
            drawDate: utcDate,
            stationCode: rec.stationCode,
            prizeSchemaVersion: 'MODERN_27_PRIZES',
            status: 'verified',
            revisionNo: 1,
            sourceId: params.sourceId,
            rawPayloadId,
            sourceReference: rec.sourceReference,
            verifiedAt: new Date(),
          });

          for (const item of rec.results) {
            drawResultsData.push({
              drawId,
              prizeCode: item.prizeCode,
              sequenceNo: item.sequenceNo,
              resultValue: item.resultValue,
              digitLength: item.digitLength,
              last2Digits: item.last2Digits,
              last3Digits: item.last3Digits,
            });
          }
        }

        await this.prisma.$transaction([
          this.prisma.rawDrawPayload.createMany({ data: rawPayloadsData }),
          this.prisma.draw.createMany({ data: drawsData }),
          this.prisma.drawResult.createMany({ data: drawResultsData }),
        ]);
      }

      if (paddedLeadingZeroValues > 0) {
        qualityIssuesToInsert.push({
          ingestionRunId: run.id,
          drawId: null,
          issueCode: 'LEADING_ZERO_NORMALIZED',
          severity: 'info',
          details: {
            sourceCode: params.sourceCode,
            paddedLeadingZeroValues,
            note: 'Nguồn đầu vào lưu số dạng integer bị mất chữ số 0 đứng đầu; parser đã khôi phục theo chuẩn độ dài 27 giải.',
          },
        });
      }

      if (qualityIssuesToInsert.length > 0) {
        await this.prisma.dataQualityIssue.createMany({
          data: qualityIssuesToInsert,
        });
      }

      await this.prisma.ingestionRun.update({
        where: { id: run.id },
        data: {
          status: 'succeeded',
          completedAt: new Date(),
          recordsCreated: validNewRecords.length,
          recordsRejected,
        },
      });

      const durationMs = Date.now() - startedMs;
      this.logger.log(
        `Ingestion [${params.sourceCode}] xong trong ${durationMs}ms: seen=${params.records.length}, created=${validNewRecords.length}, skipped=${recordsSkippedExisting}, rejected=${recordsRejected}`,
      );

      return {
        ingestionRunId: run.id,
        sourceCode: params.sourceCode,
        parserVersion: params.parserVersion,
        recordsSeen: params.records.length,
        recordsCreated: validNewRecords.length,
        recordsSkippedExisting,
        recordsRejected,
        paddedLeadingZeroValues,
        durationMs,
      };
    } catch (error) {
      await this.prisma.ingestionRun.update({
        where: { id: run.id },
        data: {
          status: 'failed',
          completedAt: new Date(),
          errorSummary: error instanceof Error ? error.message : String(error),
        },
      });
      throw error;
    }
  }
}
