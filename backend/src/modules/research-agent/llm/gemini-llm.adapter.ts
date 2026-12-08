import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { GoogleGenAI } from '@google/genai';
import { LlmProviderPort, LlmToolCall, LlmTurnRequest, LlmTurnResponse } from './llm-provider.port';

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

@Injectable()
export class GeminiLlmAdapter implements LlmProviderPort {
  private client: GoogleGenAI | null = null;

  private getClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'your-gemini-api-key-here') {
      throw new ServiceUnavailableException(
        'Chưa cấu hình GEMINI_API_KEY hợp lệ trong backend/.env để gọi Google Gemini API.',
      );
    }
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey });
    }
    return this.client;
  }

  async runTurn(request: LlmTurnRequest): Promise<LlmTurnResponse> {
    const ai = this.getClient();
    const modelName = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;

    // Dùng Interactions API hiện đại của @google/genai >= 3.5.0
    const interaction: any = await (ai.interactions as any).create({
      model: modelName,
      system_instruction: request.systemInstruction,
      input: request.input,
      tools: request.tools,
      ...(request.previousInteractionId
        ? { previous_interaction_id: request.previousInteractionId }
        : {}),
    });

    const steps: any[] = Array.isArray(interaction?.steps)
      ? interaction.steps
      : Array.isArray(interaction?.outputs)
        ? interaction.outputs
        : [];

    const toolCalls: LlmToolCall[] = [];
    for (const step of steps) {
      if (step?.type === 'function_call' && step?.name) {
        toolCalls.push({
          id: String(step.id ?? `${step.name}_${toolCalls.length}`),
          name: String(step.name),
          arguments:
            step.arguments && typeof step.arguments === 'object'
              ? (step.arguments as Record<string, unknown>)
              : {},
        });
      }
    }

    const usage = interaction?.usage ?? {};
    const promptTokens = Number(usage.total_input_tokens ?? usage.input_tokens ?? 0);
    const completionTokens = Number(usage.total_output_tokens ?? usage.output_tokens ?? 0);

    return {
      interactionId: String(interaction?.id ?? ''),
      modelName,
      text: typeof interaction?.output_text === 'string' ? interaction.output_text : null,
      toolCalls,
      usage: { promptTokens, completionTokens },
    };
  }
}
