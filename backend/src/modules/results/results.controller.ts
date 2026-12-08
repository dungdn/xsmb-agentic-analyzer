import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PrizeCode } from '../../common/domain/xsmb-prizes';
import { PrizeCodeSchema } from '../../common/schemas/draw.schema';
import { ResultsService } from './results.service';

@ApiTags('Results')
@Controller('results')
export class ResultsController {
  constructor(private readonly resultsService: ResultsService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Tổng quan phạm vi dữ liệu XSMB hiện có trong database' })
  getSummary() {
    return this.resultsService.getDatasetSummary();
  }

  @Get('draws')
  @ApiOperation({ summary: 'Truy vấn danh sách kỳ quay XSMB theo khoảng ngày / giải / 2 số cuối' })
  @ApiQuery({ name: 'fromDate', required: false, example: '2026-01-01' })
  @ApiQuery({ name: 'toDate', required: false, example: '2026-12-04' })
  @ApiQuery({ name: 'prizeCode', required: false, example: 'DB' })
  @ApiQuery({ name: 'last2Digits', required: false, example: '05' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  queryDraws(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('prizeCode') prizeCode?: string,
    @Query('last2Digits') last2Digits?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.resultsService.queryDraws({
      fromDate,
      toDate,
      prizeCode,
      last2Digits,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('draws/:drawDate')
  @ApiOperation({ summary: 'Xem chi tiết 27 giải của một ngày quay XSMB (YYYY-MM-DD)' })
  getDrawByDate(@Param('drawDate') drawDate: string) {
    return this.resultsService.getDrawByDate(drawDate);
  }

  @Get('snapshot')
  @ApiOperation({
    summary: 'Sinh dataset_snapshot có SHA-256 checksum phục vụ tái lập phân tích thống kê',
  })
  @ApiQuery({ name: 'fromDate', required: true, example: '2025-01-01' })
  @ApiQuery({ name: 'toDate', required: true, example: '2025-12-31' })
  @ApiQuery({ name: 'prizeCodes', required: false, example: 'DB,G1' })
  buildSnapshot(
    @Query('fromDate') fromDate: string,
    @Query('toDate') toDate: string,
    @Query('prizeCodes') prizeCodesRaw?: string,
  ) {
    let prizeCodes: PrizeCode[] | undefined;
    if (prizeCodesRaw) {
      const split = prizeCodesRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parsed: PrizeCode[] = [];
      for (const code of split) {
        const res = PrizeCodeSchema.safeParse(code);
        if (!res.success) {
          throw new BadRequestException(`prizeCode không hợp lệ: ${code}`);
        }
        parsed.push(res.data);
      }
      prizeCodes = parsed;
    }

    return this.resultsService.buildDatasetSnapshot({
      fromDate,
      toDate,
      prizeCodes,
    });
  }
}
