import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../auth/permission.decorator.js';
import { AiService } from './ai.service.js';
import {
  DemandDraftDto,
  DemandDraftResponseDto,
} from './dto/demand-draft.dto.js';

@ApiTags('AI 智能填单')
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('demand-draft')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '一句话生成需求单草稿',
    description:
      '只返回预填草稿，不落库；模型不可用或输出不合规时回退规则匹配并返回 degraded=true。',
  })
  @ApiOkResponse({
    description: '需求单草稿（恒 200）',
    type: DemandDraftResponseDto,
  })
  @RequirePermission('pd:demand:create')
  demandDraft(@Body() dto: DemandDraftDto): Promise<DemandDraftResponseDto> {
    return this.aiService.suggestDemandDraft(dto.text);
  }
}
