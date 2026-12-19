import { HttpStatus, Injectable } from '@nestjs/common';
import { BusinessException } from '../common/exceptions/business.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateMaterialDto } from './dto/create-material.dto.js';
import type {
  DuplicateCheckDto,
  DuplicateItemDto,
  QueryDuplicateDto,
} from './dto/duplicate-check.dto.js';
import type {
  MaterialAliasDto,
  MaterialDetailDto,
} from './dto/material-detail.dto.js';
import type {
  MaterialItemDto,
  PaginatedMaterialDto,
} from './dto/material-list.dto.js';
import type { QueryMaterialDto } from './dto/query-material.dto.js';
import type { UpdateMaterialDto } from './dto/update-material.dto.js';

/** 从 Prisma 查出来的行，只声明本模块用得到的字段 */
type MaterialRow = {
  id: bigint;
  code: string;
  name: string;
  spec: string | null;
  category_code: string;
  unit: string;
  tax_rate: { toFixed(digits: number): string };
  status: number;
  created_at: Date;
  updated_at: Date;
};

type MaterialAliasRow = { id: bigint; alias: string };

export interface MaterialOperator {
  id: string;
  name: string;
}

@Injectable()
export class MaterialService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 物料列表。
   *
   * 两条 SQL：一条取当页数据，一条数总数。
   * 不在主表上 JOIN 别名或明细表——一对多 JOIN 会把行数放大，分页立刻失真。
   */
  async findAll(query: QueryMaterialDto): Promise<PaginatedMaterialDto> {
    const { page, pageSize, keyword, category, status } = query;

    const where: Prisma.materialWhereInput = {
      // 软删除的行默认不返回
      deleted_at: null,
    };

    if (category) {
      where.category_code = category;
    }
    if (status !== undefined) {
      where.status = status;
    }

    const kw = keyword?.trim();
    if (kw) {
      // name 上有 GIN trgm 索引，ILIKE '%kw%' 能走索引；
      // 少于 3 个字符时 trgm 索引失效，退化为顺序扫描（数据量小无影响）
      where.OR = [
        { code: { contains: kw, mode: 'insensitive' } },
        { name: { contains: kw, mode: 'insensitive' } },
        // 按别名也命中物料，用关系过滤生成 EXISTS，不产生 JOIN 放大行数
        {
          material_alias: {
            some: { alias: { contains: kw, mode: 'insensitive' } },
          },
        },
      ];
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.material.findMany({
        where,
        orderBy: { code: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.material.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toItem(row as MaterialRow)),
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  }

  /** 物料详情：主信息 + 别名列表 */
  async findOne(id: string): Promise<MaterialDetailDto> {
    const materialId = this.toId(id);

    const row = await this.prisma.material.findFirst({
      where: { id: materialId, deleted_at: null },
      include: {
        material_alias: {
          select: { id: true, alias: true },
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!row) {
      throw new BusinessException(
        'DATA2005',
        '物料不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.toDetail(
      row as MaterialRow & { material_alias: MaterialAliasRow[] },
    );
  }

  /**
   * 物料查重。
   *
   * 两路合并，缺一路都会漏：
   *   1. 子串命中（ILIKE）—— 用户搜「服务器」找名字含「服务器」的物料，
   *      这是最典型的输入，相似度算法反而算不出来；
   *   2. trigram 相似度 —— 字面不同但写法接近，如「服务器机柜」vs「机架式服务器」。
   *
   * 实测：similarity('机架式服务器','服务器') = 0.2222，低于 pg_trgm 默认阈值 0.3，
   * 只用 % 操作符查询会一条都返回不了。所以子串命中必须单独作为一路。
   *
   * 返回分两档：≥0.85 强提示，0.3–0.85 弱提示。只做提示，不阻断保存。
   */
  async checkDuplicate(query: QueryDuplicateDto): Promise<DuplicateCheckDto> {
    const name = query.name.trim();
    if (!name) {
      return { strong: [], weak: [] };
    }

    const spec = query.spec?.trim() ?? '';
    const excludeId = query.excludeId ? this.toId(query.excludeId) : null;
    // ILIKE 里的 % 和 _ 是通配符，用户输入要转义，否则「100%纯度」会匹配到一堆
    const nameLike = this.escapeLike(name);
    const specLike = this.escapeLike(spec);

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: bigint;
        code: string;
        name: string;
        spec: string | null;
        score: number;
      }>
    >`
      select id, code, name, spec,
             greatest(
               case when name ilike '%' || ${nameLike} || '%' then 1.0::real else 0::real end,
               case when ${spec} <> '' and coalesce(spec, '') ilike '%' || ${specLike} || '%'
                    then 1.0::real else 0::real end,
               similarity(name, ${name}),
               similarity(coalesce(spec, ''), coalesce(${spec}, ''))
             ) as score
      from material
      where deleted_at is null
        and (${excludeId}::bigint is null or id <> ${excludeId}::bigint)
        and (
          name ilike '%' || ${nameLike} || '%'
          or (${spec} <> '' and coalesce(spec, '') ilike '%' || ${specLike} || '%')
          or name % ${name}
          or (${spec} <> '' and coalesce(spec, '') % ${spec})
        )
      order by score desc
      limit 5
    `;

    const strong: DuplicateItemDto[] = [];
    const weak: DuplicateItemDto[] = [];

    for (const row of rows) {
      const item: DuplicateItemDto = {
        id: row.id.toString(),
        code: row.code,
        name: row.name,
        spec: row.spec,
        score: Number(row.score),
      };
      if (item.score >= 0.85) {
        strong.push(item);
      } else if (item.score >= 0.3) {
        weak.push(item);
      }
    }

    return { strong, weak };
  }

  /** 新建物料。编码在未删除范围内唯一；业务写入与审计在同一事务 */
  async create(
    dto: CreateMaterialDto,
    operator: MaterialOperator,
  ): Promise<MaterialItemDto> {
    const operatorId = BigInt(operator.id);

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const exists = await tx.material.findFirst({
          where: { code: dto.code, deleted_at: null },
          select: { id: true },
        });
        if (exists) {
          throw new BusinessException(
            'DATA2001',
            '物料编码已存在',
            HttpStatus.CONFLICT,
          );
        }

        const row = await tx.material.create({
          data: {
            code: dto.code,
            name: dto.name,
            spec: dto.spec ?? null,
            category_code: dto.categoryCode,
            unit: dto.unit,
            tax_rate: dto.taxRate,
            status: dto.status ?? 1,
          },
        });

        await this.writeAudit(tx, {
          bizId: row.id,
          action: 'CREATE',
          operatorId,
          operatorName: operator.name,
          afterData: {
            code: row.code,
            name: row.name,
            categoryCode: row.category_code,
            unit: row.unit,
            taxRate: row.tax_rate.toFixed(2),
            status: row.status,
          },
        });

        return row;
      });
      return this.toItem(created as MaterialRow);
    } catch (error) {
      // 并发场景：两个请求同时通过上面的查询，靠唯一索引兜底
      if (this.isUniqueViolation(error)) {
        throw new BusinessException(
          'DATA2001',
          '物料编码已存在',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  /** 修改物料。编码创建后不可变更；审计只记录实际发生变化的字段 */
  async update(
    id: string,
    dto: UpdateMaterialDto,
    operator: MaterialOperator,
  ): Promise<MaterialItemDto> {
    const materialId = this.toId(id);
    const operatorId = BigInt(operator.id);

    const updated = await this.prisma.$transaction(async (tx) => {
      const current = await tx.material.findFirst({
        where: { id: materialId, deleted_at: null },
      });
      if (!current) {
        throw new BusinessException(
          'DATA2005',
          '物料不存在',
          HttpStatus.NOT_FOUND,
        );
      }
      if (dto.code !== undefined && dto.code !== current.code) {
        throw new BusinessException(
          'DATA2008',
          '物料编码创建后不可修改',
          HttpStatus.BAD_REQUEST,
        );
      }

      const data: Prisma.materialUpdateInput = {};
      if (dto.name !== undefined) data.name = dto.name;
      if (dto.spec !== undefined) data.spec = dto.spec;
      if (dto.categoryCode !== undefined) data.category_code = dto.categoryCode;
      if (dto.unit !== undefined) data.unit = dto.unit;
      if (dto.taxRate !== undefined) data.tax_rate = dto.taxRate;
      if (dto.status !== undefined) data.status = dto.status;

      const row = await tx.material.update({
        where: { id: materialId },
        data,
      });

      const beforeRow = current as MaterialRow;
      const afterRow = row as MaterialRow;
      const pairs: Array<
        [string, string | number | null, string | number | null]
      > = [
        ['name', beforeRow.name, afterRow.name],
        ['spec', beforeRow.spec, afterRow.spec],
        ['categoryCode', beforeRow.category_code, afterRow.category_code],
        ['unit', beforeRow.unit, afterRow.unit],
        ['taxRate', beforeRow.tax_rate.toFixed(2), afterRow.tax_rate.toFixed(2)],
        ['status', beforeRow.status, afterRow.status],
      ];
      const beforeData: Record<string, string | number | null> = {};
      const afterData: Record<string, string | number | null> = {};
      for (const [key, beforeValue, afterValue] of pairs) {
        if (beforeValue !== afterValue) {
          beforeData[key] = beforeValue;
          afterData[key] = afterValue;
        }
      }

      const changedKeys = Object.keys(afterData);
      if (changedKeys.length > 0) {
        const action =
          changedKeys.length === 1 && changedKeys[0] === 'status'
            ? 'STATUS_CHANGE'
            : 'UPDATE';
        await this.writeAudit(tx, {
          bizId: materialId,
          action,
          operatorId,
          operatorName: operator.name,
          beforeData,
          afterData,
        });
      }

      return row;
    });
    return this.toItem(updated as MaterialRow);
  }

  /**
   * 软删除物料：写 deleted_at，不真删。
   * 被单据引用过的一律拒绝——删了会让历史单据指向一条不存在的物料。
   * 业务写入与审计在同一事务。
   */
  async remove(id: string, operator: MaterialOperator): Promise<void> {
    const materialId = this.toId(id);
    const operatorId = BigInt(operator.id);

    await this.prisma.$transaction(async (tx) => {
      const current = await tx.material.findFirst({
        where: { id: materialId, deleted_at: null },
        select: { id: true, code: true, name: true },
      });
      if (!current) {
        throw new BusinessException(
          'DATA2005',
          '物料不存在',
          HttpStatus.NOT_FOUND,
        );
      }

      const [demandCount, rfqCount, orderCount] = await Promise.all([
        tx.purchase_demand_item.count({
          where: { material_id: materialId },
        }),
        tx.rfq_item.count({ where: { material_id: materialId } }),
        tx.purchase_order_item.count({
          where: { material_id: materialId },
        }),
      ]);

      const total = demandCount + rfqCount + orderCount;
      if (total > 0) {
        throw new BusinessException(
          'DATA2009',
          `该物料已被 ${total} 张单据引用，不允许删除，请改为停用`,
          HttpStatus.CONFLICT,
        );
      }

      await tx.material.update({
        where: { id: materialId },
        data: { deleted_at: new Date() },
      });

      await this.writeAudit(tx, {
        bizId: materialId,
        action: 'DELETE',
        operatorId,
        operatorName: operator.name,
        beforeData: { code: current.code, name: current.name },
      });
    });
  }

  /** 在业务事务内写审计日志（prev_hash / hash 暂为 null） */
  private async writeAudit(
    tx: Prisma.TransactionClient,
    entry: {
      bizId: bigint;
      action: string;
      operatorId: bigint;
      operatorName: string;
      beforeData?: Prisma.InputJsonValue;
      afterData?: Prisma.InputJsonValue;
    },
  ): Promise<void> {
    await tx.audit_log.create({
      data: {
        biz_type: 'material',
        biz_id: entry.bizId,
        action: entry.action,
        operator_id: entry.operatorId,
        operator_name: entry.operatorName,
        ...(entry.beforeData === undefined
          ? {}
          : { before_data: entry.beforeData }),
        ...(entry.afterData === undefined
          ? {}
          : { after_data: entry.afterData }),
        prev_hash: null,
        hash: null,
      },
    });
  }

  /** 路径参数转主键，非法格式直接 400，不要让 BigInt 抛原始错误 */
  private toId(id: string): bigint {
    if (!/^\d+$/.test(id)) {
      throw new BusinessException(
        'DATA2004',
        '物料 ID 格式不正确',
        HttpStatus.BAD_REQUEST,
      );
    }
    return BigInt(id);
  }

  /** ILIKE 通配符转义，避免用户输入 % 或 _ 变成模式通配 */
  private escapeLike(input: string): string {
    return input.replace(/[\\%_]/g, (char) => `\\${char}`);
  }

  /** 唯一约束冲突（P2002），不依赖具体的错误类，避免 Prisma 版本差异 */
  private isUniqueViolation(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 'P2002'
    );
  }

  /** 数据库列名 → 接口字段名；BigInt 与 Decimal 转字符串 */
  private toItem(row: MaterialRow): MaterialItemDto {
    return {
      id: row.id.toString(),
      code: row.code,
      name: row.name,
      spec: row.spec,
      categoryCode: row.category_code,
      unit: row.unit,
      taxRate: row.tax_rate.toFixed(2),
      status: row.status,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  }

  private toDetail(
    row: MaterialRow & { material_alias: MaterialAliasRow[] },
  ): MaterialDetailDto {
    const aliases: MaterialAliasDto[] = row.material_alias.map((alias) => ({
      id: alias.id.toString(),
      alias: alias.alias,
    }));
    return { ...this.toItem(row), aliases };
  }
}