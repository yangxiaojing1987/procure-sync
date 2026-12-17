import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const DEMAND_STATUSES = [
  'DRAFT',
  'PENDING',
  'APPROVED',
  'IN_RFQ',
  'CLOSED',
  'REJECTED',
] as const;

/**
 * 需求单列表查询入参。
 * 所有字段均可省略，省略时按默认值返回第一页。
 */
export class QueryDemandDto {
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
    description: '关键字，模糊匹配需求单号或标题，忽略大小写',
    example: '服务器',
    maxLength: 64,
  })
  @IsOptional()
  @IsString()
  @MaxLength(64, { message: 'keyword 最长 64 个字符' })
  keyword?: string;

  @ApiPropertyOptional({
    description: '状态，精确匹配',
    example: 'DRAFT',
    enum: DEMAND_STATUSES,
  })
  @IsOptional()
  @IsString()
  @IsIn(DEMAND_STATUSES, { message: 'status 不在允许范围内' })
  status?: string;

  @ApiPropertyOptional({
    description: '创建日期起（YYYY-MM-DD，服务器本地时区）',
    example: '2026-12-01',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dateFrom 格式不正确，应为 YYYY-MM-DD',
  })
  dateFrom?: string;

  @ApiPropertyOptional({
    description: '创建日期止（YYYY-MM-DD，服务器本地时区）',
    example: '2026-12-31',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dateTo 格式不正确，应为 YYYY-MM-DD',
  })
  dateTo?: string;

  @ApiPropertyOptional({
    description: '传 true 时只查当前登录用户名下的需求单',
    example: false,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === '1') return true;
    if (value === 'false' || value === '0') return false;
    return value;
  })
  @IsBoolean({ message: 'mine 必须是布尔值' })
  mine?: boolean;
}
