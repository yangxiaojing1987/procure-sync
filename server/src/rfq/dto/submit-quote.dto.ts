import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** 单条报价明细入参 */
export class SubmitQuoteItemDto {
  @ApiProperty({
    description: '询价明细主键（字符串形式）',
    example: '16',
    maxLength: 20,
  })
  @IsString({ message: 'rfqItemId 必须是字符串' })
  @MaxLength(20, { message: 'rfqItemId 最长 20 个字符' })
  @Matches(/^\d+$/, { message: 'rfqItemId 必须是数字字符串' })
  rfqItemId!: string;

  @ApiProperty({
    description: '单价（字符串，最多 4 位小数，必须大于 0；含税或不含税由 isTaxIncluded 决定）',
    example: '2500.0000',
  })
  @IsString({ message: 'unitPrice 必须是字符串' })
  @Matches(/^(?!0+(?:\.0+)?$)\d{1,14}(?:\.\d{1,4})?$/, {
    message: 'unitPrice 必须大于 0，且最多 4 位小数',
  })
  unitPrice!: string;

  @ApiPropertyOptional({
    description: '税率（百分比，字符串，最多 2 位小数，默认 13.00）',
    example: '13.00',
    default: '13.00',
  })
  @IsOptional()
  @IsString({ message: 'taxRate 必须是字符串' })
  @Matches(/^\d{1,3}(?:\.\d{1,2})?$/, {
    message: 'taxRate 格式不正确，应为最多两位小数的数字',
  })
  taxRate?: string;

  @ApiPropertyOptional({
    description: '单价是否含税，不传默认 true',
    example: true,
    default: true,
  })
  @IsOptional()
  @IsBoolean({ message: 'isTaxIncluded 必须是布尔值' })
  isTaxIncluded?: boolean;

  @ApiPropertyOptional({
    description: '交货天数，可为空，不能为负数',
    example: 7,
    nullable: true,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'deliveryDays 必须是整数' })
  @Min(0, { message: 'deliveryDays 不能为负数' })
  deliveryDays?: number | null;
}

/** 录入或覆盖某家供应商的报价入参 */
export class SubmitQuoteDto {
  @ApiProperty({
    description: '供应商主键（字符串形式），必须在该询价单受邀范围内',
    example: '1',
    maxLength: 20,
  })
  @IsString({ message: 'supplierId 必须是字符串' })
  @MaxLength(20, { message: 'supplierId 最长 20 个字符' })
  @Matches(/^\d+$/, { message: 'supplierId 必须是数字字符串' })
  supplierId!: string;

  @ApiPropertyOptional({
    description: '报价备注，可为空',
    example: '含税含运费',
    maxLength: 500,
    nullable: true,
  })
  @IsOptional()
  @IsString({ message: 'remark 必须是字符串' })
  @MaxLength(500, { message: 'remark 最长 500 个字符' })
  remark?: string | null;

  @ApiProperty({
    description: '报价明细列表，必须覆盖该询价单全部 rfq_item',
    type: [SubmitQuoteItemDto],
  })
  @IsArray({ message: 'items 必须是数组' })
  @ValidateNested({ each: true })
  @Type(() => SubmitQuoteItemDto)
  items!: SubmitQuoteItemDto[];
}
