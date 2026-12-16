import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/** 查重入参 */
export class QueryDuplicateDto {
  @ApiProperty({
    description: '待查的物料名称',
    example: '服务器',
    maxLength: 128,
  })
  @IsString()
  @MaxLength(128)
  name!: string;

  @ApiPropertyOptional({
    description: '待查的规格型号，参与相似度比较',
    example: 'R750 2U',
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  spec?: string;

  @ApiPropertyOptional({
    description: '要排除的物料 ID，编辑时传自身 ID',
    example: '1',
  })
  @IsOptional()
  @IsString()
  excludeId?: string;
}

/** 单条相似物料 */
export class DuplicateItemDto {
  @ApiProperty({ description: '物料主键', example: '1' })
  id!: string;

  @ApiProperty({ description: '物料编码', example: 'MA-1001' })
  code!: string;

  @ApiProperty({ description: '物料名称', example: '机架式服务器' })
  name!: string;

  @ApiProperty({
    description: '规格型号',
    example: 'Dell R750 2U 双路',
    nullable: true,
  })
  spec!: string | null;

  @ApiProperty({
    description: '相似度得分，0–1，越大越像',
    example: 0.31,
  })
  score!: number;
}

/**
 * 查重结果分两档返回。
 * 只用一个阈值会把「服务器」这种短词全漏掉，而短词恰恰最容易建重复。
 */
export class DuplicateCheckDto {
  @ApiProperty({
    description: '强相似（score ≥ 0.85），前端用黄色横幅提示',
    type: [DuplicateItemDto],
  })
  strong!: DuplicateItemDto[];

  @ApiProperty({
    description: '弱相似（0.3 ≤ score < 0.85），前端用灰色淡条提示',
    type: [DuplicateItemDto],
  })
  weak!: DuplicateItemDto[];
}