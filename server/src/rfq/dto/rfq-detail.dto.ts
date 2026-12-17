import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RfqListItemDto } from './rfq-list.dto.js';

/** 询价单受邀供应商 */
export class RfqSupplierDto {
  @ApiProperty({ description: '关系主键（字符串形式）', example: '1' })
  id!: string;

  @ApiProperty({ description: '供应商主键（字符串形式）', example: '1' })
  supplierId!: string;

  @ApiProperty({ description: '供应商名称', example: '天津恒信办公设备有限公司' })
  supplierName!: string;

  @ApiProperty({ description: '供应商编码', example: 'SUP-001' })
  supplierCode!: string;
}

/** 询价单明细行 */
export class RfqItemDto {
  @ApiProperty({ description: '明细主键（字符串形式）', example: '1' })
  id!: string;

  @ApiProperty({ description: '需求明细分项主键（字符串形式）', example: '1' })
  demandItemId!: string;

  @ApiPropertyOptional({
    description: '物料主键（字符串形式），可为空',
    example: '1',
    nullable: true,
  })
  materialId!: string | null;

  @ApiProperty({ description: '物料名称（快照）', example: '电子台秤' })
  materialName!: string;

  @ApiPropertyOptional({
    description: '规格型号（快照），可为空',
    example: '150kg 精度50g',
    nullable: true,
  })
  spec!: string | null;

  @ApiProperty({ description: '数量（字符串，保留三位小数）', example: '1.000' })
  quantity!: string;

  @ApiProperty({ description: '计量单位', example: '台' })
  unit!: string;
}

/** 询价单详情：单据头 + 受邀供应商 + 明细 */
export class RfqDetailDto extends RfqListItemDto {
  @ApiProperty({ description: '创建人主键（字符串形式）', example: '1' })
  createdBy!: string;

  @ApiProperty({
    description: '更新时间（ISO 8601，UTC）',
    example: '2026-12-17T03:00:00.000Z',
  })
  updatedAt!: string;

  @ApiProperty({ description: '受邀供应商列表', type: [RfqSupplierDto] })
  suppliers!: RfqSupplierDto[];

  @ApiProperty({ description: '询价明细列表', type: [RfqItemDto] })
  items!: RfqItemDto[];
}
