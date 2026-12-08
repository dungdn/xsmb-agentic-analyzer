import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { MODERN_TOTAL_PRIZES, XSMB_TIMEZONE } from '../../common/domain/xsmb-prizes';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Kiểm tra trạng thái dịch vụ API' })
  check() {
    return {
      status: 'ok',
      service: 'xsmb-research-backend',
      timezone: XSMB_TIMEZONE,
      expectedPrizesPerDraw: MODERN_TOTAL_PRIZES,
      timestamp: new Date().toISOString(),
    };
  }
}
