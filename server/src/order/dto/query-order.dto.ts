import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const ORDER_STATUSES = [
  'DRAFT',
  'PENDING',
  'TO_PLACE',
  'PLACED',
  'PARTIAL',
  'DONE',
  'CLOSED',
  'VOID',
] as const;

/** 采购订单列表查询入参，所有字段均可省略 */
export class QueryOrderDto {
  @ApiPropertyOptional({
    description: '页码，从 1 开始',
    example: 1,
    default: 1,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须是整数' })
  @Min(1, { message: 'page 最小为 1' })
  page: number = 1;

  @ApiPropertyOptional({
    description: '每页条数，上限 100（超出直接 400）',
    example: 20,
    default: 20,
    minimum: 1,
    maximum: 100,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须是整数' })
  @Min(1, { message: 'pageSize 最小为 1' })
  @Max(100, { message: 'pageSize 不能超过 100' })
  pageSize: number = 20;

  @ApiPropertyOptional({
    description: '关键字，模糊匹配订单号，忽略大小写',
    example: 'DD3001',
    maxLength: 32,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32, { message: 'keyword 最长 32 个字符' })
  keyword?: string;

  @ApiPropertyOptional({
    description:
      '状态，精确匹配：DRAFT / PENDING / TO_PLACE / PLACED / PARTIAL / DONE / CLOSED / VOID',
    example: 'DRAFT',
    enum: ORDER_STATUSES,
  })
  @IsOptional()
  @IsString()
  @IsIn(ORDER_STATUSES, { message: 'status 不在允许范围内' })
  status?: string;

  @ApiPropertyOptional({
    description: '供应商主键（字符串形式），精确匹配',
    example: '1',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'supplierId 最长 20 个字符' })
  @Matches(/^\d+$/, { message: 'supplierId 必须是数字字符串' })
  supplierId?: string;

  @ApiPropertyOptional({
    description: '来源询价单主键（字符串形式），精确匹配',
    example: '13',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'rfqId 最长 20 个字符' })
  @Matches(/^\d+$/, { message: 'rfqId 必须是数字字符串' })
  rfqId?: string;

  @ApiPropertyOptional({
    description: '创建日期起（YYYY-MM-DD，按 created_at 匹配）',
    example: '2026-12-01',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dateFrom 格式不正确，应为 YYYY-MM-DD',
  })
  dateFrom?: string;

  @ApiPropertyOptional({
    description: '创建日期止（YYYY-MM-DD，按 created_at 匹配）',
    example: '2026-12-31',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dateTo 格式不正确，应为 YYYY-MM-DD',
  })
  dateTo?: string;
}
