import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { HeuristicsService } from './heuristics.service';

@ApiTags('Local Heuristics & Backtest (ADR-012)')
@Controller('heuristics')
export class HeuristicsController {
  constructor(private readonly heuristicsService: HeuristicsService) {}

  @Get('rules')
  @ApiOperation({ summary: 'Danh sách 22 quy tắc soi cầu xác định (Lô, Đề 2 số, Đề 3 càng, GĐB Kép & Markov)' })
  listRules() {
    return this.heuristicsService.listRules();
  }

  @Get('suggestions')
  @ApiOperation({
    summary:
      'Tổng hợp bộ số tham khảo Lô, Đề 2 số, Đề 3 càng theo 1 ngày (startDate = endDate) hoặc dải nhiều ngày (7/14/21 ngày)',
  })
  @ApiQuery({ name: 'asOfDate', required: false, example: '2026-12-09' })
  @ApiQuery({ name: 'startDate', required: false, example: '2026-12-03' })
  @ApiQuery({ name: 'endDate', required: false, example: '2026-12-09' })
  @ApiQuery({ name: 'excludeWeakRules', required: false, example: 'false' })
  getSuggestions(
    @Query('asOfDate') asOfDate?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('excludeWeakRules') excludeWeakRules?: string,
  ) {
    const parsedExclude = excludeWeakRules === 'true' || excludeWeakRules === '1';
    return this.heuristicsService.getSuggestions(asOfDate, {
      startDate,
      endDate,
      excludeWeakRules: parsedExclude,
    });
  }

  @Post('backtest')
  @ApiOperation({
    summary:
      'Chạy Walk-Forward Backtest đối chiếu tỷ lệ trúng thực tế vs xác suất ngẫu nhiên lý thuyết cho 22 quy tắc đơn lẻ',
  })
  runBacktest(@Body() body: unknown) {
    return this.heuristicsService.runBacktest(body);
  }

  @Post('backtest-ensemble')
  @ApiOperation({
    summary:
      'Chạy End-to-End Walk-Forward Backtest đánh giá trực tiếp độ chính xác của bộ Top 3 Lô / Top 2 Đề / Top 2 Ba càng',
  })
  runEnsembleBacktest(@Body() body: unknown) {
    return this.heuristicsService.runEnsembleBacktest(body);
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
    summary: 'Chốt snapshot gợi ý (Top 2 Đề, Top 2 Ba càng, Top 3 Lô) vào Forward-Testing Journal',
  })
  createSnapshot(
    @Body()
    body?: {
      asOfDate?: string;
      startDate?: string;
      endDate?: string;
      excludeWeakRules?: boolean;
    },
  ) {
    return this.heuristicsService.createJournalSnapshot(body?.asOfDate, {
      startDate: body?.startDate,
      endDate: body?.endDate,
      excludeWeakRules: body?.excludeWeakRules,
    });
  }

  @Post('journal/reconcile')
  @ApiOperation({
    summary: 'Tự động đối soát & chấm điểm tất cả snapshot đang chờ khi có kỳ quay mới',
  })
  reconcileJournal() {
    return this.heuristicsService.reconcileJournalEntries();
  }
}
