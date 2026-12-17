import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** 报价明细行 */
export class QuoteItemDto {
  @ApiProperty({ description: '询价明细主键（字符串形式）', example: '16' })
  rfqItemId!: string;

  @ApiProperty({ description: '物料名称（快照）', example: '电子台秤' })
  materialName!: string;

  @ApiPropertyOptional({
    description: '规格型号（快照），可为空',
    example: '150kg 精度50g',
    nullable: true,
  })
  spec!: string | null;

  @ApiProperty({ description: '数量（字符串，保留三位小数）', example: '2.000' })
  quantity!: string;

  @ApiProperty({ description: '单价（字符串，保留四位小数）', example: '2500.0000' })
  unitPrice!: string;

  @ApiProperty({ description: '税率（字符串，保留两位小数）', example: '13.00' })
  taxRate!: string;

  @ApiProperty({ description: '单价是否含税', example: true })
  isTaxIncluded!: boolean;

  @ApiProperty({
    description: '不含税单价（字符串，保留四位小数，数据库生成列）',
    example: '2212.3894',
  })
  unitPriceExcl!: string;

  @ApiProperty({
    description: '含税行小计 = 含税单价 × 数量（字符串，保留两位小数）',
    example: '5000.00',
  })
  lineTotalIncl!: string;
}

/** 某家供应商的一份报价 */
export class QuoteDto {
  @ApiProperty({ description: '报价主键（字符串形式）', example: '1' })
  id!: string;

  @ApiProperty({ description: '供应商主键（字符串形式）', example: '1' })
  supplierId!: string;

  @ApiProperty({ description: '供应商名称', example: '天津恒信办公设备有限公司' })
  supplierName!: string;

  @ApiProperty({
    description: '报价状态：SUBMITTED / AWARDED / LOST / WITHDRAWN',
    example: 'SUBMITTED',
  })
  status!: string;

  @ApiProperty({ description: '提交时间（ISO 8601）', example: '2026-12-17T03:00:00.000Z' })
  submittedAt!: string;

  @ApiPropertyOptional({
    description: '报价备注，可为空',
    example: '含税含运费',
    nullable: true,
  })
  remark!: string | null;

  @ApiProperty({
    description: '含税总价 = Σ(含税单价 × 数量)（字符串，保留两位小数）',
    example: '5000.00',
  })
  totalIncl!: string;

  @ApiProperty({
    description: '不含税总价 = Σ(不含税单价 × 数量)（字符串，保留两位小数）',
    example: '4424.78',
  })
  totalExcl!: string;

  @ApiPropertyOptional({
    description: '交货天数（取各明细的最大值），全为空则 null',
    example: 7,
    nullable: true,
  })
  deliveryDays!: number | null;

  @ApiProperty({ description: '报价明细列表', type: [QuoteItemDto] })
  items!: QuoteItemDto[];
}

/** 询价单报价列表响应 */
export class QuoteListDto {
  @ApiProperty({ description: '报价列表', type: [QuoteDto] })
  items!: QuoteDto[];
}
