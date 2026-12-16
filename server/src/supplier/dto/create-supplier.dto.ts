import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * 新建供应商入参。
 * 供应商编码由后端自动生成，不由前端传。
 *
 * taxNo 与 qualificationExpire 的格式/缺失校验放在 service 里做，
 * 以便返回业务错误码 DATA2011 / DATA2012，而不是参数校验的 DATA2004。
 */
export class CreateSupplierDto {
  @ApiProperty({
    description: '供应商名称',
    example: '天津新供应商有限公司',
    maxLength: 128,
  })
  @IsString({ message: '供应商名称必须是字符串' })
  @IsNotEmpty({ message: '请输入供应商名称' })
  @MaxLength(128, { message: '供应商名称长度不能超过 128' })
  name!: string;

  @ApiProperty({
    description: '税号（18 位统一社会信用代码）',
    example: '91120101MA05X0012B',
  })
  @IsOptional()
  @IsString({ message: '税号必须是字符串' })
  taxNo?: string;

  @ApiPropertyOptional({
    description: '联系人，可为空',
    example: '王经理',
    maxLength: 32,
  })
  @IsOptional()
  @IsString({ message: '联系人必须是字符串' })
  @MaxLength(32, { message: '联系人长度不能超过 32' })
  contactName?: string | null;

  @ApiPropertyOptional({
    description: '联系电话，可为空',
    example: '13800000009',
    maxLength: 32,
  })
  @IsOptional()
  @IsString({ message: '联系电话必须是字符串' })
  @MaxLength(32, { message: '联系电话长度不能超过 32' })
  contactPhone?: string | null;

  @ApiPropertyOptional({
    description: '银行账号，可为空；入库前会去掉所有空格，去空格后长度不超过 64',
    example: '6222 0000 0000 1009',
  })
  @IsOptional()
  @IsString({ message: '银行账号必须是字符串' })
  bankAccount?: string;

  @ApiProperty({
    description: '资质到期日，格式 YYYY-MM-DD',
    example: '2028-01-31',
  })
  @IsOptional()
  @IsString({ message: '资质到期日必须是字符串' })
  qualificationExpire?: string;

  @ApiPropertyOptional({
    description: '状态：1 合格 / 2 观察 / 0 停用，默认 1',
    example: 1,
    enum: [0, 1, 2],
    default: 1,
  })
  @IsOptional()
  @IsIn([0, 1, 2], { message: 'status 只能是 0、1 或 2' })
  status?: number;
}
