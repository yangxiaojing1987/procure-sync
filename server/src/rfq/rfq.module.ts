import { Module } from '@nestjs/common';
import { QuoteService } from './quote.service.js';
import { RfqController } from './rfq.controller.js';
import { RfqService } from './rfq.service.js';

@Module({
  controllers: [RfqController],
  providers: [RfqService, QuoteService]
})
export class RfqModule {}
