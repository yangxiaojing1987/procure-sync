import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DemandListItemDto } from './demand-list.dto.js';

/** 需求单明细行 */
export class DemandItemDto {
  @ApiProperty({ description: '明细主键（字符串形式）', example: '1' })
  id!: string;

  @ApiPropertyOptional({
    description: '关联物料主键（字符串形式），可为空',
    example: '1',
    nullable: true,
  })
  materialId!: string | null;

  @ApiProperty({ description: '物料名称（快照）', example: '机架式服务器' })
  materialName!: string;

  @ApiPropertyOptional({
    description: '规格型号（快照），可为空',
    example: 'Dell R750 2U 双路',
    nullable: true,
  })
  spec!: string | null;

  @ApiProperty({
    description: '数量（字符串，保留三位小数）',
    example: '2.000',
  })
  quantity!: string;

  @ApiProperty({ description: '计量单位', example: '台' })
  unit!: string;

  @ApiProperty({
    description: '预估单价（字符串，保留四位小数）',
    example: '43000.0000',
  })
  estPrice!: string;

  @ApiProperty({
    description: '行金额（数据库生成列 round(quantity * est_price, 2)）',
    example: '86000.00',
  })
  amount!: string;
}

/** 需求单详情：单据头 + 明细列表 */
export class DemandDetailDto extends DemandListItemDto {
  @ApiPropertyOptional({
    description: '备注，可为空',
    example: '现有机房承载不足',
    nullable: true,
  })
  remark!: string | null;

  @ApiProperty({
    description: '更新时间（ISO 8601，UTC）',
    example: '2026-12-17T03:00:00.000Z',
  })
  updatedAt!: string;

  @ApiProperty({ description: '需求明细列表', type: [DemandItemDto] })
  items!: DemandItemDto[];
}
