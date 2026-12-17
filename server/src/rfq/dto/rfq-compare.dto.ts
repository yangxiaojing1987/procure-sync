import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** 比价结果中的询价单头 */
export class CompareRfqDto {
  @ApiProperty({ description: '询价单主键（字符串形式）', example: '2' })
  id!: string;

  @ApiProperty({ description: '询价单号', example: 'XJ2002' })
  rfqNo!: string;

  @ApiProperty({ description: '需求单号', example: 'XQ1006' })
  demandNo!: string;

  @ApiProperty({ description: '需求单标题', example: '质检部电子台秤更换' })
  demandTitle!: string;

  @ApiProperty({ description: '报价截止时间（ISO 8601）', example: '2026-12-20T18:00:00.000Z' })
  deadline!: string;

  @ApiProperty({
    description: '询价单状态：DRAFT / QUOTING / CLOSED / AWARDED / VOID',
    example: 'QUOTING',
  })
  status!: string;
}

/** 比价矩阵中的询价明细行 */
export class CompareLineDto {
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

  @ApiProperty({ description: '计量单位', example: '台' })
  unit!: string;

  @ApiPropertyOptional({
    description: '该行含税小计的最低报价（两位小数字符串），无报价时为 null',
    example: '4972.00',
    nullable: true,
  })
  bestPrice!: string | null;

  @ApiPropertyOptional({
    description: '该行最低价对应的供应商主键（字符串），无报价时为 null',
    example: '2',
    nullable: true,
  })
  bestSupplierId!: string | null;
}

/** 比价矩阵中的供应商汇总行 */
export class CompareSupplierDto {
  @ApiProperty({ description: '供应商主键（字符串形式）', example: '2' })
  supplierId!: string;

  @ApiProperty({ description: '供应商名称', example: '北京云启科技有限公司' })
  supplierName!: string;

  @ApiProperty({
    description: '含税总价 = Σ(含税单价 × 数量)（字符串，保留两位小数）',
    example: '4972.00',
  })
  totalIncl!: string;

  @ApiProperty({
    description: '不含税总价 = Σ(不含税单价 × 数量)（字符串，保留两位小数）',
    example: '4400.00',
  })
  totalExcl!: string;

  @ApiPropertyOptional({
    description: '交货天数（取该供应商各明细的最大值），可为空',
    example: 7,
    nullable: true,
  })
  deliveryDays!: number | null;

  @ApiProperty({ description: '按含税总价升序排名，从 1 开始', example: 1 })
  rank!: number;

  @ApiProperty({ description: '是否排名第一（最低含税总价）', example: true })
  isBest!: boolean;

  @ApiProperty({ description: '是否已中标', example: false })
  awarded!: boolean;
}

/** 比价结果（GET compare 与 PATCH award 共用） */
export class RfqCompareDto {
  @ApiProperty({ description: '询价单头信息', type: CompareRfqDto })
  rfq!: CompareRfqDto;

  @ApiProperty({ description: '询价明细行及最低价', type: [CompareLineDto] })
  lines!: CompareLineDto[];

  @ApiProperty({ description: '供应商报价汇总（按含税总价升序）', type: [CompareSupplierDto] })
  suppliers!: CompareSupplierDto[];
}
