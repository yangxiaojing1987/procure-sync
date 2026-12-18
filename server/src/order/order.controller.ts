import {
  Body,
  Controller,
  Get,
  Param,
  Post,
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
import { CreateOrderDto } from './dto/create-order.dto.js';
import { OrderDetailDto } from './dto/order-detail.dto.js';
import { PaginatedOrderDto } from './dto/order-list.dto.js';
import { QueryOrderDto } from './dto/query-order.dto.js';
import { OrderService } from './order.service.js';

@ApiTags('M5 采购订单 · 采购订单')
@Controller('orders')
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  @Post()
  @ApiOperation({
    summary: '从询价单生成采购订单',
    description:
      '仅已定标（AWARDED）的询价单可生成订单；订单供应商取中标报价供应商，' +
      '明细取中标报价明细并按含税口径汇总金额；生成后需求单 IN_RFQ → CLOSED。',
  })
  @ApiCreatedResponse({ description: '生成成功', type: OrderDetailDto })
  @RequirePermission('po:create')
  create(
    @Body() dto: CreateOrderDto,
    @CurrentUser() user: RequestUser,
  ): Promise<OrderDetailDto> {
    return this.orderService.create(dto, {
      id: user.id,
      name: user.displayName,
    });
  }

  @Get()
  @ApiOperation({
    summary: '采购订单列表（分页 + 订单号 + 状态 + 供应商 + 日期）',
    description:
      '按创建时间倒序分页返回采购订单，附带询价单号、需求单号、创建人姓名与明细条数。',
  })
  @ApiOkResponse({ description: '分页结果', type: PaginatedOrderDto })
  findAll(
    @Query() query: QueryOrderDto,
    @CurrentUser() user: RequestUser,
  ): Promise<PaginatedOrderDto> {
    return this.orderService.findAll(query, {
      id: user.id,
      name: user.displayName,
      deptName: user.deptName,
    });
  }

  @Get(':id')
  @ApiOperation({
    summary: '采购订单详情（单据头 + 明细）',
  })
  @ApiParam({ name: 'id', description: '订单主键', example: '2' })
  @ApiOkResponse({ description: '订单详情', type: OrderDetailDto })
  findOne(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<OrderDetailDto> {
    return this.orderService.findOne(id, {
      id: user.id,
      name: user.displayName,
      deptName: user.deptName,
    });
  }
}
