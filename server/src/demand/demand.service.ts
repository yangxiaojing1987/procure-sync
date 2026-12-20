import { HttpStatus, Injectable } from '@nestjs/common';
import { BusinessException } from '../common/exceptions/business.exception.js';
import {
  buildDemandScopeWhere,
  loadAccessContext,
} from '../common/scope/data-scope.js';
import type { Prisma } from '../generated/prisma/client.js';
import { NotifyService } from '../notify/notify.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ApproveDemandDto } from './dto/approve-demand.dto.js';
import type {
  CreateDemandDto,
  DemandItemInputDto,
} from './dto/create-demand.dto.js';
import type { RejectDemandDto } from './dto/reject-demand.dto.js';
import type {
  DemandDetailDto,
  DemandItemDto,
} from './dto/demand-detail.dto.js';
import type {
  DemandListItemDto,
  PaginatedDemandDto,
} from './dto/demand-list.dto.js';
import type { QueryDemandDto } from './dto/query-demand.dto.js';
import type { UpdateDemandDto } from './dto/update-demand.dto.js';

export interface DemandOperator {
  id: string;
  name: string;
  deptName: string | null;
}

type DemandRow = {
  id: bigint;
  demand_no: string;
  title: string;
  dept_name: string;
  requester_id: bigint;
  status: string;
  total_amount: { toFixed(digits: number): string };
  need_date: Date | null;
  remark: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
};

type DemandItemRow = {
  id: bigint;
  material_id: bigint | null;
  material_name: string;
  spec: string | null;
  quantity: { toFixed(digits: number): string };
  unit: string;
  est_price: { toFixed(digits: number): string };
  amount: { toFixed(digits: number): string } | null;
};

type DemandListRow = DemandRow & {
  sys_user: { display_name: string };
  _count: { purchase_demand_item: number };
};

type DemandDetailRow = DemandListRow & {
  purchase_demand_item: DemandItemRow[];
};

type ResolvedItem = {
  materialId: bigint | null;
  materialName: string;
  spec: string | null;
  quantity: string;
  unit: string;
  estPrice: string;
};

const MAX_BIGINT = 9223372036854775807n;

const DEMAND_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  PENDING: '待审批',
  APPROVED: '已通过',
  IN_RFQ: '询价中',
  CLOSED: '已关闭',
  REJECTED: '已驳回',
};

