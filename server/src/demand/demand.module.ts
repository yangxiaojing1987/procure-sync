import { Module } from '@nestjs/common';
import { NotifyModule } from '../notify/notify.module.js';
import { DemandController } from './demand.controller.js';
import { DemandService } from './demand.service.js';

@Module({
  imports: [NotifyModule],
  controllers: [DemandController],
  providers: [DemandService],
})
export class DemandModule {}
