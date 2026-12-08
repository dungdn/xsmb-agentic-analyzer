import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { DrawDateSchema, PrizeCodeSchema } from '../../common/schemas/draw.schema';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { DataQualityService } from '../data-quality/data-quality.service';
import { HeuristicsService } from '../heuristics/heuristics.service';
import { ResultsService } from '../results/results.service';
import { StatisticalTestsService } from '../statistical-tests/statistical-tests.service';
import { RegisteredTool, ToolExecutionOutcome } from './tool.types';

@Injectable()
export class ToolRegistryService implements OnModuleInit {
  private readonly logger = new Logger(ToolRegistryService.name);
  private readonly tools = new Map<string, RegisteredTool<any, any>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly resultsService: ResultsService,
    private readonly dataQualityService: DataQualityService,
    private readonly analyticsService: AnalyticsService,
    private readonly statisticalTestsService: StatisticalTestsService,
    private readonly heuristicsService: HeuristicsService,
  ) {}

  onModuleInit(): void {
    this.registerCoreTools();
  }

  register<TInput, TOutput>(tool: RegisteredTool<TInput, TOutput>): void {
    this.tools.set(tool.name, tool);
  }

  getTool(name: string): RegisteredTool | undefined {
    return this.tools.get(name);
  }

  listToolMetadata() {
    return Array.from(this.tools.values()).map((t) => ({
      name: t.name,
      version: t.version,
      description: t.description,
      deterministic: t.deterministic,
      timeoutMs: t.timeoutMs,
      parameters: t.jsonSchemaParameters,
    }));
  }

  getGeminiFunctionDeclarations() {
    return Array.from(this.tools.values()).map((t) => ({
      type: 'function' as const,
      name: t.name,
      description: t.description,
      parameters: t.jsonSchemaParameters,
    }));
  }

  async executeTool(params: {
    sessionId: string;
    toolName: string;
    rawArgs: unknown;
  }): Promise<ToolExecutionOutcome> {
    const startedMs = Date.now();
    const tool = this.tools.get(params.toolName);

    if (!tool) {
      const error = `Tool "${params.toolName}" không nằm trong ToolRegistry được phép.`;
      const record = await this.prisma.toolExecution.create({
        data: {
          sessionId: params.sessionId,
          toolName: params.toolName,
          toolVersion: 'unknown',
          inputPayload: (params.rawArgs ?? {}) as Prisma.InputJsonValue,
          status: 'validation_error',
          durationMs: Date.now() - startedMs,
          error,
        },
      });
      return {
        toolExecutionId: record.id,
        toolName: params.toolName,
        toolVersion: 'unknown',
        status: 'validation_error',
        durationMs: record.durationMs ?? 0,
        error,
      };
    }

    const parsed = tool.inputSchema.safeParse(params.rawArgs ?? {});
    if (!parsed.success) {
      const error = `Tham số tool "${tool.name}" không hợp lệ: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`;
      const record = await this.prisma.toolExecution.create({
        data: {
          sessionId: params.sessionId,
          toolName: tool.name,
          toolVersion: tool.version,
          inputPayload: (params.rawArgs ?? {}) as Prisma.InputJsonValue,
          status: 'validation_error',
          durationMs: Date.now() - startedMs,
          error,
        },
      });
      return {
        toolExecutionId: record.id,
        toolName: tool.name,
        toolVersion: tool.version,
        status: 'validation_error',
        durationMs: record.durationMs ?? 0,
        error,
      };
    }

    try {
      const output = await this.withTimeout(tool.execute(parsed.data), tool.timeoutMs, tool.name);
      const durationMs = Date.now() - startedMs;

      const record = await this.prisma.toolExecution.create({
        data: {
          sessionId: params.sessionId,
          toolName: tool.name,
          toolVersion: tool.version,
          inputPayload: parsed.data as Prisma.InputJsonValue,
          outputPayload: output as Prisma.InputJsonValue,
          status: 'succeeded',
          durationMs,
        },
      });

      return {
        toolExecutionId: record.id,
        toolName: tool.name,
        toolVersion: tool.version,
        status: 'succeeded',
        durationMs,
        output,
      };
    } catch (err) {
      const durationMs = Date.now() - startedMs;
      const isTimeout = err instanceof Error && err.message.startsWith('TOOL_TIMEOUT:');
      const status = isTimeout ? 'timeout' : 'failed';
      const errorMessage = err instanceof Error ? err.message : String(err);

      this.logger.warn(`Tool ${tool.name} ${status} after ${durationMs}ms: ${errorMessage}`);

      const record = await this.prisma.toolExecution.create({
        data: {
          sessionId: params.sessionId,
          toolName: tool.name,
          toolVersion: tool.version,
          inputPayload: parsed.data as Prisma.InputJsonValue,
          status,
          durationMs,
          error: errorMessage,
        },
      });

      return {
        toolExecutionId: record.id,
        toolName: tool.name,
        toolVersion: tool.version,
        status,
        durationMs,
        error: errorMessage,
      };
    }
  }

  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number, toolName: string): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`TOOL_TIMEOUT: Tool ${toolName} vượt quá ${timeoutMs}ms`)),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private registerCoreTools(): void {
    // 1. Dataset Summary
    this.register({
      name: 'get_dataset_summary',
      version: '1.0.0',
      description:
        'Lấy thông tin tổng quan dữ liệu lịch sử XSMB hiện có (ngày sớm nhất, ngày mới nhất, tổng số kỳ quay và tổng số giải).',
      deterministic: true,
      timeoutMs: 5000,
      inputSchema: z.object({}),
      jsonSchemaParameters: { type: 'object', properties: {} },
      execute: () => this.resultsService.getDatasetSummary(),
    });

    // 2. Date Coverage Audit
    this.register({
      name: 'audit_date_coverage',
      version: '1.0.0',
      description:
        'Kiểm tra độ phủ ngày quay XSMB trong một khoảng thời gian (YYYY-MM-DD), tự động loại trừ các ngày nghỉ lễ/Tết hợp lệ.',
      deterministic: true,
      timeoutMs: 8000,
      inputSchema: z.object({
        fromDate: DrawDateSchema,
        toDate: DrawDateSchema,
      }),
      jsonSchemaParameters: {
        type: 'object',
        properties: {
          fromDate: { type: 'string', description: 'Ngày bắt đầu định dạng YYYY-MM-DD' },
          toDate: { type: 'string', description: 'Ngày kết thúc định dạng YYYY-MM-DD' },
        },
        required: ['fromDate', 'toDate'],
      },
      execute: (input) => this.dataQualityService.auditDateCoverage(input.fromDate, input.toDate),
    });

    // 3. Draw By Date
    this.register({
      name: 'get_draw_by_date',
      version: '1.0.0',
      description: 'Tra cứu chi tiết toàn bộ 27 giải XSMB của một ngày mở thưởng cụ thể (YYYY-MM-DD).',
      deterministic: true,
      timeoutMs: 5000,
      inputSchema: z.object({ drawDate: DrawDateSchema }),
      jsonSchemaParameters: {
        type: 'object',
        properties: {
          drawDate: { type: 'string', description: 'Ngày mở thưởng định dạng YYYY-MM-DD' },
        },
        required: ['drawDate'],
      },
      execute: (input) => this.resultsService.getDrawByDate(input.drawDate),
    });

    // 4. Frequency Distribution
    this.register({
      name: 'calculate_frequency_distribution',
      version: '1.0.0',
      description:
        'Tính tần suất xuất hiện thực nghiệm của chữ số cuối (0-9) hoặc 2 số cuối (00-99) kèm khoảng tin cậy Wilson 95% và top 5 cao/thấp nhất.',
      deterministic: true,
      timeoutMs: 10000,
      inputSchema: z.object({
        fromDate: DrawDateSchema,
        toDate: DrawDateSchema,
        prizeCodes: z.array(PrizeCodeSchema).min(1).optional(),
        mode: z.enum(['last2', 'last_digit']).optional(),
      }),
      jsonSchemaParameters: {
        type: 'object',
        properties: {
          fromDate: { type: 'string', description: 'Ngày bắt đầu YYYY-MM-DD' },
          toDate: { type: 'string', description: 'Ngày kết thúc YYYY-MM-DD' },
          prizeCodes: {
            type: 'array',
            items: { type: 'string', enum: ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7'] },
            description: 'Danh sách mã giải (mặc định ["DB"])',
          },
          mode: {
            type: 'string',
            enum: ['last2', 'last_digit'],
            description: 'last2 cho 00-99 hoặc last_digit cho 0-9',
          },
        },
        required: ['fromDate', 'toDate'],
      },
      execute: async (input) => {
        const res = await this.analyticsService.runFrequencyAnalysis(input);
        // Rút gọn bins để tránh tràn context LLM nhưng vẫn giữ đủ summary & top/bottom
        return {
          analysisRunId: res.analysisRunId,
          datasetSnapshot: res.datasetSnapshot,
          summary: res.summary,
          limitations: res.limitations,
          totalObservations: res.result.totalObservations,
          domainSize: res.result.domainSize,
          expectedCountPerBin: res.result.expectedCountPerBin,
          statsSummary: res.result.summary,
        };
      },
    });

    // 5. Inter-Arrival Gaps
    this.register({
      name: 'analyze_inter_arrival_gaps',
      version: '1.0.0',
      description:
        'Phân tích khoảng cách xuất hiện (số kỳ giữa 2 lần về) của một cặp 2 số (00-99), so sánh với phân phối Hình học lý thuyết (1 - 0.99^27 ≈ 23.77% cho 27 giải).',
      deterministic: true,
      timeoutMs: 10000,
      inputSchema: z.object({
        fromDate: DrawDateSchema,
        toDate: DrawDateSchema,
        targetNumber: z.string().regex(/^\d{2}$/),
        scope: z.enum(['DB_ONLY', 'ALL_27_PRIZES']).optional(),
      }),
      jsonSchemaParameters: {
        type: 'object',
        properties: {
          fromDate: { type: 'string', description: 'Ngày bắt đầu YYYY-MM-DD' },
          toDate: { type: 'string', description: 'Ngày kết thúc YYYY-MM-DD' },
          targetNumber: { type: 'string', description: 'Bộ 2 chữ số cần phân tích, vd "68" hoặc "05"' },
          scope: {
            type: 'string',
            enum: ['DB_ONLY', 'ALL_27_PRIZES'],
            description: 'Phạm vi xét riêng Giải Đặc Biệt hoặc toàn bộ 27 giải',
          },
        },
        required: ['fromDate', 'toDate', 'targetNumber'],
      },
      execute: (input) => this.analyticsService.runInterArrivalGapAnalysis(input),
    });

    // 6. Chi-Square Uniformity Test
    this.register({
      name: 'run_uniformity_chisquare_test',
      version: '1.0.0',
      description:
        'Chạy kiểm định Chi-Square Goodness-of-Fit về tính phân phối đều (tự động kiểm tra điều kiện Cochran E_i >= 5).',
      deterministic: true,
      timeoutMs: 10000,
      inputSchema: z.object({
        fromDate: DrawDateSchema,
        toDate: DrawDateSchema,
        prizeCodes: z.array(PrizeCodeSchema).min(1).optional(),
        mode: z.enum(['last2', 'last_digit']).optional(),
        alpha: z.number().gt(0).lt(0.5).optional(),
      }),
      jsonSchemaParameters: {
        type: 'object',
        properties: {
          fromDate: { type: 'string', description: 'Ngày bắt đầu YYYY-MM-DD' },
          toDate: { type: 'string', description: 'Ngày kết thúc YYYY-MM-DD' },
          prizeCodes: {
            type: 'array',
            items: { type: 'string', enum: ['DB', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7'] },
          },
          mode: { type: 'string', enum: ['last2', 'last_digit'] },
          alpha: { type: 'number', description: 'Mức ý nghĩa thống kê, mặc định 0.05' },
        },
        required: ['fromDate', 'toDate'],
      },
      execute: (input) => this.statisticalTestsService.runUniformityChiSquare(input),
    });

    // 7. Independence & Multi-Number Diagnostics
    this.register({
      name: 'run_independence_diagnostics',
      version: '1.0.0',
      description:
        'Chạy chẩn đoán tính độc lập theo thời gian hoặc quét đa kiểm định: runs_test (Wald-Wolfowitz), autocorrelation (ACF + Ljung-Box), hoặc multi_number_scan (100 số kèm hiệu chỉnh Benjamini-Hochberg FDR).',
      deterministic: true,
      timeoutMs: 12000,
      inputSchema: z.object({
        diagnosticType: z.enum(['runs_test', 'autocorrelation', 'multi_number_scan']),
        fromDate: DrawDateSchema,
        toDate: DrawDateSchema,
        dichotomy: z.enum(['even_odd', 'high_low_50']).optional(),
        maxLag: z.number().int().min(1).max(30).optional(),
        scope: z.enum(['DB_ONLY', 'ALL_27_PRIZES']).optional(),
        alpha: z.number().gt(0).lt(0.5).optional(),
      }),
      jsonSchemaParameters: {
        type: 'object',
        properties: {
          diagnosticType: {
            type: 'string',
            enum: ['runs_test', 'autocorrelation', 'multi_number_scan'],
            description: 'Loại chẩn đoán cần chạy',
          },
          fromDate: { type: 'string', description: 'Ngày bắt đầu YYYY-MM-DD' },
          toDate: { type: 'string', description: 'Ngày kết thúc YYYY-MM-DD' },
          dichotomy: {
            type: 'string',
            enum: ['even_odd', 'high_low_50'],
            description: 'Chỉ dùng cho runs_test',
          },
          maxLag: { type: 'number', description: 'Chỉ dùng cho autocorrelation (mặc định 10)' },
          scope: {
            type: 'string',
            enum: ['DB_ONLY', 'ALL_27_PRIZES'],
            description: 'Chỉ dùng cho multi_number_scan',
          },
          alpha: { type: 'number', description: 'Mức ý nghĩa thống kê, mặc định 0.05' },
        },
        required: ['diagnosticType', 'fromDate', 'toDate'],
      },
      execute: async (input): Promise<unknown> => {
        if (input.diagnosticType === 'runs_test') {
          return this.statisticalTestsService.runRunsTest({
            fromDate: input.fromDate,
            toDate: input.toDate,
            dichotomy: input.dichotomy,
            alpha: input.alpha,
          });
        }
        if (input.diagnosticType === 'autocorrelation') {
          return this.statisticalTestsService.runAutocorrelation({
            fromDate: input.fromDate,
            toDate: input.toDate,
            maxLag: input.maxLag,
            alpha: input.alpha,
          });
        }
        return this.statisticalTestsService.runMultiNumberScan({
          fromDate: input.fromDate,
          toDate: input.toDate,
          scope: input.scope,
          alpha: input.alpha,
        });
      },
    });

    // 8 & 9: Local Heuristics & Backtest tools (ADR-012 — chỉ đăng ký khi ENABLE_LOCAL_HEURISTICS=true)
    if (this.heuristicsService.isEnabled()) {
      this.register({
        name: 'get_heuristic_suggestions',
        version: '1.0.0',
        description:
          'Chạy 16 quy tắc soi cầu dân gian xác định tại ngày asOfDate (mặc định kỳ mới nhất) để sinh bộ số tham khảo Lô 2 số, Đề 2 số, Đề 3 càng kèm bằng chứng cầu kích hoạt (chỉ dùng tham khảo nghiên cứu local).',
        deterministic: true,
        timeoutMs: 8000,
        inputSchema: z.object({
          asOfDate: DrawDateSchema.optional(),
        }),
        jsonSchemaParameters: {
          type: 'object',
          properties: {
            asOfDate: {
              type: 'string',
              description: 'Ngày tham chiếu YYYY-MM-DD (bỏ trống để lấy kỳ mới nhất)',
            },
          },
        },
        execute: (input) => this.heuristicsService.getSuggestions(input.asOfDate),
      });

      this.register({
        name: 'run_heuristic_backtest',
        version: '1.0.0',
        description:
          'Chạy Walk-Forward Backtest kiểm chứng hiệu quả thực tế của các phương pháp soi cầu Lô, Đề 2 số, Đề 3 càng so với xác suất ngẫu nhiên lý thuyết và p-value.',
        deterministic: true,
        timeoutMs: 15000,
        inputSchema: z.object({
          fromDate: DrawDateSchema,
          toDate: DrawDateSchema,
          frameDays: z.number().int().min(1).max(5).optional(),
          ruleIds: z.array(z.string()).optional(),
        }),
        jsonSchemaParameters: {
          type: 'object',
          properties: {
            fromDate: { type: 'string', description: 'Ngày bắt đầu backtest YYYY-MM-DD' },
            toDate: { type: 'string', description: 'Ngày kết thúc backtest YYYY-MM-DD' },
            frameDays: { type: 'number', description: 'Khung số ngày đánh giá (1..5), bỏ trống dùng mặc định của từng cầu' },
            ruleIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Danh sách mã cầu cần backtest (bỏ trống để chạy tất cả 16 cầu)',
            },
          },
          required: ['fromDate', 'toDate'],
        },
        execute: (input) => this.heuristicsService.runBacktest(input),
      });
    }
  }
}
