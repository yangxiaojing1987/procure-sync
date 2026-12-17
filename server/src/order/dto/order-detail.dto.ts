import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { OrderListItemDto } from './order-list.dto.js';

/** 采购订单明细行 */
export class OrderItemDto {
  @ApiProperty({ description: '明细主键（字符串形式）', example: '1' })
  id!: string;

  @ApiPropertyOptional({
    description: '物料主键（字符串形式），可为空',
    example: '8',
    nullable: true,
  })
  materialId!: string | null;

  @ApiProperty({ description: '物料名称（快照）', example: '打包纸箱' })
  materialName!: string;

  @ApiPropertyOptional({
    description: '规格型号（快照），可为空',
    example: '5层 60×40×40',
    nullable: true,
  })
  spec!: string | null;

  @ApiProperty({ description: '计量单位', example: '个' })
  unit!: string;

  @ApiProperty({ description: '订购数量（字符串，保留三位小数）', example: '200.000' })
  quantity!: string;

  @ApiProperty({
    description: '已收货数量（字符串，保留三位小数）',
    example: '0.000',
  })
  receivedQty!: string;

  @ApiProperty({ description: '成交单价（字符串，保留四位小数）', example: '3.2000' })
  unitPrice!: string;

  @ApiProperty({ description: '税率（百分比，保留两位小数）', example: '13.00' })
  taxRate!: string;

  @ApiProperty({
    description: '行金额（数据库生成列 round(quantity * unit_price, 2)）',
    example: '640.00',
  })
  amount!: string;
}

/** 采购订单详情：单据头 + 明细 */
export class OrderDetailDto extends OrderListItemDto {
  @ApiProperty({ description: '订单明细列表', type: [OrderItemDto] })
  items!: OrderItemDto[];
}
