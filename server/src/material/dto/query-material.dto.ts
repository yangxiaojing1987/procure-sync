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

/**
 * 物料列表查询入参。
 * 所有字段均可省略，省略时按默认值返回第一页。
 */
export class QueryMaterialDto {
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
    description: '关键字，模糊匹配物料编码或名称，忽略大小写',
    example: '服务器',
    maxLength: 64,
  })
  @IsOptional()
  @IsString()
  @MaxLength(64, { message: 'keyword 最长 64 个字符' })
  keyword?: string;

  @ApiPropertyOptional({
    description: '品类编码，精确匹配',
    example: 'IT',
    maxLength: 32,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32, { message: 'category 最长 32 个字符' })
  category?: string;

  @ApiPropertyOptional({
    description: '状态：1 启用 / 0 停用',
    example: 1,
    enum: [0, 1],
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'status 必须是整数' })
  @IsIn([0, 1], { message: 'status 只能是 0 或 1' })
  status?: number;
}