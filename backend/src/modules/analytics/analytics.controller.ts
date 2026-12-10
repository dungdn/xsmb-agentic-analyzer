import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';

@ApiTags('Analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('runs')
  @ApiOperation({ summary: 'Danh sách các lần chạy phân tích và kiểm định đã lưu vết' })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  listRuns(@Query('limit') limit?: string) {
    return this.analyticsService.listAnalysisRuns(limit ? Number(limit) : 20);
  }

  @Get('frequency')
  @ApiOperation({
    summary: 'Thống kê tần suất thực nghiệm (0-9 hoặc 00-99) kèm khoảng tin cậy Wilson 95%',
  })
  @ApiQuery({ name: 'fromDate', required: true, example: '2020-01-01' })
  @ApiQuery({ name: 'toDate', required: true, example: '2026-12-04' })
  @ApiQuery({ name: 'prizeCodes', required: false, example: 'DB' })
  @ApiQuery({ name: 'mode', required: false, enum: ['last2', 'last_digit'] })
  getFrequency(
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
    @Query('prizeCodes') prizeCodesRaw?: string,
    @Query('mode') mode?: 'last2' | 'last_digit',
  ) {
    return this.analyticsService.runFrequencyAnalysis({
      fromDate,
      toDate,
      prizeCodes: this.analyticsService.parsePrizeCodesParam(prizeCodesRaw),
      mode,
    });
  }

  @Get('gaps')
  @ApiOperation({
    summary: 'Phân tích khoảng cách xuất hiện (inter-arrival gaps) đối chiếu phân phối Geometric(p)',
  })
  @ApiQuery({ name: 'fromDate', required: true, example: '2020-01-01' })
  @ApiQuery({ name: 'toDate', required: true, example: '2026-12-04' })
  @ApiQuery({ name: 'targetNumber', required: true, example: '68' })
  @ApiQuery({ name: 'scope', required: false, enum: ['DB_ONLY', 'ALL_27_PRIZES'] })
  getGaps(
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
    @Query('targetNumber') targetNumber: string,
    @Query('scope') scope?: 'DB_ONLY' | 'ALL_27_PRIZES',
  ) {
    return this.analyticsService.runInterArrivalGapAnalysis({
      fromDate,
      toDate,
      targetNumber,
      scope,
    });
  }

  @Get('rolling-summary')
  @ApiOperation({ summary: 'Tổng hợp trượt theo cửa sổ thời gian cho 2 số cuối Giải Đặc Biệt' })
  @ApiQuery({ name: 'fromDate', required: true, example: '2025-01-01' })
  @ApiQuery({ name: 'toDate', required: true, example: '2026-12-04' })
  @ApiQuery({ name: 'windowSize', required: false, example: 30 })
  @ApiQuery({ name: 'step', required: false, example: 7 })
  getRollingSummary(
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
    @Query('windowSize') windowSize?: string,
    @Query('step') step?: string,
  ) {
    return this.analyticsService.runRollingSummary({
      fromDate,
      toDate,
      windowSize: windowSize ? Number(windowSize) : 30,
      step: step ? Number(step) : 7,
    });
  }

  @Get('heatmap')
  @ApiOperation({
    summary: 'Dữ liệu Heatmap 10x10 (00-99) gồm tần suất, Z-score & Lô gan hiện tại (có lọc theo Đài)',
  })
  @ApiQuery({ name: 'fromDate', required: true, example: '2024-01-01' })
  @ApiQuery({ name: 'toDate', required: true, example: '2026-12-04' })
  @ApiQuery({ name: 'prizeCodes', required: false, example: 'DB,G1,G2,G3,G4,G5,G6,G7' })
  @ApiQuery({ name: 'stationCode', required: false, example: 'ALL' })
  getHeatmap(
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
    @Query('prizeCodes') prizeCodesRaw?: string,
    @Query('stationCode') stationCode?: string,
  ) {
    return this.analyticsService.getHeatmap10x10({
      fromDate,
      toDate,
      prizeCodes: this.analyticsService.parsePrizeCodesParam(prizeCodesRaw),
      stationCode,
    });
  }
}
