import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { ComputerizedLotteryService } from '../modules/computerized-lottery/computerized-lottery.service';

async function run(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const svc = app.get(ComputerizedLotteryService);
    const syncRes = await svc.syncTt4FromXskt(200);
    const [summary, suggestions, backtest] = await Promise.all([
      svc.getTt4Summary(),
      svc.getTt4Suggestions(),
      svc.runTt4Backtest(),
    ]);
    console.log(
      JSON.stringify(
        {
          syncRes,
          totalDraws: summary.totalDraws,
          range: `${summary.earliestDrawDate} -> ${summary.latestDrawDate}`,
          topNumbers: suggestions.recommendedNumbers.slice(0, 3),
          backtest: {
            evaluatedDraws: backtest.evaluatedDraws,
            winningTicketsCount: backtest.winningTicketsCount,
            any2OrBetterHitRatePct: Number((backtest.any2OrBetterHitRate * 100).toFixed(2)),
            baselinePct: Number((backtest.any2OrBetterBaselineRate * 100).toFixed(2)),
            pValue: backtest.any2OrBetterPValue,
            empiricalReturnMultiple: backtest.empiricalReturnMultiple,
            theoreticalReturnMultiple: backtest.theoreticalReturnMultiple,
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
