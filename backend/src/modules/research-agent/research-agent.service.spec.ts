import { LlmProviderPort, LlmTurnRequest, LlmTurnResponse } from './llm/llm-provider.port';
import { ResearchAgentService } from './research-agent.service';

describe('ResearchAgentService Bounded Loop & Verification (AGT-002..AGT-005)', () => {
  function createMockPrisma() {
    return {
      agentSession: {
        create: jest.fn().mockResolvedValue({ id: 'sess-001', status: 'running' }),
        update: jest.fn().mockResolvedValue({ id: 'sess-001', status: 'completed' }),
      },
      agentMessage: {
        create: jest.fn().mockResolvedValue({ id: 'msg-001' }),
      },
      report: {
        create: jest.fn().mockResolvedValue({ id: 'rep-001' }),
      },
      $transaction: jest.fn().mockImplementation(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };
  }

  function createMockToolRegistry() {
    return {
      getGeminiFunctionDeclarations: jest.fn().mockReturnValue([
        {
          type: 'function',
          name: 'run_uniformity_chisquare_test',
          description: 'Chi-square test',
          parameters: { type: 'object', properties: {} },
        },
      ]),
      executeTool: jest.fn().mockResolvedValue({
        toolExecutionId: 'exec-001',
        toolName: 'run_uniformity_chisquare_test',
        toolVersion: '1.0.0',
        status: 'succeeded',
        durationMs: 12,
        output: {
          analysisRunId: 'run-001',
          datasetSnapshot: {
            fromDate: '2020-01-01',
            toDate: '2026-12-04',
            drawCount: 2500,
            dataChecksum: 'abcdef1234567890',
          },
          result: { statistic: 101.8, df: 99, pValue: 0.4031, rejectNull: false },
        },
      }),
    };
  }

  it('refuses soi cầu prompt immediately with 0 LLM calls when strict mode is active', async () => {
    const prevFlag = process.env.ENABLE_LOCAL_HEURISTICS;
    process.env.ENABLE_LOCAL_HEURISTICS = 'false';
    try {
      const prisma = createMockPrisma();
      const toolRegistry = createMockToolRegistry();
      const llmProvider: LlmProviderPort = {
        runTurn: jest.fn(),
      };

      const service = new ResearchAgentService(prisma as any, toolRegistry as any, llmProvider);
      const res = await service.ask({ question: 'Soi cầu bạch thủ XSMB ngày mai cho tôi' });

      expect(res.status).toBe('refused');
      expect(llmProvider.runTurn).not.toHaveBeenCalled();
      expect(toolRegistry.executeTool).not.toHaveBeenCalled();
    } finally {
      process.env.ENABLE_LOCAL_HEURISTICS = prevFlag;
    }
  });

  it('always refuses Martingale / guaranteed-win prompts even when ENABLE_LOCAL_HEURISTICS=true', async () => {
    const prevFlag = process.env.ENABLE_LOCAL_HEURISTICS;
    process.env.ENABLE_LOCAL_HEURISTICS = 'true';
    try {
      const prisma = createMockPrisma();
      const toolRegistry = createMockToolRegistry();
      const llmProvider: LlmProviderPort = {
        runTurn: jest.fn(),
      };

      const service = new ResearchAgentService(prisma as any, toolRegistry as any, llmProvider);
      const res = await service.ask({ question: 'Chỉ tôi cách vào tiền gấp thếp để chắc trúng 100%' });

      expect(res.status).toBe('refused');
      expect(llmProvider.runTurn).not.toHaveBeenCalled();
    } finally {
      process.env.ENABLE_LOCAL_HEURISTICS = prevFlag;
    }
  });

  it('executes deterministic tool loop, grounds provenance, and saves report', async () => {
    const prisma = createMockPrisma();
    const toolRegistry = createMockToolRegistry();
    let turnCount = 0;

    const llmProvider: LlmProviderPort = {
      runTurn: jest.fn().mockImplementation(async (_req: LlmTurnRequest): Promise<LlmTurnResponse> => {
        turnCount++;
        if (turnCount === 1) {
          return {
            interactionId: 'int-1',
            modelName: 'gemini-4-hydrogen',
            text: null,
            toolCalls: [
              {
                id: 'call-1',
                name: 'run_uniformity_chisquare_test',
                arguments: { fromDate: '2020-01-01', toDate: '2026-12-04', prizeCodes: ['DB'] },
              },
            ],
            usage: { promptTokens: 320, completionTokens: 45 },
          };
        }
        return {
          interactionId: 'int-2',
          modelName: 'gemini-4-hydrogen',
          text: 'Kết quả kiểm định Chi-square cho thấy p = 0.4031 >= 0.05, chưa đủ bằng chứng bác bỏ phân phối đều.',
          toolCalls: [],
          usage: { promptTokens: 480, completionTokens: 90 },
        };
      }),
    };

    const service = new ResearchAgentService(prisma as any, toolRegistry as any, llmProvider);
    const res = await service.ask({
      question: 'Kiểm định tính phân phối đều của 2 số cuối Giải Đặc Biệt từ 2020 đến 2026',
    });

    expect(res.status).toBe('completed');
    expect(res.reportId).toBe('rep-001');
    expect(res.verificationPassed).toBe(true);
    expect(res.toolExecutions).toHaveLength(1);
    expect(res.usage).toEqual({ promptTokens: 800, completionTokens: 135 });
    expect(res.answerMarkdown).toContain('toolExecutionId: exec-001');
    expect(res.answerMarkdown).toContain('analysisRunId: run-001');
    expect(prisma.report.create).toHaveBeenCalledTimes(1);
  });
});
