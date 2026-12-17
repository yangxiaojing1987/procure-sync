import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** 审批驳回需求单入参 */
export class RejectDemandDto {
  @ApiProperty({
    description: '驳回理由，必填，最多 200 字符',
    example: '预算超限，请压缩数量后重新提交',
    maxLength: 200,
  })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString({ message: '驳回理由必须是字符串' })
  @IsNotEmpty({ message: '请填写驳回理由' })
  @MaxLength(200, { message: '驳回理由长度不能超过 200' })
  reason!: string;
}
