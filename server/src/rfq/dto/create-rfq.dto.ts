import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsISO8601, IsString, Matches, MaxLength } from 'class-validator';

/** 新建询价单入参 */
export class CreateRfqDto {
  @ApiProperty({
    description: '需求单主键（字符串形式）',
    example: '8',
    maxLength: 20,
  })
  @IsString({ message: 'demandId 必须是字符串' })
  @MaxLength(20, { message: 'demandId 最长 20 个字符' })
  @Matches(/^\d+$/, { message: 'demandId 必须是数字字符串' })
  demandId!: string;

  @ApiProperty({
    description: '报价截止时间，ISO 8601 字符串格式（如 2026-12-20T18:00:00.000Z）',
    example: '2026-12-20T18:00:00.000Z',
  })
  @IsString({ message: 'deadline 必须是字符串' })
  @IsISO8601(
    { strict: true },
    { message: 'deadline 必须是 ISO 8601 时间字符串' },
  )
  deadline!: string;

  @ApiProperty({
    description: '受邀供应商主键列表（字符串数组，至少 1 家，重复项会被去重）',
    example: ['1', '2'],
    type: [String],
  })
  @IsArray({ message: 'supplierIds 必须是数组' })
  @IsString({ each: true, message: 'supplierIds 元素必须是字符串' })
  @Matches(/^\d+$/, { each: true, message: 'supplierIds 元素必须是数字字符串' })
  supplierIds!: string[];
}
