import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { ToolRegistryService } from '../tool-registry/tool-registry.service';
import { ToolExecutionOutcome } from '../tool-registry/tool.types';
import {
  LLM_PROVIDER_TOKEN,
  LlmProviderPort,
  LlmToolResultInput,
} from './llm/llm-provider.port';
import { evaluatePolicyGuard } from './policy/policy-guard';
import { verifyAndGroundReport } from './verifier/result-verifier';

export const AskResearchAgentSchema = z.object({
  question: z.string().min(3, 'Câu hỏi nghiên cứu tối thiểu 3 ký tự').max(2000),
  maxIterations: z.number().int().min(1).max(6).optional().default(4),
  maxToolCalls: z.number().int().min(1).max(12).optional().default(8),
});

export const AGENT_SYSTEM_INSTRUCTION = `Bạn là XSMB Research Agent — trợ lý nghiên cứu dữ liệu và kiểm định thống kê cho kết quả xổ số miền Bắc (XSMB).

NGUYÊN TẮC BẮT BUỘC:
1. KHÔNG BAO GIỜ tự nhẩm tính hoặc bịa ra con số thống kê, cỡ mẫu N, chi-square, Z-score hay p-value. Mọi con số đều phải lấy từ kết quả trả về của các công cụ trong ToolRegistry.
2. Nếu chưa rõ phạm vi ngày có trong cơ sở dữ liệu, hãy gọi "get_dataset_summary" trước.
3. TUYỆT ĐỐI KHÔNG soi cầu, không dự đoán kết quả kỳ quay tiếp theo, không gợi ý con số đánh cược.
4. Diễn giải thống kê chuẩn mực:
   - p-value >= alpha nghĩa là "chưa đủ bằng chứng bác bỏ H0", KHÔNG phải "chứng minh tuyệt đối H0 đúng".
   - Tránh ngụy biện con bạc (Gambler's Fallacy): một số lâu chưa về không làm tăng xác suất kỳ tới.
   - Khi quét đồng thời 100 bộ số (00-99), luôn dùng "run_independence_diagnostics" với diagnosticType="multi_number_scan" để áp dụng hiệu chỉnh Benjamini-Hochberg FDR.
5. Trình bày báo cáo bằng tiếng Việt rõ ràng, súc tích, có cấu trúc Markdown (Mục tiêu & Phạm vi dữ liệu, Kết quả từ công cụ, Diễn giải thống kê, Giới hạn).`;

const MAX_TOTAL_TOKENS = 16000;
const WALL_CLOCK_TIMEOUT_MS = 30000;

