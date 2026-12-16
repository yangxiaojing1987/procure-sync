import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  Allow,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * 修改供应商入参：除 code 外所有字段可选，传了才更新。
 * code 允许出现在请求体里但会被忽略（不报错）。
 * status 不允许通过 PUT 修改，状态只能走 PATCH /:id/status；
 * 请求体带 status 时同样忽略且不报错（保留占位以通过全局 whitelist 校验）。
 * bankAccount 不传或传空串时保持库里原值不变。
 */
export class UpdateSupplierDto {
  @ApiPropertyOptional({
    description: '供应商编码创建后不可修改，传了也会被忽略',
    example: 'SUP-001',
  })
  @Allow()
  code?: unknown;

  @ApiPropertyOptional({
    description: '供应商名称',
    example: '天津新供应商有限公司',
    maxLength: 128,
  })
  @IsOptional()
  @IsString({ message: '供应商名称必须是字符串' })
  @IsNotEmpty({ message: '供应商名称不能为空' })
  @MaxLength(128, { message: '供应商名称长度不能超过 128' })
  name?: string;

  @ApiPropertyOptional({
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
    description: '银行账号；不传或传空串时保持原值不变',
    example: '6222 0000 0000 1009',
  })
  @IsOptional()
  @IsString({ message: '银行账号必须是字符串' })
  bankAccount?: string;

  @ApiPropertyOptional({
    description: '资质到期日，格式 YYYY-MM-DD',
    example: '2028-01-31',
  })
  @IsOptional()
  @IsString({ message: '资质到期日必须是字符串' })
  qualificationExpire?: string;

  @ApiPropertyOptional({
    description: '状态不可通过修改接口变更，传了也会被忽略；请使用 PATCH /suppliers/:id/status',
    deprecated: true,
  })
  @Allow()
  status?: unknown;
}
