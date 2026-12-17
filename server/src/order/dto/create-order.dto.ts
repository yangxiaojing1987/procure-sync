import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** 从询价单生成采购订单入参 */
export class CreateOrderDto {
  @ApiProperty({
    description: '询价单主键（字符串形式），必须为已定标（AWARDED）状态',
    example: '13',
    maxLength: 20,
  })
  @IsString({ message: 'rfqId 必须是字符串' })
  @MaxLength(20, { message: 'rfqId 最长 20 个字符' })
  @Matches(/^\d+$/, { message: 'rfqId 必须是数字字符串' })
  rfqId!: string;

  @ApiPropertyOptional({
    description:
      '期望到货日期（YYYY-MM-DD），可选；不传时取需求单的需求日期，两者都没有则存 null',
    example: '2026-12-28',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    return value;
  })
  @IsString({ message: 'expectedDate 必须是字符串' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'expectedDate 格式不正确，应为 YYYY-MM-DD',
  })
  expectedDate?: string;
}
