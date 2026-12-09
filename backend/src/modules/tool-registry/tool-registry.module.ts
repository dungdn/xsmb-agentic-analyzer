import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module';
import { DataQualityModule } from '../data-quality/data-quality.module';
import { HeuristicsModule } from '../heuristics/heuristics.module';
import { ResultsModule } from '../results/results.module';
import { StatisticalTestsModule } from '../statistical-tests/statistical-tests.module';
import { ToolRegistryController } from './tool-registry.controller';
import { ToolRegistryService } from './tool-registry.service';

@Module({
  imports: [ResultsModule, DataQualityModule, AnalyticsModule, StatisticalTestsModule, HeuristicsModule],
  controllers: [ToolRegistryController],
  providers: [ToolRegistryService],
  exports: [ToolRegistryService],
})
export class ToolRegistryModule {}
