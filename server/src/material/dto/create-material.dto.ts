import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

/**
 * 新建物料入参。
 * 金额类字段一律用字符串传输，避免 JS 浮点误差（见 08 文档 3. 统一约定）。
 */
export class CreateMaterialDto {
  @ApiProperty({
    description: '物料编码，只能包含字母、数字与短横线，全局唯一',
    example: 'MA-1021',
    maxLength: 32,
  })
  @IsString()
  @MaxLength(32, { message: '编码长度不能超过 32' })
  @Matches(/^[A-Za-z0-9-]+$/, {
    message: '编码只能包含字母、数字与短横线',
  })
  code!: string;

  @ApiProperty({
    description: '物料名称',
    example: '硬盘',
    maxLength: 128,
  })
  @IsString()
  @MaxLength(128, { message: '名称长度不能超过 128' })
  name!: string;

  @ApiPropertyOptional({
    description: '规格型号，可为空',
    example: 'SATA 4T 企业级',
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128, { message: '规格长度不能超过 128' })
  spec?: string;

  @ApiProperty({
    description: '品类编码',
    example: 'IT',
    enum: ['IT', 'PACK', 'WARE', 'MEDIA'],
  })
  @IsString()
  @MaxLength(32, { message: '品类编码长度不能超过 32' })
  categoryCode!: string;

  @ApiProperty({
    description: '计量单位',
    example: '块',
    default: '台',
    maxLength: 16,
  })
  @IsString()
  @MaxLength(16, { message: '单位长度不能超过 16' })
  unit!: string;

  @ApiProperty({
    description: '税率（百分比），字符串形式，最多两位小数',
    example: '13.00',
    default: '13.00',
  })
  @IsString()
  @Matches(/^\d{1,3}(\.\d{1,2})?$/, {
    message: '税率格式不正确，应为最多两位小数的数字，如 13 或 13.00',
  })
  taxRate!: string;

  @ApiPropertyOptional({
    description: '状态：1 启用 / 0 停用，默认 1',
    example: 1,
    enum: [0, 1],
    default: 1,
  })
  @IsOptional()
  @IsIn([0, 1], { message: 'status 只能是 0 或 1' })
  status?: number;
}