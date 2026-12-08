import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { IngestionService } from '../modules/ingestion/ingestion.service';

async function run(): Promise<void> {
  const forceBeforeCutoff = process.argv.includes('--force');
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const ingestion = app.get(IngestionService);
    const summary = await ingestion.syncFromRss({ forceBeforeCutoff });
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await app.close();
  }
}

void run().catch((err) => {
  console.error(err);
  process.exit(1);
});
