import { z } from 'zod';

export interface ToolJsonSchemaParameters {
  type: 'object';
  properties: Record<string, unknown>;
  required?: string[];
}

export interface RegisteredTool<TInput = unknown, TOutput = unknown> {
  name: string;
  version: string;
  description: string;
  deterministic: boolean;
  timeoutMs: number;
  inputSchema: z.ZodType<TInput>;
  jsonSchemaParameters: ToolJsonSchemaParameters;
  execute: (input: TInput) => Promise<TOutput>;
}

export interface ToolExecutionOutcome {
  toolExecutionId: string;
  toolName: string;
  toolVersion: string;
  status: 'succeeded' | 'failed' | 'timeout' | 'validation_error';
  durationMs: number;
  output?: unknown;
  error?: string;
}
