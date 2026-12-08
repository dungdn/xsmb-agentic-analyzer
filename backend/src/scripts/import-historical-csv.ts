import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { IngestionService } from '../modules/ingestion/ingestion.service';

async function run(): Promise<void> {
  const filePathArg = process.argv[2];
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const ingestion = app.get(IngestionService);
    const summary = await ingestion.importCsvFile({ filePath: filePathArg });
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await app.close();
  }
}

void run().catch((err) => {
  console.error(err);
  process.exit(1);
});
