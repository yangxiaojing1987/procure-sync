import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { RequestUser } from '../auth/jwt-auth.guard.js';
import { RequirePermission } from '../auth/permission.decorator.js';
import { CreateMaterialDto } from './dto/create-material.dto.js';
import {
  DuplicateCheckDto,
  QueryDuplicateDto,
} from './dto/duplicate-check.dto.js';
import { MaterialDetailDto } from './dto/material-detail.dto.js';
import {
  MaterialItemDto,
  PaginatedMaterialDto,
} from './dto/material-list.dto.js';
import { QueryMaterialDto } from './dto/query-material.dto.js';
import { UpdateMaterialDto } from './dto/update-material.dto.js';
import { MaterialService } from './material.service.js';

@ApiTags('M2 主数据 · 物料')
@Controller('materials')
export class MaterialController {
  constructor(private readonly materialService: MaterialService) {}

  @Get()
  @ApiOperation({
    summary: '物料列表（分页 + 关键字 + 筛选）',
    description:
      '分页返回物料主数据。支持按物料编码/名称关键字模糊搜索（忽略大小写），' +
      '按品类与状态精确筛选。已软删除的物料不会出现在结果里。',
  })
  @ApiOkResponse({ description: '分页结果', type: PaginatedMaterialDto })
  findAll(@Query() query: QueryMaterialDto): Promise<PaginatedMaterialDto> {
    return this.materialService.findAll(query);
  }

  // 注意：这个路由必须排在 :id 之前，
  // 否则 /materials/check-duplicate 会被 :id 抢先匹配，id 变成 "check-duplicate"
  @Get('check-duplicate')
  @ApiOperation({
    summary: '物料查重（按名称/规格相似度）',
    description:
      '用 PostgreSQL pg_trgm 的 similarity() 计算相似度，结果分两档：' +
      'strong（≥0.85，强提示）与 weak（0.3–0.85，弱提示）。' +
      '只做提示，不阻断保存。',
  })
  @ApiOkResponse({ description: '两档相似物料', type: DuplicateCheckDto })
  checkDuplicate(
    @Query() query: QueryDuplicateDto,
  ): Promise<DuplicateCheckDto> {
    return this.materialService.checkDuplicate(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: '物料详情（含别名列表）',
  })
  @ApiParam({ name: 'id', description: '物料主键', example: '1' })
  @ApiOkResponse({ description: '物料详情', type: MaterialDetailDto })
  findOne(@Param('id') id: string): Promise<MaterialDetailDto> {
    return this.materialService.findOne(id);
  }

  @Post()
  @ApiOperation({
    summary: '新建物料',
    description:
      '编码全局唯一（已软删除的编码不算重复，可以重新启用）。' +
      '编码只能包含字母、数字与短横线。',
  })
  @ApiCreatedResponse({ description: '新建成功', type: MaterialItemDto })
  @RequirePermission('md:material:create')
  create(
    @Body() dto: CreateMaterialDto,
    @CurrentUser() user: RequestUser,
  ): Promise<MaterialItemDto> {
    return this.materialService.create(dto, {
      id: user.id,
      name: user.displayName,
    });
  }

  @Put(':id')
  @ApiOperation({
    summary: '修改物料',
    description:
      '编码创建后不可修改，请求体带 code 但与库中不一致会返回 400 DATA2008。',
  })
  @ApiParam({ name: 'id', description: '物料主键', example: '1' })
  @ApiOkResponse({ description: '修改后的记录', type: MaterialItemDto })
  @RequirePermission('md:material:create')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateMaterialDto,
    @CurrentUser() user: RequestUser,
  ): Promise<MaterialItemDto> {
    return this.materialService.update(id, dto, {
      id: user.id,
      name: user.displayName,
    });
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: '删除物料（软删除）',
    description:
      '只写 deleted_at，不物理删除。被需求单/询价单/订单引用过的物料会被拒绝，' +
      '返回 409 DATA2009，应改为停用。',
  })
  @ApiParam({ name: 'id', description: '物料主键', example: '1' })
  @ApiNoContentResponse({ description: '删除成功，无响应体' })
  @RequirePermission('md:material:create')
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: RequestUser,
  ): Promise<void> {
    await this.materialService.remove(id, {
      id: user.id,
      name: user.displayName,
    });
  }
}