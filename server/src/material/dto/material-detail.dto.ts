import { ApiProperty } from '@nestjs/swagger';
import { MaterialItemDto } from './material-list.dto.js';

/** 物料别名 */
export class MaterialAliasDto {
  @ApiProperty({ description: '别名主键', example: '1' })
  id!: string;

  @ApiProperty({ description: '别名文本', example: '戴尔服务器' })
  alias!: string;
}

/** 物料详情：主信息 + 别名列表 */
export class MaterialDetailDto extends MaterialItemDto {
  @ApiProperty({
    description: '该物料的别名列表，AI 匹配时会用到',
    type: [MaterialAliasDto],
  })
  aliases!: MaterialAliasDto[];
}