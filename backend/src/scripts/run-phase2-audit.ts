import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { AnalyticsService } from '../modules/analytics/analytics.service';
import { StatisticalTestsService } from '../modules/statistical-tests/statistical-tests.service';

async function run(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const stats = app.get(StatisticalTestsService);
    const analytics = app.get(AnalyticsService);

    const fromDate = '2005-10-01';
    const toDate = '2026-12-04';

    const [chi2Db, runsEvenOdd, acfDb, multiScanAll27, gap68] = await Promise.all([
      stats.runUniformityChiSquare({ fromDate, toDate, prizeCodes: ['DB'], mode: 'last2' }),
      stats.runRunsTest({ fromDate, toDate, dichotomy: 'even_odd' }),
      stats.runAutocorrelation({ fromDate, toDate, maxLag: 10 }),
      stats.runMultiNumberScan({ fromDate, toDate, scope: 'ALL_27_PRIZES' }),
      analytics.runInterArrivalGapAnalysis({
        fromDate,
        toDate,
        targetNumber: '68',
        scope: 'ALL_27_PRIZES',
      }),
    ]);

    console.log(
      JSON.stringify(
        {
          period: `${fromDate} -> ${toDate}`,
          chiSquareDbLast2: {
            analysisRunId: chi2Db.analysisRunId,
            N: chi2Db.result.totalObservations,
            statistic: Number(chi2Db.result.statistic.toFixed(4)),
            df: chi2Db.result.degreesOfFreedom,
            pValue: Number(chi2Db.result.pValue.toFixed(4)),
            rejectNull: chi2Db.result.rejectNull,
          },
          runsTestDbEvenOdd: {
            analysisRunId: runsEvenOdd.analysisRunId,
            n: runsEvenOdd.result.n,
            observedRuns: runsEvenOdd.result.observedRuns,
            expectedRuns: Number(runsEvenOdd.result.expectedRuns.toFixed(2)),
            zStatistic: Number(runsEvenOdd.result.zStatistic.toFixed(4)),
            pValue: Number(runsEvenOdd.result.pValue.toFixed(4)),
            rejectNull: runsEvenOdd.result.rejectNull,
          },
          ljungBoxDbLag10: {
            analysisRunId: acfDb.analysisRunId,
            ljungBoxQ: Number(acfDb.result.ljungBoxQ.toFixed(4)),
            pValue: Number(acfDb.result.pValue.toFixed(4)),
            rejectNull: acfDb.result.rejectNull,
          },
          multiNumberScanAll27: {
            analysisRunId: multiScanAll27.analysisRunId,
            totalDraws: multiScanAll27.result.totalTrials,
            expectedProb: Number(multiScanAll27.result.expectedProbability.toFixed(6)),
            rawSignificantCount: multiScanAll27.result.rawSignificantCount,
            fdrSignificantCount: multiScanAll27.result.fdrSignificantCount,
            bonferroniSignificantCount: multiScanAll27.result.bonferroniSignificantCount,
          },
          sampleGapNumber68All27: {
            analysisRunId: gap68.analysisRunId,
            hitDrawCount: gap68.result.hitDrawCount,
            empiricalRate: Number(gap68.result.empiricalDrawHitRate.toFixed(5)),
            theoreticalRate: Number(gap68.result.theoreticalDrawHitRate.toFixed(5)),
            meanGap: Number((gap68.result.gapStats.meanGap ?? 0).toFixed(3)),
            theoreticalMeanGap: Number(gap68.result.gapStats.theoreticalMeanGap.toFixed(3)),
          },
        },
        null,
        2,
      ),
    );
  } finally {
    await app.close();
  }
}

void run().catch((err) => {
  console.error(err);
  process.exit(1);
});
