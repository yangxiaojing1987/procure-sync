import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** 定标入参 */
export class AwardRfqDto {
  @ApiProperty({
    description: '中标供应商主键（字符串形式），必须已提交 QUOTING 状态下的报价',
    example: '2',
    maxLength: 20,
  })
  @IsString({ message: 'supplierId 必须是字符串' })
  @MaxLength(20, { message: 'supplierId 最长 20 个字符' })
  @Matches(/^\d+$/, { message: 'supplierId 必须是数字字符串' })
  supplierId!: string;

  @ApiPropertyOptional({
    description: '定标理由，可为空',
    example: '价格最低且交期满足要求',
    maxLength: 500,
    nullable: true,
  })
  @IsOptional()
  @IsString({ message: 'reason 必须是字符串' })
  @MaxLength(500, { message: 'reason 最长 500 个字符' })
  reason?: string | null;
}
