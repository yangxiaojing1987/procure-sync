import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { RequestUser } from '../auth/jwt-auth.guard.js';
import { RequirePermission } from '../auth/permission.decorator.js';
import { CreateDemandDto } from './dto/create-demand.dto.js';
import { ApproveDemandDto } from './dto/approve-demand.dto.js';
import { DemandDetailDto } from './dto/demand-detail.dto.js';
import { PaginatedDemandDto } from './dto/demand-list.dto.js';
import { QueryDemandDto } from './dto/query-demand.dto.js';
import { RejectDemandDto } from './dto/reject-demand.dto.js';
import { UpdateDemandDto } from './dto/update-demand.dto.js';
import { DemandService, type DemandOperator } from './demand.service.js';

@ApiTags('M3 需求管理 · 需求单')
@Controller('demands')
export class DemandController {
  constructor(private readonly demandService: DemandService) {}

  @Get()
  @ApiOperation({
    summary: '需求单列表（分页 + 关键字 + 状态 + 日期 + 只看我的）',
    description:
      '按创建时间倒序分页返回未删除的需求单，附带申请人姓名与明细条数。' +
      'mine=true 时只查当前登录用户提交的单据。',
  })
  @ApiOkResponse({ description: '分页结果', type: PaginatedDemandDto })
  findAll(
    @Query() query: QueryDemandDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedDemandDto> {
    return this.demandService.findAll(query, this.toOperator(user));
  }

  @Get(':id')
  @ApiOperation({
    summary: '需求单详情（单据头 + 明细）',
  })
  @ApiParam({ name: 'id', description: '需求单主键', example: '2' })
  @ApiOkResponse({ description: '需求单详情', type: DemandDetailDto })
  findOne(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<DemandDetailDto> {
    return this.demandService.findOne(id, this.toOperator(user));
  }

  @Post()
  @ApiOperation({
    summary: '新建需求单（草稿）',
    description:
      '单号由 doc_sequence 发号（XQ + 流水号），状态初始 DRAFT。' +
      '申请人取当前登录用户，部门以用户信息为准；明细金额由数据库生成列计算并汇总到 total_amount。',
  })
  @ApiCreatedResponse({ description: '新建成功', type: DemandDetailDto })
  @RequirePermission('pd:demand:create')
  create(
    @Body() dto: CreateDemandDto,
    @CurrentUser() user: RequestUser,
  ): Promise<DemandDetailDto> {
    return this.demandService.create(dto, this.toOperator(user));
  }

  @Put(':id')
  @ApiOperation({
    summary: '修改需求单（仅草稿、仅本人）',
    description:
      '仅 DRAFT 状态且申请人本人可修改；明细全删重建，重算合计金额。' +
      '非草稿返回 409 DATA3002，非本人返回 403。',
  })
  @ApiParam({ name: 'id', description: '需求单主键', example: '2' })
  @ApiOkResponse({ description: '修改后的需求单', type: DemandDetailDto })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDemandDto,
    @CurrentUser() user: RequestUser,
  ): Promise<DemandDetailDto> {
    return this.demandService.update(id, dto, this.toOperator(user));
  }

  @Patch(':id/submit')
  @ApiOperation({
    summary: '提交审批（DRAFT → PENDING）',
    description: '仅草稿状态且申请人本人可提交；不改 version，不生成审批任务。',
  })
  @ApiParam({ name: 'id', description: '需求单主键', example: '2' })
  @ApiOkResponse({ description: '提交后的需求单', type: DemandDetailDto })
  @RequirePermission('pd:demand:submit')
  submit(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<DemandDetailDto> {
    return this.demandService.submit(id, this.toOperator(user));
  }

  @Patch(':id/withdraw')
  @ApiOperation({
    summary: '撤回需求单（PENDING → DRAFT）',
    description: '仅待审批状态且申请人本人可撤回。',
  })
  @ApiParam({ name: 'id', description: '需求单主键', example: '2' })
  @ApiOkResponse({ description: '撤回后的需求单', type: DemandDetailDto })
  @RequirePermission('pd:demand:withdraw')
  withdraw(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<DemandDetailDto> {
    return this.demandService.withdraw(id, this.toOperator(user));
  }

  @Patch(':id/approve')
  @ApiOperation({
    summary: '审批通过需求单（PENDING → APPROVED）',
    description:
      '仅待审批状态可审批；不能审批自己提交的需求单（403 DATA3004）。' +
      '审批备注可选，写入审计日志 after_data.reason。',
  })
  @ApiParam({ name: 'id', description: '需求单主键', example: '7' })
  @ApiOkResponse({ description: '审批后的需求单', type: DemandDetailDto })
  @RequirePermission('ap:task:handle')
  approve(
    @Param('id') id: string,
    @Body() dto: ApproveDemandDto,
    @CurrentUser() user: RequestUser,
  ): Promise<DemandDetailDto> {
    return this.demandService.approve(id, dto, this.toOperator(user));
  }

  @Patch(':id/reject')
  @ApiOperation({
    summary: '审批驳回需求单（PENDING → REJECTED）',
    description:
      '仅待审批状态可驳回；驳回理由必填（≤200 字符），写入审计日志 after_data.reason；' +
      '不能审批自己提交的需求单（403 DATA3004）。',
  })
  @ApiParam({ name: 'id', description: '需求单主键', example: '7' })
  @ApiOkResponse({ description: '驳回后的需求单', type: DemandDetailDto })
  @RequirePermission('ap:task:handle')
  reject(
    @Param('id') id: string,
    @Body() dto: RejectDemandDto,
    @CurrentUser() user: RequestUser,
  ): Promise<DemandDetailDto> {
    return this.demandService.reject(id, dto, this.toOperator(user));
  }

  private toOperator(user: RequestUser): DemandOperator {
    return {
      id: user.id,
      name: user.displayName,
      deptName: user.deptName,
    };
  }
}
