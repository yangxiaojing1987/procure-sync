import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ExpressQueryDto } from './dto/express-query.dto.js';
import { ExpressService } from './express.service.js';
import type { ExpressQueryResult } from './express.types.js';

@ApiTags('集成 · 物流轨迹')
@Controller('integrations/express')
export class ExpressController {
  constructor(private readonly expressService: ExpressService) {}

  @Post('query')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '查询物流轨迹',
    description:
      '只读查询物流轨迹，不落库、不进订单流程；未配置快递100 key 或上游异常时降级返回 mock 数据或空轨迹，接口始终返回 200。',
  })
  @ApiOkResponse({ description: '物流轨迹' })
  query(@Body() dto: ExpressQueryDto): Promise<ExpressQueryResult> {
    return this.expressService.query(dto);
  }
}
