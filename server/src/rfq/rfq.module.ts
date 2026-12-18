import { Module } from '@nestjs/common';
import { QuoteService } from './quote.service.js';
import { RfqController } from './rfq.controller.js';
import { RfqDeadlineTask } from './rfq-deadline.task.js';
import { RfqService } from './rfq.service.js';

@Module({
  controllers: [RfqController],
  providers: [RfqService, QuoteService, RfqDeadlineTask]
})
export class RfqModule {}
