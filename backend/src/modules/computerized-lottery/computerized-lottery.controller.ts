import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ComputerizedLotteryService } from './computerized-lottery.service';

@ApiTags('Computerized Lottery (Điện toán 1-2-3 & Thần Tài 4)')
@Controller('computerized')
export class ComputerizedLotteryController {
  constructor(private readonly service: ComputerizedLotteryService) {}

  @Get('dt123/summary')
  @ApiOperation({ summary: 'Tổng quan dữ liệu Điện toán 1-2-3 & 15 kỳ quay gần nhất' })
  getSummary() {
    return this.service.getDt123Summary();
  }

  @Post('dt123/sync')
  @ApiOperation({ summary: 'Đồng bộ lịch sử Điện toán 1-2-3 (30 / 90 / 200 kỳ) từ xskt.com.vn' })
  sync(@Body() body?: { days?: 30 | 90 | 200 }) {
    return this.service.syncDt123FromXskt(body?.days ?? 200);
  }

  @Get('dt123/analytics')
  @ApiOperation({
    summary: 'Phân tích phân rã theo vị trí chữ số, phân phối tổng Bộ 3 & kiểm định độc lập chéo',
  })
  getAnalytics() {
    return this.service.getDt123Analytics();
  }

  @Get('dt123/suggestions')
  @ApiOperation({
    summary:
      'Sinh gợi ý tham khảo Bộ 1, Bộ 2, Bộ 3 & Top 3 bộ vé 1-2-3 theo cửa sổ [startDate..endDate] (mặc định toàn bộ lịch sử <= endDate)',
  })
  @ApiQuery({ name: 'asOfDate', required: false, example: '2026-12-10' })
  @ApiQuery({ name: 'startDate', required: false, example: '2026-10-12' })
  @ApiQuery({ name: 'endDate', required: false, example: '2026-12-10' })
  getSuggestions(
    @Query('asOfDate') asOfDate?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.service.getDt123Suggestions({ asOfDate, startDate, endDate });
  }

  @Post('dt123/backtest')
  @ApiOperation({
    summary: 'Walk-Forward Backtest Điện toán 1-2-3 kèm mô phỏng 7 hạng giải thưởng & Expected Value',
  })
  runBacktest() {
    return this.service.runDt123Backtest();
  }

  @Post('dt123/backfill')
  @ApiOperation({
    summary:
      'Backfill tự động những ngày còn thiếu của Điện toán 1-2-3 theo khoảng ngày từ xskt.com.vn (tối đa 120 ngày thiếu/lần)',
  })
  backfill(@Body() body: { fromDate: string; toDate: string; delayMs?: number }) {
    return this.service.backfillDt123Range(body);
  }

  @Post('dt123/manual')
  @ApiOperation({ summary: 'Nhập hoặc cập nhật thủ công 1 kỳ Điện toán 1-2-3 (YYYY-MM-DD)' })
  upsertManual(
    @Body() body: { drawDate: string; part1: string; part2: string; part3: string },
  ) {
    return this.service.upsertManualDt123(body);
  }

  // ==================== THẦN TÀI 4 (THAN_TAI_4) ====================

  @Get('tt4/summary')
  @ApiOperation({ summary: 'Tổng quan dữ liệu Thần Tài 4 & 15 kỳ quay gần nhất' })
  getTt4Summary() {
    return this.service.getTt4Summary();
  }

  @Post('tt4/sync')
  @ApiOperation({ summary: 'Đồng bộ lịch sử Thần Tài 4 (30 / 90 / 200 kỳ) từ xskt.com.vn' })
  syncTt4(@Body() body?: { days?: 30 | 90 | 200 }) {
    return this.service.syncTt4FromXskt(body?.days ?? 200);
  }

  @Get('tt4/analytics')
  @ApiOperation({ summary: 'Phân tích phân rã 4 vị trí chữ số & phân phối tổng 4 số Thần Tài 4' })
  getTt4Analytics() {
    return this.service.getTt4Analytics();
  }

  @Get('tt4/suggestions')
  @ApiOperation({
    summary:
      'Sinh gợi ý tham khảo 2 số đầu, 2 số cuối & Top 5 bộ 4 số Thần Tài 4 theo cửa sổ [startDate..endDate] (mặc định toàn bộ lịch sử <= endDate)',
  })
  @ApiQuery({ name: 'asOfDate', required: false, example: '2026-12-10' })
  @ApiQuery({ name: 'startDate', required: false, example: '2026-10-12' })
  @ApiQuery({ name: 'endDate', required: false, example: '2026-12-10' })
  getTt4Suggestions(
    @Query('asOfDate') asOfDate?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.service.getTt4Suggestions({ asOfDate, startDate, endDate });
  }

  @Post('tt4/backtest')
  @ApiOperation({
    summary: 'Walk-Forward Backtest Thần Tài 4 kèm mô phỏng 5 hạng giải thưởng (EV lý thuyết 50%)',
  })
  runTt4Backtest() {
    return this.service.runTt4Backtest();
  }

  @Post('tt4/backfill')
  @ApiOperation({ summary: 'Backfill tự động những ngày còn thiếu của Thần Tài 4 theo khoảng ngày' })
  backfillTt4(@Body() body: { fromDate: string; toDate: string; delayMs?: number }) {
    return this.service.backfillTt4Range(body);
  }

  @Post('tt4/manual')
  @ApiOperation({ summary: 'Nhập hoặc cập nhật thủ công 1 kỳ Thần Tài 4 (YYYY-MM-DD)' })
  upsertManualTt4(@Body() body: { drawDate: string; fullCode: string }) {
    return this.service.upsertManualTt4(body);
  }
}
