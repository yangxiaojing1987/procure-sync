import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** 需求单列表中的一条记录 */
export class DemandListItemDto {
  @ApiProperty({ description: '主键（字符串形式）', example: '2' })
  id!: string;

  @ApiProperty({ description: '需求单号', example: 'XQ1002' })
  demandNo!: string;

  @ApiProperty({ description: '标题', example: 'IT 机房扩容服务器采购' })
  title!: string;

  @ApiProperty({ description: '需求部门', example: '采购部' })
  deptName!: string;

  @ApiProperty({
    description: '状态：DRAFT / PENDING / APPROVED / IN_RFQ / CLOSED / REJECTED',
    example: 'DRAFT',
  })
  status!: string;

  @ApiProperty({
    description: '合计金额（字符串，保留两位小数）',
    example: '86000.00',
  })
  totalAmount!: string;

  @ApiPropertyOptional({
    description: '期望到货日期（YYYY-MM-DD），可为空',
    example: '2026-12-31',
    nullable: true,
  })
  needDate!: string | null;

  @ApiProperty({ description: '申请人主键（字符串形式）', example: '2' })
  requesterId!: string;

  @ApiProperty({ description: '申请人姓名', example: '王采购' })
  requesterName!: string;

  @ApiProperty({
    description: '创建时间（ISO 8601，UTC）',
    example: '2026-12-17T03:00:00.000Z',
  })
  createdAt!: string;

  @ApiProperty({ description: '明细条数', example: 1 })
  itemCount!: number;
}

/** 需求单分页响应 */
export class PaginatedDemandDto {
  @ApiProperty({ description: '当前页数据', type: [DemandListItemDto] })
  items!: DemandListItemDto[];

  @ApiProperty({ description: '符合条件的总条数', example: 2 })
  total!: number;

  @ApiProperty({ description: '当前页码', example: 1 })
  page!: number;

  @ApiProperty({ description: '每页条数', example: 20 })
  pageSize!: number;
}
