import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * 审计日志查询入参。
 * 所有字段均可省略，省略时按默认值返回第一页。
 */
export class QueryAuditLogDto {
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
    description: '业务类型，精确匹配',
    example: 'supplier',
    maxLength: 32,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32, { message: 'bizType 最长 32 个字符' })
  bizType?: string;

  @ApiPropertyOptional({
    description: '业务单据主键（字符串形式），精确匹配',
    example: '1',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'bizId 最长 20 个字符' })
  bizId?: string;

  @ApiPropertyOptional({
    description: '动作，精确匹配',
    example: 'STATUS_CHANGE',
    maxLength: 32,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32, { message: 'action 最长 32 个字符' })
  action?: string;

  @ApiPropertyOptional({
    description: '操作人主键（字符串形式），精确匹配',
    example: '1',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20, { message: 'operatorId 最长 20 个字符' })
  operatorId?: string;

  @ApiPropertyOptional({
    description: '关键字，模糊匹配操作人姓名，忽略大小写',
    example: '管理员',
    maxLength: 64,
  })
  @IsOptional()
  @IsString()
  @MaxLength(64, { message: 'keyword 最长 64 个字符' })
  keyword?: string;

  @ApiPropertyOptional({
    description: '开始日期（YYYY-MM-DD），从当天 00:00:00 起算（服务器本地时区）',
    example: '2026-12-01',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dateFrom 格式不正确，应为 YYYY-MM-DD',
  })
  dateFrom?: string;

  @ApiPropertyOptional({
    description:
      '结束日期（YYYY-MM-DD），到当天 23:59:59.999 止（服务器本地时区）',
    example: '2026-12-31',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dateTo 格式不正确，应为 YYYY-MM-DD',
  })
  dateTo?: string;
}