@Injectable()
export class DemandService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotifyService,
  ) {}

  /** 需求单列表：分页 + 关键字 + 状态 + 日期范围 + 只看我的 */
  async findAll(
    query: QueryDemandDto,
    operator: DemandOperator,
  ): Promise<PaginatedDemandDto> {
    const { page, pageSize } = query;

    const access = await loadAccessContext(
      this.prisma,
      operator.id,
      operator.deptName,
    );
    const scopeWhere = buildDemandScopeWhere(access);

    const where: Prisma.purchase_demandWhereInput = {
      deleted_at: null,
    };

    if (query.status) {
      where.status = query.status;
    }

    const kw = query.keyword?.trim();
    const andConditions: Prisma.purchase_demandWhereInput[] = [];
    if (kw) {
      andConditions.push({
        OR: [
          { demand_no: { contains: kw, mode: 'insensitive' } },
          { title: { contains: kw, mode: 'insensitive' } },
        ],
      });
    }
    if (scopeWhere) {
      andConditions.push(scopeWhere);
    }
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    if (query.dateFrom || query.dateTo) {
      // need_date 是 date 类型，按 YYYY-MM-DD 的 UTC 零点/当天末作为字符串边界比较；
      // Prisma 要求完整 ISO-8601，这里只补 UTC 后缀，不做服务器本地时区换算；
      // need_date 为 null 的单据在带日期条件时自然被排除
      where.need_date = {
        ...(query.dateFrom ? { gte: `${query.dateFrom}T00:00:00.000Z` } : {}),
        ...(query.dateTo ? { lte: `${query.dateTo}T23:59:59.999Z` } : {}),
      };
    }

    if (query.mine) {
      where.requester_id = this.toId(operator.id, '用户');
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.purchase_demand.findMany({
        where,
        include: {
          sys_user: { select: { display_name: true } },
          _count: { select: { purchase_demand_item: true } },
        },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.purchase_demand.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toListItem(row as DemandListRow)),
      total,
      page,
      pageSize,
    };
  }

  /** 需求单详情（GET :id）：带数据范围过滤，不可见按不存在返回 404 */
  async findOne(
    id: string,
    operator: DemandOperator,
  ): Promise<DemandDetailDto> {
    const access = await loadAccessContext(
      this.prisma,
      operator.id,
      operator.deptName,
    );
    const scopeWhere = buildDemandScopeWhere(access);
    return this.loadDetail(id, scopeWhere);
  }

  /** 写接口落库后返回详情：不带范围过滤，避免已写入却返回 404 */
  private async loadDetail(
    id: string,
    scopeWhere: Prisma.purchase_demandWhereInput | null = null,
  ): Promise<DemandDetailDto> {
    const demandId = this.toId(id, '需求单');

    const row = await this.prisma.purchase_demand.findFirst({
      where: { id: demandId, deleted_at: null, ...(scopeWhere ?? {}) },
      include: {
        sys_user: { select: { display_name: true } },
        purchase_demand_item: { orderBy: { id: 'asc' } },
        _count: { select: { purchase_demand_item: true } },
      },
    });

    if (!row) {
      throw new BusinessException(
        'DATA3001',
        '需求单不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.toDetail(row as DemandDetailRow);
  }

  /**
   * 新建需求单（草稿）。
   * 单号在事务内用 SELECT ... FOR UPDATE 锁 doc_sequence 发号；
   * 明细插入后由数据库计算 amount，再用 SUM(amount) 回写主表 total_amount。
   */
  async create(
    dto: CreateDemandDto,
    operator: DemandOperator,
  ): Promise<DemandDetailDto> {
    if (!dto.items || dto.items.length === 0) {
      throw new BusinessException(
        'DATA3003',
        '明细不能为空',
        HttpStatus.BAD_REQUEST,
      );
    }

    const operatorId = this.toId(operator.id, '用户');
    // 部门来自需求提出人的账号，前端不需要传，也不允许指定
    const deptName = operator.deptName ?? '';

    const createdId = await this.prisma.$transaction(async (tx) => {
      const items = await this.resolveItems(tx, dto.items);
      const demandNo = await this.nextDemandNo(tx);

      const header = await tx.purchase_demand.create({
        data: {
          demand_no: demandNo,
          title: dto.title,
          dept_name: deptName,
          requester_id: operatorId,
          status: 'DRAFT',
          need_date: this.parseDateOnly(dto.needDate),
          remark: dto.remark ?? null,
        },
      });

      await tx.purchase_demand_item.createMany({
        data: items.map((item) => ({
          demand_id: header.id,
          material_id: item.materialId,
          material_name: item.materialName,
          spec: item.spec,
          quantity: item.quantity,
          unit: item.unit,
          est_price: item.estPrice,
          // amount 是数据库生成列，绝对不能在这里赋值
        })),
      });

      const totalAmount = await this.sumItems(tx, header.id);
      const updated = await tx.purchase_demand.update({
        where: { id: header.id },
        data: { total_amount: totalAmount },
      });

      await tx.audit_log.create({
        data: {
          biz_type: 'demand',
          biz_id: header.id,
          action: 'CREATE',
          operator_id: operatorId,
          operator_name: operator.name,
          after_data: this.headerSnapshot(updated as DemandRow),
          prev_hash: null,
          hash: null,
        },
      });

      return header.id;
    });

    return this.loadDetail(createdId.toString());
  }

  /**
   * 修改需求单（仅草稿、仅本人）。
   * 明细采用全删重建，重算 total_amount。
   */
  async update(
    id: string,
    dto: UpdateDemandDto,
    operator: DemandOperator,
  ): Promise<DemandDetailDto> {
    if (!dto.items || dto.items.length === 0) {
      throw new BusinessException(
        'DATA3003',
        '明细不能为空',
        HttpStatus.BAD_REQUEST,
      );
    }

    const demandId = this.toId(id, '需求单');
    const operatorId = this.toId(operator.id, '用户');

    const current = await this.prisma.purchase_demand.findFirst({
      where: { id: demandId, deleted_at: null },
    });
    if (!current) {
      throw new BusinessException(
        'DATA3001',
        '需求单不存在',
        HttpStatus.NOT_FOUND,
      );
    }
    // 先校验归属再校验状态，越权一律 403
    if (current.requester_id !== operatorId) {
      throw new BusinessException(
        'DATA3004',
        '无权操作该需求单',
        HttpStatus.FORBIDDEN,
      );
    }
    if (current.status !== 'DRAFT') {
      throw this.stateError(current.status, '修改');
    }

    await this.prisma.$transaction(async (tx) => {
      const items = await this.resolveItems(tx, dto.items);

      await tx.purchase_demand_item.deleteMany({
        where: { demand_id: demandId },
      });
      await tx.purchase_demand_item.createMany({
        data: items.map((item) => ({
          demand_id: demandId,
          material_id: item.materialId,
          material_name: item.materialName,
          spec: item.spec,
          quantity: item.quantity,
          unit: item.unit,
          est_price: item.estPrice,
        })),
      });

      const totalAmount = await this.sumItems(tx, demandId);
      // 部门是单据归属，来自需求提出人的账号，不允许在修改时变更，
      // 所以不读取 dto.deptName，也不往 dept_name 写值
      const updated = await tx.purchase_demand.update({
        where: { id: demandId },
        data: {
          title: dto.title,
          need_date: this.parseDateOnly(dto.needDate),
          remark: dto.remark ?? null,
          total_amount: totalAmount,
        },
      });

      await tx.audit_log.create({
        data: {
          biz_type: 'demand',
          biz_id: demandId,
          action: 'UPDATE',
          operator_id: operatorId,
          operator_name: operator.name,
          before_data: this.headerSnapshot(current as DemandRow),
          after_data: this.headerSnapshot(updated as DemandRow),
          prev_hash: null,
          hash: null,
        },
      });
    });

    return this.loadDetail(id);
  }

  /** 提交审批：仅 DRAFT → PENDING，仅本人 */
  async submit(
    id: string,
    operator: DemandOperator,
  ): Promise<DemandDetailDto> {
    const detail = await this.changeStatus(id, operator, {
      from: 'DRAFT',
      to: 'PENDING',
      actionName: '提交',
      reason: '提交审批',
    });
    this.notify.demand({
      action: 'SUBMITTED',
      demandNo: detail.demandNo,
      title: detail.title,
      requesterName: detail.requesterName,
      deptName: detail.deptName,
      totalAmount: detail.totalAmount,
      statusText: DEMAND_STATUS_LABELS[detail.status] ?? detail.status,
      operatorName: operator.name,
      occurredAt: new Date(),
    });
    return detail;
  }

  /** 撤回：仅 PENDING → DRAFT，仅本人 */
  async withdraw(
    id: string,
    operator: DemandOperator,
  ): Promise<DemandDetailDto> {
    return this.changeStatus(id, operator, {
      from: 'PENDING',
      to: 'DRAFT',
      actionName: '撤回',
      reason: '撤回',
    });
  }

  /** 审批通过：仅 PENDING → APPROVED，审批人不能是申请人本人 */
  async approve(
    id: string,
    dto: ApproveDemandDto,
    operator: DemandOperator,
  ): Promise<DemandDetailDto> {
    return this.review(id, operator, {
      to: 'APPROVED',
      reason: dto.remark?.trim() || '审批通过',
      actionName: '审批通过',
    });
  }

  /** 审批驳回：仅 PENDING → REJECTED，驳回理由只写入审计日志 */
  async reject(
    id: string,
    dto: RejectDemandDto,
    operator: DemandOperator,
  ): Promise<DemandDetailDto> {
    return this.review(id, operator, {
      to: 'REJECTED',
      reason: dto.reason.trim(),
      actionName: '驳回',
    });
  }

  private async review(
    id: string,
    operator: DemandOperator,
    review: { to: string; reason: string; actionName: string },
  ): Promise<DemandDetailDto> {
    const demandId = this.toId(id, '需求单');
    const operatorId = this.toId(operator.id, '用户');

    // 校验顺序固定：单据存在 → 状态 PENDING → 不能审批自己提交的单据
    const current = await this.prisma.purchase_demand.findFirst({
      where: { id: demandId, deleted_at: null },
      select: { id: true, status: true, requester_id: true },
    });
    if (!current) {
      throw new BusinessException(
        'DATA3001',
        '需求单不存在',
        HttpStatus.NOT_FOUND,
      );
    }
    if (current.status !== 'PENDING') {
      throw this.stateError(current.status, review.actionName);
    }
    if (current.requester_id === operatorId) {
      throw new BusinessException(
        'DATA3004',
        '不能审批自己提交的需求单',
        HttpStatus.FORBIDDEN,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.purchase_demand.update({
        where: { id: demandId },
        data: { status: review.to },
      });
      await tx.audit_log.create({
        data: {
          biz_type: 'demand',
          biz_id: demandId,
          action: 'STATUS_CHANGE',
          operator_id: operatorId,
          operator_name: operator.name,
          before_data: { status: 'PENDING' },
          after_data: { status: review.to, reason: review.reason },
          prev_hash: null,
          hash: null,
        },
      });
    });

    const detail = await this.loadDetail(id);
    this.notify.demand({
      action: review.to === 'APPROVED' ? 'APPROVED' : 'REJECTED',
      demandNo: detail.demandNo,
      title: detail.title,
      requesterName: detail.requesterName,
      deptName: detail.deptName,
      totalAmount: detail.totalAmount,
      statusText: DEMAND_STATUS_LABELS[detail.status] ?? detail.status,
      operatorName: operator.name,
      occurredAt: new Date(),
    });
    return detail;
  }

  private async changeStatus(
    id: string,
    operator: DemandOperator,
    transition: {
      from: string;
      to: string;
      actionName: string;
      reason: string;
    },
  ): Promise<DemandDetailDto> {
    const demandId = this.toId(id, '需求单');
    const operatorId = this.toId(operator.id, '用户');

    const current = await this.prisma.purchase_demand.findFirst({
      where: { id: demandId, deleted_at: null },
    });
    if (!current) {
      throw new BusinessException(
        'DATA3001',
        '需求单不存在',
        HttpStatus.NOT_FOUND,
      );
    }
    if (current.requester_id !== operatorId) {
      throw new BusinessException(
        'DATA3004',
        '无权操作该需求单',
        HttpStatus.FORBIDDEN,
      );
    }
    if (current.status !== transition.from) {
      throw this.stateError(current.status, transition.actionName);
    }

    await this.prisma.$transaction(async (tx) => {
      // 不改 version、不生成审批任务，审批流留给后面的 M9 模块
      await tx.purchase_demand.update({
        where: { id: demandId },
        data: { status: transition.to },
      });
      await tx.audit_log.create({
        data: {
          biz_type: 'demand',
          biz_id: demandId,
          action: 'STATUS_CHANGE',
          operator_id: operatorId,
          operator_name: operator.name,
          before_data: { status: transition.from },
          after_data: { status: transition.to, reason: transition.reason },
          prev_hash: null,
          hash: null,
        },
      });
    });

    return this.loadDetail(id);
  }

  /**
   * 发号：事务内 SELECT ... FOR UPDATE 锁 DEMAND 行，
   * 候选号若已被占用（如种子单 XQ1001 未同步进 doc_sequence）则继续递增跳过。
   */
  private async nextDemandNo(tx: Prisma.TransactionClient): Promise<string> {
    const sequence = await tx.$queryRaw<
      Array<{ prefix: string; current_no: bigint }>
    >`
      select prefix, current_no
        from doc_sequence
       where biz_type = 'DEMAND'
         for update
    `;
    if (sequence.length === 0) {
      throw new Error('doc_sequence 缺少 DEMAND 发号配置');
    }

    const { prefix } = sequence[0];
    let nextNo = sequence[0].current_no + 1n;

    for (;;) {
      const candidate = `${prefix}${String(nextNo).padStart(3, '0')}`;
      const exists = await tx.purchase_demand.findFirst({
        where: { demand_no: candidate },
        select: { id: true },
      });
      if (!exists) {
        await tx.$executeRaw`
          update doc_sequence
             set current_no = ${nextNo},
                 updated_at = now()
           where biz_type = 'DEMAND'
        `;
        return candidate;
      }
      nextNo += 1n;
    }
  }

  /** 校验 materialId 并解析物料快照：传了 materialId 就用库里的名称/规格/单位覆盖 */
  private async resolveItems(
    tx: Prisma.TransactionClient,
    items: DemandItemInputDto[],
  ): Promise<ResolvedItem[]> {
    const materialIds = [
      ...new Set(
        items
          .map((item) => item.materialId)
          .filter((value): value is string => Boolean(value)),
      ),
    ];

    const materialMap = new Map<
      string,
      { id: bigint; name: string; spec: string | null; unit: string }
    >();

    if (materialIds.length > 0) {
      const ids = materialIds.map((value) => this.toId(value, '物料'));
      const rows = await tx.material.findMany({
        where: { id: { in: ids }, deleted_at: null },
        select: { id: true, name: true, spec: true, unit: true },
      });
      for (const row of rows) {
        materialMap.set(row.id.toString(), row);
      }
      if (rows.length !== ids.length) {
        throw new BusinessException(
          'DATA2005',
          '物料不存在',
          HttpStatus.NOT_FOUND,
        );
      }
    }

    return items.map((item) => {
      const materialId = item.materialId
        ? this.toId(item.materialId, '物料')
        : null;
      const material = item.materialId
        ? materialMap.get(item.materialId)
        : undefined;
      if (item.materialId && !material) {
        throw new BusinessException(
          'DATA2005',
          '物料不存在',
          HttpStatus.NOT_FOUND,
        );
      }

      return {
        materialId,
        materialName: material ? material.name : item.materialName,
        spec: material ? material.spec : (item.spec ?? null),
        quantity: item.quantity,
        unit: material ? material.unit : item.unit,
        estPrice: item.estPrice ?? '0',
      };
    });
  }

  /** 汇总明细金额（amount 为数据库生成列，插入后再 SUM） */
  private async sumItems(
    tx: Prisma.TransactionClient,
    demandId: bigint,
  ): Promise<string> {
    const aggregate = await tx.purchase_demand_item.aggregate({
      where: { demand_id: demandId },
      _sum: { amount: true },
    });
    return aggregate._sum.amount
      ? aggregate._sum.amount.toFixed(2)
      : '0.00';
  }

  /** 审计里记录的单据头关键字段快照 */
  private headerSnapshot(row: DemandRow): Prisma.InputJsonValue {
    return {
      demandNo: row.demand_no,
      title: row.title,
      deptName: row.dept_name,
      status: row.status,
      totalAmount: row.total_amount.toFixed(2),
      needDate: row.need_date ? this.formatDate(row.need_date) : null,
      remark: row.remark,
    };
  }

  private stateError(status: string, actionName: string): BusinessException {
    const label = DEMAND_STATUS_LABELS[status] ?? status;
    return new BusinessException(
      'DATA3002',
      `当前状态 ${label} 不允许${actionName}`,
      HttpStatus.CONFLICT,
    );
  }

  /** 路径/参数 ID 转 BigInt，非法格式直接 400 */
  private toId(value: string, label: string): bigint {
    if (!/^\d+$/.test(value)) {
      throw new BusinessException(
        'DATA2004',
        `${label} ID 格式不正确`,
        HttpStatus.BAD_REQUEST,
      );
    }
    const result = BigInt(value);
    if (result > MAX_BIGINT) {
      throw new BusinessException(
        'DATA2004',
        `${label} ID 超出范围`,
        HttpStatus.BAD_REQUEST,
      );
    }
    return result;
  }

  /** 解析 YYYY-MM-DD 为 UTC 零点日期；空值返回 null */
  private parseDateOnly(value: string | null | undefined): Date | null {
    if (value === null || value === undefined) return null;
    const raw = value.trim();
    if (!raw) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (!match) {
      throw new BusinessException(
        'DATA2004',
        'needDate 格式不正确，应为 YYYY-MM-DD',
        HttpStatus.BAD_REQUEST,
      );
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      throw new BusinessException(
        'DATA2004',
        'needDate 格式不正确，应为 YYYY-MM-DD',
        HttpStatus.BAD_REQUEST,
      );
    }
    return date;
  }

  /** Date → 'YYYY-MM-DD'（数据库会话已固定为 UTC） */
  private formatDate(date: Date): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private toListItem(row: DemandListRow): DemandListItemDto {
    return {
      id: row.id.toString(),
      demandNo: row.demand_no,
      title: row.title,
      deptName: row.dept_name,
      status: row.status,
      totalAmount: row.total_amount.toFixed(2),
      needDate: row.need_date ? this.formatDate(row.need_date) : null,
      requesterId: row.requester_id.toString(),
      requesterName: row.sys_user.display_name,
      createdAt: row.created_at.toISOString(),
      itemCount: row._count.purchase_demand_item,
    };
  }

  private toDetail(row: DemandDetailRow): DemandDetailDto {
    const items: DemandItemDto[] = row.purchase_demand_item.map((item) => ({
      id: item.id.toString(),
      materialId: item.material_id === null ? null : item.material_id.toString(),
      materialName: item.material_name,
      spec: item.spec,
      quantity: item.quantity.toFixed(3),
      unit: item.unit,
      estPrice: item.est_price.toFixed(4),
      amount: item.amount === null ? '0.00' : item.amount.toFixed(2),
    }));

    return {
      ...this.toListItem(row),
      remark: row.remark,
      updatedAt: row.updated_at.toISOString(),
      items,
    };
  }
}
