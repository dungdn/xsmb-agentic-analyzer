import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { DataQualityModule } from './modules/data-quality/data-quality.module';
import { HealthModule } from './modules/health/health.module';
import { IngestionModule } from './modules/ingestion/ingestion.module';
import { ResultsModule } from './modules/results/results.module';
import { SourcesModule } from './modules/sources/sources.module';
import { StatisticalTestsModule } from './modules/statistical-tests/statistical-tests.module';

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
  ],
})
export class AppModule {}
