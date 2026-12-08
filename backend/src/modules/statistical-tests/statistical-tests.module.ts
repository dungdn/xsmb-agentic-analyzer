import { Module } from '@nestjs/common';
import { ResultsModule } from '../results/results.module';
import { StatisticalTestsController } from './statistical-tests.controller';
import { StatisticalTestsService } from './statistical-tests.service';

@Module({
  imports: [ResultsModule],
  controllers: [StatisticalTestsController],
  providers: [StatisticalTestsService],
  exports: [StatisticalTestsService],
})
export class StatisticalTestsModule {}
