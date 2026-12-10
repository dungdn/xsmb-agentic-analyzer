import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { HeuristicsService } from './heuristics.service';

@ApiTags('Local Heuristics & Backtest (ADR-012)')
@Controller('heuristics')
export class HeuristicsController {
  constructor(private readonly heuristicsService: HeuristicsService) {}

  @Get('rules')
  @ApiOperation({ summary: 'Danh sách 16 quy tắc soi cầu xác định (Lô, Đề 2 số, Đề 3 càng)' })
  listRules() {
    return this.heuristicsService.listRules();
  }

  @Get('suggestions')
  @ApiOperation({
    summary:
      'Tổng hợp bộ số tham khảo Lô, Đề 2 số, Đề 3 càng tại ngày asOfDate (mặc định kỳ mới nhất)',
  })
  @ApiQuery({ name: 'asOfDate', required: false, example: '2026-12-04' })
  getSuggestions(@Query('asOfDate') asOfDate?: string) {
    return this.heuristicsService.getSuggestions(asOfDate);
  }

  @Post('backtest')
  @ApiOperation({
    summary:
      'Chạy Walk-Forward Backtest đối chiếu tỷ lệ trúng thực tế vs xác suất ngẫu nhiên lý thuyết trên dữ liệu lịch sử',
  })
  runBacktest(@Body() body: unknown) {
    return this.heuristicsService.runBacktest(body);
  }

  @Get('journal')
  @ApiOperation({
    summary: 'Danh sách Sổ theo dõi Forward-Testing (Top 2 Đề, Top 2 Ba càng, Top 3 Lô) & thống kê trúng lũy kế',
  })
  @ApiQuery({ name: 'limit', required: false, example: 30 })
  listJournal(@Query('limit') limit?: string) {
    return this.heuristicsService.listJournalEntries(limit ? Number(limit) : 30);
  }

  @Post('journal/snapshot')
  @ApiOperation({
    summary: 'Chốt snapshot gợi ý hôm nay (Top 2 Đề, Top 2 Ba càng, Top 3 Lô) vào Forward-Testing Journal',
  })
  createSnapshot(@Body() body?: { asOfDate?: string }) {
    return this.heuristicsService.createJournalSnapshot(body?.asOfDate);
  }

  @Post('journal/reconcile')
  @ApiOperation({
    summary: 'Tự động đối soát & chấm điểm tất cả snapshot đang chờ khi có kỳ quay mới',
  })
  reconcileJournal() {
    return this.heuristicsService.reconcileJournalEntries();
  }
}
