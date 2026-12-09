import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { HeuristicsService } from '../modules/heuristics/heuristics.service';

async function run(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const heuristics = app.get(HeuristicsService);
    const [suggestions, backtest] = await Promise.all([
      heuristics.getSuggestions('2026-12-04'),
      heuristics.runBacktest({ fromDate: '2005-10-01', toDate: '2026-12-04' }),
    ]);

    console.log(
      JSON.stringify(
        {
          asOfDate: suggestions.asOfDate,
          topLo: suggestions.loSuggestions.slice(0, 5),
          topDe: suggestions.deSuggestions.slice(0, 5),
          topCangDigits: suggestions.cangDigitConfluence.slice(0, 3),
          topDe3Cang: suggestions.de3CangSuggestions.slice(0, 6),
          backtestSummary: backtest.summary,
          metrics: backtest.metrics.map((m) => ({
            ruleId: m.ruleId,
            category: m.category,
            frame: m.frameDays,
            triggers: m.triggers,
            avgCand: Number(m.avgCandidatesPerTrigger.toFixed(1)),
            empiricalPct: Number((m.empiricalHitRate * 100).toFixed(2)),
            baselinePct: Number((m.theoreticalBaselineRate * 100).toFixed(2)),
            diffPct: Number((m.diffVsBaseline * 100).toFixed(2)),
            pValue: Number(m.pValue.toFixed(4)),
          })),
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
