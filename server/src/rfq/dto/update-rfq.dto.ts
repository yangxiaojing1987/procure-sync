import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';

/**
 * 修改询价单入参（仅草稿）。
 * 不允许通过本接口修改 status，状态只能走 publish / void。
 */
export class UpdateRfqDto {
  @ApiPropertyOptional({
    description: '报价截止时间，ISO 8601 字符串格式（如 2026-12-20T18:00:00.000Z）',
    example: '2026-12-20T18:00:00.000Z',
  })
  @IsOptional()
  @IsString({ message: 'deadline 必须是字符串' })
  @IsISO8601(
    { strict: true },
    { message: 'deadline 必须是 ISO 8601 时间字符串' },
  )
  deadline?: string;

  @ApiPropertyOptional({
    description: '受邀供应商主键列表；传来时整体替换，不传不动',
    example: ['3'],
    type: [String],
  })
  @IsOptional()
  @IsArray({ message: 'supplierIds 必须是数组' })
  @IsString({ each: true, message: 'supplierIds 元素必须是字符串' })
  @Matches(/^\d+$/, { each: true, message: 'supplierIds 元素必须是数字字符串' })
  supplierIds?: string[];
}
