import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/** 新建 / 修改需求单的明细入参 */
export class DemandItemInputDto {
  @ApiPropertyOptional({
    description: '关联物料主键（字符串形式），传了会用物料库中的名称/规格/单位覆盖入参',
    example: '1',
    maxLength: 20,
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'number') return String(value);
    return value;
  })
  @IsString({ message: 'materialId 必须是字符串' })
  @MaxLength(20, { message: 'materialId 最长 20 个字符' })
  @Matches(/^\d+$/, { message: 'materialId 格式不正确' })
  materialId?: string;

  @ApiProperty({
    description: '物料名称',
    example: '机架式服务器',
    maxLength: 128,
  })
  @IsString({ message: '物料名称必须是字符串' })
  @IsNotEmpty({ message: '请输入物料名称' })
  @MaxLength(128, { message: '物料名称长度不能超过 128' })
  materialName!: string;

  @ApiPropertyOptional({
    description: '规格型号，可为空',
    example: 'Dell R750 2U 双路',
    maxLength: 128,
  })
  @IsOptional()
  @IsString({ message: '规格型号必须是字符串' })
  @MaxLength(128, { message: '规格型号长度不能超过 128' })
  spec?: string | null;

  @ApiProperty({
    description: '数量，必须大于 0，最多 3 位小数（可传数字或数字字符串）',
    example: '2',
  })
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return value;
    if (typeof value === 'number' || typeof value === 'string') {
      return String(value).trim();
    }
    return value;
  })
  @IsString({ message: '数量必须是数字或数字字符串' })
  @Matches(/^(?!0+(?:\.0+)?$)\d{1,15}(?:\.\d{1,3})?$/, {
    message: '数量必须大于 0，且最多 3 位小数',
  })
  quantity!: string;

  @ApiProperty({
    description: '计量单位',
    example: '台',
    maxLength: 16,
  })
  @IsString({ message: '计量单位必须是字符串' })
  @IsNotEmpty({ message: '请输入计量单位' })
  @MaxLength(16, { message: '计量单位长度不能超过 16' })
  unit!: string;

  @ApiPropertyOptional({
    description: '预估单价，可选，默认 0，最多 4 位小数（可传数字或数字字符串）',
    example: '43000.0000',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'number' || typeof value === 'string') {
      return String(value).trim();
    }
    return value;
  })
  @IsString({ message: '预估单价必须是数字或数字字符串' })
  @Matches(/^\d{1,14}(?:\.\d{1,4})?$/, {
    message: '预估单价必须大于等于 0，且最多 4 位小数',
  })
  estPrice?: string;
}

/**
 * 新建需求单（草稿）入参。
 * 不包含 deptName：部门来自需求提出人的账号，前端不需要传，也不允许指定。
 */
export class CreateDemandDto {
  @ApiProperty({
    description: '需求单标题',
    example: 'IT 机房扩容服务器采购',
    maxLength: 128,
  })
  @IsString({ message: '标题必须是字符串' })
  @IsNotEmpty({ message: '请输入标题' })
  @MaxLength(128, { message: '标题长度不能超过 128' })
  title!: string;

  @ApiPropertyOptional({
    description: '期望到货日期（YYYY-MM-DD），可为空',
    example: '2026-12-31',
  })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null || value === '') return undefined;
    return value;
  })
  @IsString({ message: '期望到货日期必须是字符串' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: '期望到货日期格式不正确，应为 YYYY-MM-DD',
  })
  needDate?: string;

  @ApiPropertyOptional({
    description: '备注，可为空',
    example: '现有机房承载不足',
    maxLength: 500,
  })
  @IsOptional()
  @IsString({ message: '备注必须是字符串' })
  @MaxLength(500, { message: '备注长度不能超过 500' })
  remark?: string | null;

  @ApiProperty({
    description: '需求明细，至少 1 条',
    type: [DemandItemInputDto],
  })
  @IsArray({ message: '明细必须是数组' })
  @ValidateNested({ each: true })
  @Type(() => DemandItemInputDto)
  items!: DemandItemInputDto[];
}
