import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** 供应商状态切换入参 */
export class ChangeSupplierStatusDto {
  @ApiProperty({
    description: '目标状态：1 合格 / 2 观察 / 0 停用',
    example: 0,
    enum: [0, 1, 2],
  })
  @IsIn([0, 1, 2], { message: 'status 只能是 0、1 或 2' })
  status!: number;

  @ApiProperty({
    description: '变更原因（必填，写入审计日志）',
    example: '资质过期未续',
    maxLength: 200,
  })
  @IsString({ message: '变更原因必须是字符串' })
  @IsNotEmpty({ message: '请填写变更原因' })
  @MaxLength(200, { message: '变更原因长度不能超过 200' })
  reason!: string;
}
