import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { ComputerizedLotteryService } from '../modules/computerized-lottery/computerized-lottery.service';

async function run(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const svc = app.get(ComputerizedLotteryService);
    const syncRes = await svc.syncDt123FromXskt(200);
    const [summary, suggestions, backtest] = await Promise.all([
      svc.getDt123Summary(),
      svc.getDt123Suggestions(),
      svc.runDt123Backtest(),
    ]);
    console.log(
      JSON.stringify(
        {
          syncRes,
          totalDraws: summary.totalDraws,
          range: `${summary.earliestDrawDate} -> ${summary.latestDrawDate}`,
          topTickets: suggestions.recommendedTickets,
          backtest: {
            evaluatedDraws: backtest.evaluatedDraws,
            part1HitRate: Number((backtest.part1HitRate * 100).toFixed(2)),
            part1PValue: backtest.part1PValue,
            part2Hits: backtest.part2Hits,
            part3Hits: backtest.part3Hits,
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
