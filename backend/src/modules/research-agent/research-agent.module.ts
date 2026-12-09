import { Module } from '@nestjs/common';
import { ToolRegistryModule } from '../tool-registry/tool-registry.module';
import { GeminiLlmAdapter } from './llm/gemini-llm.adapter';
import { LLM_PROVIDER_TOKEN } from './llm/llm-provider.port';
import { ResearchAgentController } from './research-agent.controller';
import { ResearchAgentService } from './research-agent.service';

@Module({
  imports: [ToolRegistryModule],
  controllers: [ResearchAgentController],
  providers: [
    GeminiLlmAdapter,
    {
      provide: LLM_PROVIDER_TOKEN,
      useExisting: GeminiLlmAdapter,
    },
    ResearchAgentService,
  ],
  exports: [ResearchAgentService],
})
export class ResearchAgentModule {}
