import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { DataQualityService } from './data-quality.service';

@ApiTags('Data Quality')
@Controller('data-quality')
export class DataQualityController {
  constructor(private readonly dataQualityService: DataQualityService) {}

  @Get('coverage')
  @ApiOperation({
    summary: 'Kiểm tra độ phủ ngày quay trong khoảng thời gian (đã loại trừ ngày nghỉ lễ/Tết)',
  })
  @ApiQuery({ name: 'fromDate', required: true, example: '2025-01-01' })
  @ApiQuery({ name: 'toDate', required: true, example: '2025-12-31' })
  auditCoverage(@Query('fromDate') fromDate: string, @Query('toDate') toDate: string) {
    return this.dataQualityService.auditDateCoverage(fromDate, toDate);
  }

  @Get('issues')
  @ApiOperation({ summary: 'Danh sách cảnh báo / lỗi chất lượng dữ liệu đã ghi nhận' })
  @ApiQuery({ name: 'severity', required: false, enum: ['info', 'warning', 'error'] })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  listIssues(@Query('severity') severity?: string, @Query('limit') limit?: string) {
    return this.dataQualityService.listIssues(severity, limit ? Number(limit) : 50);
  }
}
