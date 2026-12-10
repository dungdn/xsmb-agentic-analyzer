import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { ComputerizedLotteryService } from '../modules/computerized-lottery/computerized-lottery.service';

async function run(): Promise<void> {
  const fromDate = process.argv[2];
  const toDate = process.argv[3];
  const delayMs = process.argv[4] ? Number(process.argv[4]) : 300;

  if (!fromDate || !toDate) {
    console.error('Cách dùng: pnpm exec ts-node src/scripts/backfill-dt123.ts <fromDate> <toDate> [delayMs]');
    console.error('Ví dụ:     pnpm exec ts-node src/scripts/backfill-dt123.ts 2025-01-01 2026-05-23 300');
    process.exit(1);
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'error', 'warn'] });
  try {
    const svc = app.get(ComputerizedLotteryService);
    // CLI cho phép backfill tới 1500 ngày thiếu mỗi lần chạy
    const result = await svc.backfillDt123Range({ fromDate, toDate, delayMs }, 1500);
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await app.close();
  }
}

void run().catch((err) => {
  console.error(err);
  process.exit(1);
});
