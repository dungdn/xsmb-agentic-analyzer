import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';

@ApiTags('Reports')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get()
  @ApiOperation({ summary: 'Danh sách các báo cáo nghiên cứu đã sinh' })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  listReports(@Query('limit') limit?: string) {
    return this.reportsService.listReports(limit ? Number(limit) : 20);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết báo cáo Markdown kèm liên kết dataset_snapshot & session' })
  getReport(@Param('id') id: string) {
    return this.reportsService.getReportById(id);
  }
}
