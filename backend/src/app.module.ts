import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ComputerizedLotteryModule } from './modules/computerized-lottery/computerized-lottery.module';
import { DataQualityModule } from './modules/data-quality/data-quality.module';
import { HealthModule } from './modules/health/health.module';
import { HeuristicsModule } from './modules/heuristics/heuristics.module';
import { IngestionModule } from './modules/ingestion/ingestion.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ResearchAgentModule } from './modules/research-agent/research-agent.module';
import { ResultsModule } from './modules/results/results.module';
import { SourcesModule } from './modules/sources/sources.module';
import { StatisticalTestsModule } from './modules/statistical-tests/statistical-tests.module';
import { ToolRegistryModule } from './modules/tool-registry/tool-registry.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    PrismaModule,
    HealthModule,
    SourcesModule,
    DataQualityModule,
    IngestionModule,
    ResultsModule,
    AnalyticsModule,
    StatisticalTestsModule,
    HeuristicsModule,
    ComputerizedLotteryModule,
    ToolRegistryModule,
    ResearchAgentModule,
    ReportsModule,
  ],
})
export class AppModule {}
