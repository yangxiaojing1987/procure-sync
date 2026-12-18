import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Put, Query } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { RequestUser } from '../auth/jwt-auth.guard.js';
import { RequirePermission } from '../auth/permission.decorator.js';
import { AwardRfqDto } from './dto/award-rfq.dto.js';
import { CreateRfqDto } from './dto/create-rfq.dto.js';
import { QueryRfqDto } from './dto/query-rfq.dto.js';
import { QuoteDto, QuoteListDto } from './dto/quote-list.dto.js';
import { RfqCompareDto } from './dto/rfq-compare.dto.js';
import { RfqDetailDto } from './dto/rfq-detail.dto.js';
import { PaginatedRfqDto } from './dto/rfq-list.dto.js';
import { SubmitQuoteDto } from './dto/submit-quote.dto.js';
import { UpdateRfqDto } from './dto/update-rfq.dto.js';
import { QuoteService } from './quote.service.js';
import { RfqService, type RfqOperator } from './rfq.service.js';

@ApiTags('M4 询价比价 · 询价单')
@Controller('rfqs')
export class RfqController {
  constructor(
    private readonly rfqService: RfqService,
    private readonly quoteService: QuoteService,
  ) {}

  @Get()
  @ApiOperation({
    summary: '询价单列表（分页 + 单号关键字 + 状态 + 需求单）',
    description:
      '按创建时间倒序分页返回询价单，附带需求单号/标题与受邀供应商数量。',
  })
  @ApiOkResponse({ description: '分页结果', type: PaginatedRfqDto })
  findAll(
    @Query() query: QueryRfqDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedRfqDto> {
    return this.rfqService.findAll(query, this.toOperator(user));
  }

  @Get(':id')
  @ApiOperation({
    summary: '询价单详情（单据头 + 受邀供应商 + 明细）',
  })
  @ApiParam({ name: 'id', description: '询价单主键', example: '2' })
  @ApiOkResponse({ description: '询价单详情', type: RfqDetailDto })
  findOne(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<RfqDetailDto> {
    return this.rfqService.findOne(id, this.toOperator(user));
  }

  @Post()
  @ApiOperation({
    summary: '新建询价单（草稿）',
    description:
      '只能对已通过审批（APPROVED）的需求单发起；单号由 doc_sequence 发号（XJ + 流水号），' +
      '明细从需求单复制，创建后需求单状态变为 IN_RFQ。',
  })
  @ApiCreatedResponse({ description: '新建成功', type: RfqDetailDto })
  @RequirePermission('rfq:create')
  create(
    @Body() dto: CreateRfqDto,
    @CurrentUser() user: RequestUser,
  ): Promise<RfqDetailDto> {
    return this.rfqService.create(dto, this.toOperator(user));
  }

  @Put(':id')
  @ApiOperation({
    summary: '修改询价单（仅草稿、仅创建人）',
    description:
      '可修改截止时间与受邀供应商（整体替换）；不允许通过本接口修改状态，' +
      '状态只能走 publish / void。',
  })
  @ApiParam({ name: 'id', description: '询价单主键', example: '2' })
  @ApiOkResponse({ description: '修改后的询价单', type: RfqDetailDto })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateRfqDto,
    @CurrentUser() user: RequestUser,
  ): Promise<RfqDetailDto> {
    return this.rfqService.update(id, dto, this.toOperator(user));
  }

  @Patch(':id/publish')
  @ApiOperation({
    summary: '发布询价（DRAFT → QUOTING）',
  })
  @ApiParam({ name: 'id', description: '询价单主键', example: '2' })
  @ApiOkResponse({ description: '发布后的询价单', type: RfqDetailDto })
  @RequirePermission('rfq:create')
  publish(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<RfqDetailDto> {
    return this.rfqService.publish(id, this.toOperator(user));
  }

  @Patch(':id/void')
  @ApiOperation({
    summary: '作废询价（DRAFT / QUOTING → VOID）',
    description: '作废同时把关联需求单状态从 IN_RFQ 改回 APPROVED。',
  })
  @ApiParam({ name: 'id', description: '询价单主键', example: '2' })
  @ApiOkResponse({ description: '作废后的询价单', type: RfqDetailDto })
  @RequirePermission('rfq:void')
  void(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<RfqDetailDto> {
    return this.rfqService.void(id, this.toOperator(user));
  }

  @Post(':id/quotes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '录入或覆盖某家供应商的报价',
    description:
      '仅在询价单 QUOTING 状态下可录入；同一供应商再次提交会覆盖原报价并刷新 submitted_at。' +
      '报价明细必须覆盖该询价单全部询价明细，不含税价由数据库生成列自动计算。',
  })
  @ApiParam({ name: 'id', description: '询价单主键', example: '2' })
  @ApiOkResponse({ description: '该份报价详情', type: QuoteDto })
  @RequirePermission('rfq:quote:write')
  submitQuote(
    @Param('id') id: string,
    @Body() dto: SubmitQuoteDto,
    @CurrentUser() user: RequestUser,
  ): Promise<QuoteDto> {
    return this.quoteService.submitQuote(id, dto, this.toOperator(user));
  }

  @Get(':id/quotes')
  @ApiOperation({
    summary:
      '询价单的报价列表（默认不含已落标/已撤回，includeAll=true 返回全部）',
    description:
      '默认只返回 SUBMITTED（已提交）与 AWARDED（已中标）的报价；' +
      'includeAll=true 时一并返回 LOST（未中标）与 WITHDRAWN（已撤回），用于定标后复盘比价。',
  })
  @ApiParam({ name: 'id', description: '询价单主键', example: '2' })
  @ApiQuery({
    name: 'includeAll',
    required: false,
    type: Boolean,
    description: '是否包含已落标/已撤回报价（默认 false，只返回 SUBMITTED / AWARDED）',
    example: false,
  })
  @ApiOkResponse({ description: '报价列表', type: QuoteListDto })
  @RequirePermission('rfq:quote:view')
  findQuotes(
    @Param('id') id: string,
    @Query('includeAll') includeAll: string | undefined,
    @CurrentUser() user: RequestUser,
  ): Promise<QuoteListDto> {
    return this.quoteService.findQuotes(
      id,
      includeAll === 'true' || includeAll === '1',
      this.toOperator(user),
    );
  }

  @Get(':id/compare')
  @ApiOperation({
    summary: '比价矩阵（含税总价排序 + 每行最低价）',
    description:
      '按含税总价升序给出供应商排名，并计算每条询价明细的最低含税小计及对应供应商。' +
      '没有报价时 suppliers 为空、lines 的 bestPrice 为 null。',
  })
  @ApiParam({ name: 'id', description: '询价单主键', example: '2' })
  @ApiOkResponse({ description: '比价结果', type: RfqCompareDto })
  @RequirePermission('rfq:compare')
  compare(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<RfqCompareDto> {
    return this.quoteService.compare(id, this.toOperator(user));
  }

  @Patch(':id/award')
  @ApiOperation({
    summary: '定标（QUOTING → AWARDED）',
    description:
      '选中一家已提交报价的供应商：询价单与中标报价置 AWARDED，其余报价置 LOST；' +
      '需求单状态保持 IN_RFQ 不变。',
  })
  @ApiParam({ name: 'id', description: '询价单主键', example: '2' })
  @ApiOkResponse({ description: '定标后的比价结果', type: RfqCompareDto })
  @RequirePermission('rfq:award')
  award(
    @Param('id') id: string,
    @Body() dto: AwardRfqDto,
    @CurrentUser() user: RequestUser,
  ): Promise<RfqCompareDto> {
    return this.quoteService.award(id, dto, this.toOperator(user));
  }

  private toOperator(user: RequestUser): RfqOperator {
    return {
      id: user.id,
      name: user.displayName,
      deptName: user.deptName,
    };
  }
}