@Injectable()
export class ResearchAgentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly toolRegistry: ToolRegistryService,
    @Inject(LLM_PROVIDER_TOKEN) private readonly llmProvider: LlmProviderPort,
  ) {}

  async listSessions(limit = 20) {
    const safeLimit = Math.min(Math.max(1, Number(limit) || 20), 100);
    return this.prisma.agentSession.findMany({
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
      include: {
        _count: { select: { messages: true, toolExecutions: true, reports: true } },
      },
    });
  }

  async getSessionDetail(sessionId: string) {
    const session = await this.prisma.agentSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
        toolExecutions: { orderBy: { createdAt: 'asc' } },
        reports: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!session) {
      throw new NotFoundException(`Agent session "${sessionId}" không tồn tại`);
    }
    return session;
  }

  async ask(rawInput: unknown) {
    const parsed = AskResearchAgentSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.flatten());
    }
    const { question, maxIterations, maxToolCalls } = parsed.data;
    const startedMs = Date.now();

    const session = await this.prisma.agentSession.create({
      data: {
        status: 'running',
        messages: {
          create: {
            role: 'user',
            content: question,
          },
        },
      },
    });

    // Bước 1: Deterministic Fast Refusal Policy Guard (0 LLM call)
    const policy = evaluatePolicyGuard(question, {
      allowLocalHeuristics: process.env.ENABLE_LOCAL_HEURISTICS === 'true',
    });
    if (!policy.allowed) {
      await this.prisma.$transaction([
        this.prisma.agentMessage.create({
          data: {
            sessionId: session.id,
            role: 'assistant',
            content: policy.refusalMessage ?? '',
            metadata: {
              refused: true,
              matchedRule: policy.matchedRule,
            } as Prisma.InputJsonValue,
          },
        }),
        this.prisma.agentSession.update({
          where: { id: session.id },
          data: { status: 'refused' },
        }),
      ]);

      return {
        sessionId: session.id,
        status: 'refused',
        matchedPolicyRule: policy.matchedRule,
        reportId: null,
        answerMarkdown: policy.refusalMessage,
        toolExecutions: [],
        usage: { promptTokens: 0, completionTokens: 0 },
        durationMs: Date.now() - startedMs,
      };
    }

    // Bước 2: Hybrid Bounded Agent Loop với Gemini Interactions API
    const tools = this.toolRegistry.getGeminiFunctionDeclarations();
    const allToolOutcomes: ToolExecutionOutcome[] = [];
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let modelName: string | null = null;
    let previousInteractionId: string | undefined;
    let nextInput: string | LlmToolResultInput[] = question;
    let finalText = '';
    let budgetExceededReason: string | null = null;

    try {
      for (let iter = 0; iter < maxIterations; iter++) {
        if (Date.now() - startedMs > WALL_CLOCK_TIMEOUT_MS) {
          budgetExceededReason = `Vượt quá giới hạn thời gian (${WALL_CLOCK_TIMEOUT_MS}ms).`;
          break;
        }
        if (totalPromptTokens + totalCompletionTokens >= MAX_TOTAL_TOKENS) {
          budgetExceededReason = `Vượt quá ngân sách token (${MAX_TOTAL_TOKENS}).`;
          break;
        }

        const turn = await this.llmProvider.runTurn({
          systemInstruction: AGENT_SYSTEM_INSTRUCTION,
          input: nextInput,
          tools,
          previousInteractionId,
        });

        modelName = turn.modelName;
        previousInteractionId = turn.interactionId || previousInteractionId;
        totalPromptTokens += turn.usage.promptTokens;
        totalCompletionTokens += turn.usage.completionTokens;

        if (turn.toolCalls.length === 0) {
          finalText = turn.text ?? '';
          break;
        }

        // Thực thi song song các tool calls trong giới hạn maxToolCalls
        const remainingToolBudget = maxToolCalls - allToolOutcomes.length;
        if (remainingToolBudget <= 0) {
          budgetExceededReason = `Vượt quá giới hạn số lần gọi tool (${maxToolCalls}).`;
          break;
        }

        const batchCalls = turn.toolCalls.slice(0, remainingToolBudget);
        const batchOutcomes = await Promise.all(
          batchCalls.map((call) =>
            this.toolRegistry.executeTool({
              sessionId: session.id,
              toolName: call.name,
              rawArgs: call.arguments,
            }),
          ),
        );

        allToolOutcomes.push(...batchOutcomes);

        // Chuẩn bị function_result trả lại cho Gemini Interactions API ở vòng kế tiếp
        nextInput = batchCalls.map((call, idx) => {
          const outcome = batchOutcomes[idx];
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(
              outcome.status === 'succeeded'
                ? { toolExecutionId: outcome.toolExecutionId, data: outcome.output }
                : { toolExecutionId: outcome.toolExecutionId, error: outcome.error },
            ),
          };
        });
      }

      if (!finalText) {
        finalText = budgetExceededReason
          ? `Phiên nghiên cứu dừng sớm do chạm giới hạn thực thi: ${budgetExceededReason}`
          : 'Phiên nghiên cứu đã hoàn tất các bước gọi công cụ nhưng chưa nhận được phần tổng hợp văn bản cuối cùng.';
      }

      // Bước 3: Deterministic Verification & Provenance Grounding
      const verification = verifyAndGroundReport({
        rawReportText: finalText,
        toolOutcomes: allToolOutcomes,
      });

      const firstAnalysisRunId = allToolOutcomes
        .map((t) => (t.output as Record<string, unknown> | undefined)?.analysisRunId)
        .find((id): id is string => typeof id === 'string');

      const report = await this.prisma.report.create({
        data: {
          sessionId: session.id,
          analysisRunId: firstAnalysisRunId ?? null,
          title: question.slice(0, 180),
          reportMarkdown: verification.groundedReportMarkdown,
        },
      });

      const finalStatus = budgetExceededReason ? 'failed_budget_exceeded' : 'completed';

      await this.prisma.$transaction([
        this.prisma.agentMessage.create({
          data: {
            sessionId: session.id,
            role: 'assistant',
            content: verification.groundedReportMarkdown,
            metadata: {
              reportId: report.id,
              verificationPassed: verification.passed,
              warnings: verification.warnings,
            } as Prisma.InputJsonValue,
          },
        }),
        this.prisma.agentSession.update({
          where: { id: session.id },
          data: {
            status: finalStatus,
            modelName,
            totalPromptTokens,
            totalCompletionTokens,
          },
        }),
      ]);

      return {
        sessionId: session.id,
        status: finalStatus,
        modelName,
        reportId: report.id,
        verificationPassed: verification.passed,
        warnings: verification.warnings,
        answerMarkdown: verification.groundedReportMarkdown,
        toolExecutions: allToolOutcomes.map((t) => ({
          toolExecutionId: t.toolExecutionId,
          toolName: t.toolName,
          toolVersion: t.toolVersion,
          status: t.status,
          durationMs: t.durationMs,
        })),
        usage: {
          promptTokens: totalPromptTokens,
          completionTokens: totalCompletionTokens,
        },
        durationMs: Date.now() - startedMs,
      };
    } catch (error) {
      await this.prisma.agentSession.update({
        where: { id: session.id },
        data: {
          status: 'failed',
          modelName,
          totalPromptTokens,
          totalCompletionTokens,
        },
      });
      throw error;
    }
  }
}
