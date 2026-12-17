import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const RFQ_STATUSES = [
  'DRAFT',
  'QUOTING',
  'CLOSED',
  'AWARDED',
  'VOID',
] as const;

/** 询价单列表查询入参，所有字段均可省略 */
export class QueryRfqDto {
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
    description: '每页条数，上限 100（超出直接 400，避免一次拉全表）',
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
    description: '关键字，模糊匹配询价单号，忽略大小写',
    example: 'XJ2001',
    maxLength: 32,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32, { message: 'keyword 最长 32 个字符' })
  keyword?: string;

  @ApiPropertyOptional({
    description: '状态，精确匹配',
    example: 'DRAFT',
    enum: RFQ_STATUSES,
  })
  @IsOptional()
  @IsString()
  @IsIn(RFQ_STATUSES, { message: 'status 不在允许范围内' })
  status?: string;

  @ApiPropertyOptional({
    description: '需求单主键（字符串形式），精确匹配',
    example: '8',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'demandId 最长 20 个字符' })
  demandId?: string;
}
