import { Module } from '@nestjs/common';
import { ResultsModule } from '../results/results.module';
import { HeuristicsController } from './heuristics.controller';
import { HeuristicsService } from './heuristics.service';

@Module({
  imports: [ResultsModule],
  controllers: [HeuristicsController],
  providers: [HeuristicsService],
  exports: [HeuristicsService],
})
export class HeuristicsModule {}
