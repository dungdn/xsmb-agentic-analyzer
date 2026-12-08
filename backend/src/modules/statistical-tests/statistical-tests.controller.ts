import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { StatisticalTestsService } from './statistical-tests.service';

@ApiTags('Statistical Tests')
@Controller('statistical-tests')
export class StatisticalTestsController {
  constructor(private readonly statisticalTestsService: StatisticalTestsService) {}

  @Post('uniformity-chisquare')
  @ApiOperation({
    summary: 'Kiểm định Chi-Square Goodness-of-Fit về tính phân phối đều (tự kiểm tra E_i >= 5)',
  })
  runUniformity(@Body() body: unknown) {
    return this.statisticalTestsService.runUniformityChiSquare(body);
  }

  @Post('runs-test')
  @ApiOperation({
    summary: 'Kiểm định Wald–Wolfowitz Runs Test đánh giá tính độc lập theo thứ tự thời gian',
  })
  runRunsTest(@Body() body: unknown) {
    return this.statisticalTestsService.runRunsTest(body);
  }

  @Post('autocorrelation')
  @ApiOperation({
    summary: 'Chẩn đoán tự tương quan (ACF + Ljung–Box Q Test) trên chuỗi 2 số cuối Giải Đặc Biệt',
  })
  runAutocorrelation(@Body() body: unknown) {
    return this.statisticalTestsService.runAutocorrelation(body);
  }

  @Post('multi-number-scan')
  @ApiOperation({
    summary: 'Quét kiểm định đồng thời 100 bộ số (00-99) kèm hiệu chỉnh Benjamini–Hochberg FDR & Bonferroni',
  })
  runMultiNumberScan(@Body() body: unknown) {
    return this.statisticalTestsService.runMultiNumberScan(body);
  }
}
