import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class DemandDraftDto {
  @ApiProperty({
    description: '用户一句话需求，trim 后不能为空且不能超过 500 字',
    example: '下周三前要 200 个 5 层纸箱和 50 卷封箱胶带，仓储部补货用',
    maxLength: 500,
  })
  @IsString({ message: 'text 必须是字符串' })
  text!: string;
}

export type DemandDraftDegradedReason =
  | 'disabled'
  | 'no_key'
  | 'timeout'
  | 'invalid_output'
  | 'error';

export class DemandDraftItemDto {
  @ApiProperty({
    description: '匹配到的物料主键，未命中为 null',
    nullable: true,
    type: String,
  })
  materialId!: string | null;

  @ApiProperty({ description: '物料名称' })
  materialName!: string;

  @ApiProperty({
    description: '规格型号，可为空',
    nullable: true,
    type: String,
  })
  spec!: string | null;

  @ApiProperty({
    description: '数量，可为空',
    nullable: true,
    type: Number,
  })
  quantity!: number | null;

  @ApiProperty({
    description: '单位，可为空',
    nullable: true,
    type: String,
  })
  unit!: string | null;
}

export class DemandDraftResponseDto {
  @ApiProperty({ description: '是否降级为规则匹配' })
  degraded!: boolean;

  @ApiPropertyOptional({
    description: '降级原因',
    enum: ['disabled', 'no_key', 'timeout', 'invalid_output', 'error'],
  })
  reason?: DemandDraftDegradedReason;

  @ApiPropertyOptional({ description: '需求单标题' })
  title?: string;

  @ApiPropertyOptional({ description: '日期原文提示' })
  needDateHint?: string;

  @ApiPropertyOptional({ description: '用途说明' })
  remark?: string;

  @ApiProperty({ description: '需求明细草稿', type: [DemandDraftItemDto] })
  items!: DemandDraftItemDto[];
}
