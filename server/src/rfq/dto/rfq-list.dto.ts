import { ApiProperty } from '@nestjs/swagger';

/** 询价单列表中的一条记录 */
export class RfqListItemDto {
  @ApiProperty({ description: '主键（字符串形式）', example: '2' })
  id!: string;

  @ApiProperty({ description: '询价单号', example: 'XJ2002' })
  rfqNo!: string;

  @ApiProperty({ description: '需求单主键（字符串形式）', example: '8' })
  demandId!: string;

  @ApiProperty({ description: '需求单号', example: 'XQ1006' })
  demandNo!: string;

  @ApiProperty({ description: '需求单标题', example: '电子台秤采购' })
  demandTitle!: string;

  @ApiProperty({
    description: '状态：DRAFT / QUOTING / CLOSED / AWARDED / VOID',
    example: 'DRAFT',
  })
  status!: string;

  @ApiProperty({
    description: '报价截止时间（ISO 8601）',
    example: '2026-12-20T18:00:00.000Z',
  })
  deadline!: string;

  @ApiProperty({ description: '受邀供应商数量', example: 2 })
  supplierCount!: number;

  @ApiProperty({
    description: '创建时间（ISO 8601，UTC）',
    example: '2026-12-17T03:00:00.000Z',
  })
  createdAt!: string;
}

/** 询价单分页响应 */
export class PaginatedRfqDto {
  @ApiProperty({ description: '当前页数据', type: [RfqListItemDto] })
  items!: RfqListItemDto[];

  @ApiProperty({ description: '符合条件的总条数', example: 1 })
  total!: number;

  @ApiProperty({ description: '当前页码', example: 1 })
  page!: number;

  @ApiProperty({ description: '每页条数', example: 20 })
  pageSize!: number;
}
