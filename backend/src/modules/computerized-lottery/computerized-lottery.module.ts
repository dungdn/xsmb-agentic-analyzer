import { Module } from '@nestjs/common';
import { ComputerizedLotteryController } from './computerized-lottery.controller';
import { ComputerizedLotteryService } from './computerized-lottery.service';

@Module({
  controllers: [ComputerizedLotteryController],
  providers: [ComputerizedLotteryService],
  exports: [ComputerizedLotteryService],
})
export class ComputerizedLotteryModule {}
