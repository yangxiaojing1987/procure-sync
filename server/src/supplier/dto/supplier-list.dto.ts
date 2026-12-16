import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 供应商列表里的一条记录。
 * BigInt 主键转字符串；银行账号只返回脱敏值，接口里绝不出现完整账号。
 */
export class SupplierItemDto {
  @ApiProperty({ description: '主键（字符串形式，避免 JS 精度丢失）', example: '1' })
  id!: string;

  @ApiProperty({ description: '供应商编码，全局唯一', example: 'SUP-001' })
  code!: string;

  @ApiProperty({
    description: '供应商名称',
    example: '天津恒信办公设备有限公司',
  })
  name!: string;

  @ApiPropertyOptional({
    description: '税号（18 位统一社会信用代码），可为空',
    example: '91120101MA05X0011A',
    nullable: true,
  })
  taxNo!: string | null;

  @ApiPropertyOptional({
    description: '联系人，可为空',
    example: '刘经理',
    nullable: true,
  })
  contactName!: string | null;

  @ApiPropertyOptional({
    description: '联系电话，可为空',
    example: '13800000001',
    nullable: true,
  })
  contactPhone!: string | null;

  @ApiPropertyOptional({
    description: '银行账号脱敏值，固定为 "**** " + 账号数字后四位',
    example: '**** 1001',
    nullable: true,
  })
  bankAccountMasked!: string | null;

  @ApiPropertyOptional({
    description: '资质到期日（YYYY-MM-DD），可为空',
    example: '2027-06-30',
    nullable: true,
  })
  qualificationExpire!: string | null;

  @ApiProperty({
    description: '资质是否已过期：到期日早于今天为 true，为空时 false',
    example: false,
  })
  qualificationExpired!: boolean;

  @ApiProperty({ description: '状态：1 合格 / 2 观察 / 0 停用', example: 1 })
  status!: number;

  @ApiProperty({
    description: '创建日期（YYYY-MM-DD）',
    example: '2026-12-16',
  })
  createdAt!: string;

  @ApiProperty({
    description: '更新日期（YYYY-MM-DD）',
    example: '2026-12-16',
  })
  updatedAt!: string;
}

/**
 * 分页响应外壳。
 */
export class PaginatedSupplierDto {
  @ApiProperty({ description: '当前页数据', type: [SupplierItemDto] })
  items!: SupplierItemDto[];

  @ApiProperty({ description: '符合条件的总条数（不是本页条数）', example: 8 })
  total!: number;

  @ApiProperty({ description: '当前页码', example: 1 })
  page!: number;

  @ApiProperty({ description: '每页条数', example: 20 })
  pageSize!: number;

  @ApiProperty({ description: '总页数，total 为 0 时返回 0', example: 1 })
  totalPages!: number;
}
