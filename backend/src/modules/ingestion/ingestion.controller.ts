import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IngestionService } from './ingestion.service';

@ApiTags('Ingestion')
@Controller('ingestion')
export class IngestionController {
  constructor(private readonly ingestionService: IngestionService) {}

  @Get('runs')
  @ApiOperation({ summary: 'Lịch sử các lần thu thập / import dữ liệu' })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  listRuns(@Query('limit') limit?: string) {
    return this.ingestionService.listRuns(limit ? Number(limit) : 20);
  }

  @Post('import-csv')
  @ApiOperation({
    summary: 'Import dữ liệu lịch sử XSMB từ file CSV (mặc định backend/data/xsmb.csv)',
  })
  importCsv(@Body() body?: { filePath?: string }) {
    return this.ingestionService.importCsvFile({ filePath: body?.filePath });
  }

  @Post('sync-rss')
  @ApiOperation({
    summary: 'Đồng bộ kết quả XSMB mới nhất từ RSS feed (tuân thủ mốc sau 19:00 UTC+7)',
  })
  syncRss(@Body() body?: { feedUrl?: string; forceBeforeCutoff?: boolean }) {
    return this.ingestionService.syncFromRss({
      feedUrl: body?.feedUrl,
      forceBeforeCutoff: body?.forceBeforeCutoff,
    });
  }
}
