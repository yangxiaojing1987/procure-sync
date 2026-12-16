import { PartialType } from '@nestjs/swagger';
import { CreateMaterialDto } from './create-material.dto.js';

/**
 * 修改物料入参：所有字段可选。
 * code 可以传，但值必须与库中一致——不一致时接口返回 DATA2008。
 */
export class UpdateMaterialDto extends PartialType(CreateMaterialDto) {}