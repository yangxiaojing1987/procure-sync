import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/** 审批通过需求单入参 */
export class ApproveDemandDto {
  @ApiPropertyOptional({
    description: '审批备注，可选，最多 200 字符；不传时审计 reason 记为「审批通过」',
    example: '预算与规格无误，同意采购',
    maxLength: 200,
    nullable: true,
  })
  @IsOptional()
  @IsString({ message: '审批备注必须是字符串' })
  @MaxLength(200, { message: '审批备注长度不能超过 200' })
  remark?: string | null;
}
