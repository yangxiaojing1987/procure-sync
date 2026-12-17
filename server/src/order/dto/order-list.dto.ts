import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** 采购订单列表中的一条记录 */
export class OrderListItemDto {
  @ApiProperty({ description: '主键（字符串形式）', example: '2' })
  id!: string;

  @ApiProperty({ description: '订单号', example: 'DD3002' })
  orderNo!: string;

  @ApiPropertyOptional({
    description: '来源询价单号，可为空',
    example: 'XJ2004',
    nullable: true,
  })
  rfqNo!: string | null;

  @ApiPropertyOptional({
    description: '来源询价单主键（字符串形式），可为空',
    example: '13',
    nullable: true,
  })
  rfqId!: string | null;

  @ApiPropertyOptional({
    description: '来源需求单号，可为空',
    example: 'XQ1005',
    nullable: true,
  })
  demandNo!: string | null;

  @ApiProperty({ description: '供应商主键（字符串形式）', example: '1' })
  supplierId!: string;

  @ApiProperty({ description: '供应商名称（快照）', example: '天津恒信办公设备有限公司' })
  supplierName!: string;

  @ApiProperty({
    description:
      '订单状态：DRAFT / PENDING / TO_PLACE / PLACED / PARTIAL / DONE / CLOSED / VOID',
    example: 'DRAFT',
  })
  status!: string;

  @ApiProperty({
    description: '含税总额（字符串，保留两位小数）',
    example: '1015.00',
  })
  totalAmount!: string;

  @ApiProperty({
    description: '税额（字符串，保留两位小数）',
    example: '116.77',
  })
  taxAmount!: string;

  @ApiPropertyOptional({
    description: '期望到货日期（YYYY-MM-DD），可为空',
    example: '2026-12-22',
    nullable: true,
  })
  expectedDate!: string | null;

  @ApiPropertyOptional({
    description: '创建人姓名，可为空',
    example: '系统管理员',
    nullable: true,
  })
  createdByName!: string | null;

  @ApiProperty({ description: '明细条数', example: 2 })
  itemCount!: number;

  @ApiProperty({
    description: '创建时间（ISO 8601，UTC）',
    example: '2026-12-17T03:00:00.000Z',
  })
  createdAt!: string;
}

/** 采购订单分页响应 */
export class PaginatedOrderDto {
  @ApiProperty({ description: '当前页数据', type: [OrderListItemDto] })
  items!: OrderListItemDto[];

  @ApiProperty({ description: '符合条件的总条数', example: 2 })
  total!: number;

  @ApiProperty({ description: '当前页码', example: 1 })
  page!: number;

  @ApiProperty({ description: '每页条数', example: 20 })
  pageSize!: number;
}
