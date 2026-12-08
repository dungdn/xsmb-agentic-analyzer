export const LLM_PROVIDER_TOKEN = Symbol('LLM_PROVIDER_TOKEN');

export interface LlmToolDeclaration {
  type: 'function';
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface LlmToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface LlmToolResultInput {
  type: 'function_result';
  call_id: string;
  name: string;
  result: string;
}

export interface LlmTurnRequest {
  systemInstruction: string;
  input: string | LlmToolResultInput[];
  tools: LlmToolDeclaration[];
  previousInteractionId?: string;
}

export interface LlmTurnResponse {
  interactionId: string;
  modelName: string;
  text: string | null;
  toolCalls: LlmToolCall[];
  usage: {
    promptTokens: number;
    completionTokens: number;
  };
}

export interface LlmProviderPort {
  runTurn(request: LlmTurnRequest): Promise<LlmTurnResponse>;
}
