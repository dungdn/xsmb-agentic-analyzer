import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ComputerizedLotteryService } from './computerized-lottery.service';

@ApiTags('Computerized Lottery (Điện toán 1-2-3)')
@Controller('computerized/dt123')
export class ComputerizedLotteryController {
  constructor(private readonly service: ComputerizedLotteryService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Tổng quan dữ liệu Điện toán 1-2-3 & 15 kỳ quay gần nhất' })
  getSummary() {
    return this.service.getDt123Summary();
  }

  @Post('sync')
  @ApiOperation({ summary: 'Đồng bộ lịch sử Điện toán 1-2-3 (30 / 90 / 200 kỳ) từ xskt.com.vn' })
  sync(@Body() body?: { days?: 30 | 90 | 200 }) {
    return this.service.syncDt123FromXskt(body?.days ?? 200);
  }

  @Get('analytics')
  @ApiOperation({
    summary: 'Phân tích phân rã theo vị trí chữ số, phân phối tổng Bộ 3 & kiểm định độc lập chéo',
  })
  getAnalytics() {
    return this.service.getDt123Analytics();
  }

  @Get('suggestions')
  @ApiOperation({
    summary: 'Sinh gợi ý tham khảo Bộ 1, Bộ 2, Bộ 3 & Top 3 bộ vé 1-2-3 (Positional Markov)',
  })
  getSuggestions() {
    return this.service.getDt123Suggestions();
  }

  @Post('backtest')
  @ApiOperation({
    summary: 'Walk-Forward Backtest Điện toán 1-2-3 kèm mô phỏng 7 hạng giải thưởng & Expected Value',
  })
  runBacktest() {
    return this.service.runDt123Backtest();
  }

  @Post('backfill')
  @ApiOperation({
    summary:
      'Backfill tự động những ngày còn thiếu của Điện toán 1-2-3 theo khoảng ngày từ xskt.com.vn (tối đa 120 ngày thiếu/lần)',
  })
  backfill(@Body() body: { fromDate: string; toDate: string; delayMs?: number }) {
    return this.service.backfillDt123Range(body);
  }

  @Post('manual')
  @ApiOperation({ summary: 'Nhập hoặc cập nhật thủ công 1 kỳ Điện toán 1-2-3 (YYYY-MM-DD)' })
  upsertManual(
    @Body() body: { drawDate: string; part1: string; part2: string; part3: string },
  ) {
    return this.service.upsertManualDt123(body);
  }
}
