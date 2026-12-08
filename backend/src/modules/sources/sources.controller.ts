import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SourcesService } from './sources.service';

@ApiTags('Sources & Calendar')
@Controller('sources')
export class SourcesController {
  constructor(private readonly sourcesService: SourcesService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách các nguồn dữ liệu XSMB' })
  listSources() {
    return this.sourcesService.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Tạo hoặc cập nhật một nguồn dữ liệu XSMB' })
  upsertSource(@Body() body: unknown) {
    return this.sourcesService.upsertSource(body);
  }

  @Get('calendar-exceptions')
  @ApiOperation({ summary: 'Danh sách các ngày nghỉ mở thưởng hợp lệ (lễ/Tết/COVID)' })
  @ApiQuery({ name: 'fromDate', required: false, example: '2020-01-01' })
  @ApiQuery({ name: 'toDate', required: false, example: '2026-12-31' })
  listCalendarExceptions(
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    return this.sourcesService.listCalendarExceptions(fromDate, toDate);
  }

  @Post('calendar-exceptions')
  @ApiOperation({ summary: 'Thêm hoặc cập nhật ngày nghỉ mở thưởng hợp lệ' })
  upsertCalendarException(@Body() body: unknown) {
    return this.sourcesService.upsertCalendarException(body);
  }
}
