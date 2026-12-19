import { Module } from '@nestjs/common';
import { MaterialModule } from '../material/material.module.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';

@Module({
  imports: [MaterialModule],
  controllers: [AiController],
  providers: [AiService],
})
export class AiModule {}
