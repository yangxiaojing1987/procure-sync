import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 物料列表里的一条记录。
 * BigInt 主键和 Decimal 税率统一转成字符串，避免前端丢精度。
 */
export class MaterialItemDto {
  @ApiProperty({ description: '主键（字符串形式，避免 JS 精度丢失）', example: '1' })
  id!: string;

  @ApiProperty({ description: '物料编码，全局唯一', example: 'MA-1001' })
  code!: string;

  @ApiProperty({ description: '物料名称', example: '机架式服务器' })
  name!: string;

  @ApiPropertyOptional({
    description: '规格型号，可为空',
    example: 'Dell R750 2U 双路',
    nullable: true,
  })
  spec!: string | null;

  @ApiProperty({ description: '品类编码', example: 'IT' })
  categoryCode!: string;

  @ApiProperty({ description: '计量单位', example: '台' })
  unit!: string;

  @ApiProperty({
    description: '税率（百分比），字符串保留两位小数',
    example: '13.00',
  })
  taxRate!: string;

  @ApiProperty({ description: '状态：1 启用 / 0 停用', example: 1 })
  status!: number;

  @ApiProperty({
    description: '创建时间（ISO 8601，UTC）',
    example: '2026-12-16T03:00:00.000Z',
  })
  createdAt!: string;

  @ApiProperty({
    description: '更新时间（ISO 8601，UTC）',
    example: '2026-12-16T03:00:00.000Z',
  })
  updatedAt!: string;
}

/**
 * 分页响应外壳。
 */
export class PaginatedMaterialDto {
  @ApiProperty({ description: '当前页数据', type: [MaterialItemDto] })
  items!: MaterialItemDto[];

  @ApiProperty({ description: '符合条件的总条数（不是本页条数）', example: 20 })
  total!: number;

  @ApiProperty({ description: '当前页码', example: 1 })
  page!: number;

  @ApiProperty({ description: '每页条数', example: 20 })
  pageSize!: number;

  @ApiProperty({ description: '总页数，total 为 0 时返回 0', example: 1 })
  totalPages!: number;
}