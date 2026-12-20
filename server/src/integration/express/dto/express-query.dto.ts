import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches } from 'class-validator';

export class ExpressQueryDto {
  @ApiProperty({
    description: '运单号，6-40 位字母或数字',
    example: 'YT1234567890123',
  })
  @IsString({ message: '运单号必须是字符串' })
  @Matches(/^[A-Za-z0-9]{6,40}$/, {
    message: '运单号必须为 6-40 位字母或数字',
  })
  nu!: string;

  @ApiPropertyOptional({
    description: '快递公司编码，例如 yuantong、sf、jd',
    example: 'yuantong',
  })
  @IsOptional()
  @IsString({ message: '快递公司编码必须是字符串' })
  @Matches(/^[a-z0-9]{2,20}$/, {
    message: '快递公司编码必须为 2-20 位小写字母或数字',
  })
  com?: string;

  @ApiPropertyOptional({
    description: '收件人手机号（部分快递公司需要）',
    example: '13800001234',
  })
  @IsOptional()
  @IsString({ message: '手机号必须是字符串' })
  @Matches(/^\d{4,20}$/, { message: '手机号必须为 4-20 位数字' })
  phone?: string;
}
