import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 审计日志列表里的一条记录。
 * BigInt 主键统一转成字符串返回，避免前端丢精度。
 */
export class AuditLogItemDto {
  @ApiProperty({ description: '主键（字符串形式）', example: '1' })
  id!: string;

  @ApiProperty({ description: '业务类型', example: 'supplier' })
  bizType!: string;

  @ApiPropertyOptional({
    description: '业务单据主键（字符串形式），可为空',
    example: '4',
    nullable: true,
  })
  bizId!: string | null;

  @ApiProperty({ description: '动作', example: 'STATUS_CHANGE' })
  action!: string;

  @ApiPropertyOptional({
    description: '操作人主键（字符串形式），可为空',
    example: '1',
    nullable: true,
  })
  operatorId!: string | null;

  @ApiPropertyOptional({
    description: '操作人姓名快照，可为空',
    example: '系统管理员',
    nullable: true,
  })
  operatorName!: string | null;

  @ApiPropertyOptional({
    description: '变更前数据快照（JSON），可为空',
    example: { status: 1 },
    type: Object,
    nullable: true,
  })
  beforeData!: unknown;

  @ApiPropertyOptional({
    description: '变更后数据快照（JSON），可为空',
    example: { status: 0, reason: '资质过期未续' },
    type: Object,
    nullable: true,
  })
  afterData!: unknown;

  @ApiPropertyOptional({
    description: '上一条日志的哈希，可为空',
    example: null,
    nullable: true,
  })
  prevHash!: string | null;

  @ApiPropertyOptional({
    description: '本条日志的哈希，可为空',
    example: null,
    nullable: true,
  })
  hash!: string | null;

  @ApiProperty({
    description: '发生时间（完整 ISO 8601 字符串）',
    example: '2026-12-16T03:00:00.000Z',
  })
  createdAt!: string;
}

/**
 * 审计日志分页响应外壳。
 */
export class PaginatedAuditLogDto {
  @ApiProperty({ description: '当前页数据', type: [AuditLogItemDto] })
  items!: AuditLogItemDto[];

  @ApiProperty({ description: '符合条件的总条数（不是本页条数）', example: 2 })
  total!: number;

  @ApiProperty({ description: '当前页码', example: 1 })
  page!: number;

  @ApiProperty({ description: '每页条数', example: 20 })
  pageSize!: number;

  @ApiProperty({ description: '总页数，total 为 0 时返回 0', example: 1 })
  totalPages!: number;
}
