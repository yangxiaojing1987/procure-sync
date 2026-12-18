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
import { ChangeSupplierStatusDto } from './dto/change-supplier-status.dto.js';
import { CreateSupplierDto } from './dto/create-supplier.dto.js';
import { QuerySupplierDto } from './dto/query-supplier.dto.js';
import {
  PaginatedSupplierDto,
  SupplierItemDto,
} from './dto/supplier-list.dto.js';
import { UpdateSupplierDto } from './dto/update-supplier.dto.js';
import { SupplierService } from './supplier.service.js';

@ApiTags('M2 主数据 · 供应商')
@Controller('suppliers')
export class SupplierController {
  constructor(private readonly supplierService: SupplierService) {}

  @Get()
  @ApiOperation({
    summary: '供应商列表（分页 + 关键字 + 状态筛选）',
    description:
      '分页返回供应商主数据，按编码升序。支持按编码/名称关键字模糊搜索（忽略大小写），' +
      '按状态精确筛选。银行账号只返回脱敏值。已软删除的供应商不会出现在结果里。',
  })
  @ApiOkResponse({ description: '分页结果', type: PaginatedSupplierDto })
  @RequirePermission('md:supplier:view')
  findAll(@Query() query: QuerySupplierDto): Promise<PaginatedSupplierDto> {
    return this.supplierService.findAll(query);
  }

  @Post()
  @ApiOperation({
    summary: '新建供应商',
    description:
      '供应商编码由后端按 doc_sequence 自动生成（SUP-三位流水号）。' +
      '税号在未删除范围内唯一（重复返回 409 DATA2003）。',
  })
  @ApiCreatedResponse({ description: '新建成功', type: SupplierItemDto })
  @RequirePermission('md:supplier:create')
  create(
    @Body() dto: CreateSupplierDto,
    @CurrentUser() user: RequestUser,
  ): Promise<SupplierItemDto> {
    return this.supplierService.create(dto, {
      id: user.id,
      name: user.displayName,
    });
  }

  @Put(':id')
  @ApiOperation({
    summary: '修改供应商',
    description:
      '除 code 外均可修改，请求体里带 code 会被忽略。' +
      'bankAccount 不传或传空串时保持原值不变。',
  })
  @ApiParam({ name: 'id', description: '供应商主键', example: '1' })
  @ApiOkResponse({ description: '修改后的记录', type: SupplierItemDto })
  @RequirePermission('md:supplier:create')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSupplierDto,
    @CurrentUser() user: RequestUser,
  ): Promise<SupplierItemDto> {
    return this.supplierService.update(id, dto, {
      id: user.id,
      name: user.displayName,
    });
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: '供应商状态切换',
    description:
      '切换为停用（0）前会检查未结订单，存在则返回 409 DATA2016 并附带数量。' +
      '变更原因写入 audit_log。',
  })
  @ApiParam({ name: 'id', description: '供应商主键', example: '1' })
  @ApiOkResponse({ description: '更新后的记录', type: SupplierItemDto })
  @RequirePermission('md:supplier:status')
  changeStatus(
    @Param('id') id: string,
    @Body() dto: ChangeSupplierStatusDto,
    @CurrentUser() user: RequestUser,
  ): Promise<SupplierItemDto> {
    return this.supplierService.changeStatus(id, dto, {
      id: user.id,
      name: user.displayName,
    });
  }
}
