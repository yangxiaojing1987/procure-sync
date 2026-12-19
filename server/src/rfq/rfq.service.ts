import { HttpStatus, Injectable } from '@nestjs/common';
import { BusinessException } from '../common/exceptions/business.exception.js';
import {
  buildRfqScopeWhere,
  loadAccessContext,
} from '../common/scope/data-scope.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateRfqDto } from './dto/create-rfq.dto.js';
import type { QueryRfqDto } from './dto/query-rfq.dto.js';
import type {
  RfqDetailDto,
  RfqItemDto,
  RfqSupplierDto,
} from './dto/rfq-detail.dto.js';
import type {
  PaginatedRfqDto,
  RfqListItemDto,
} from './dto/rfq-list.dto.js';
import type { UpdateRfqDto } from './dto/update-rfq.dto.js';

export interface RfqOperator {
  id: string;
  name: string;
  deptName?: string | null;
}

type RfqRow = {
  id: bigint;
  rfq_no: string;
  demand_id: bigint;
  status: string;
  deadline: Date;
  created_by: bigint;
  awarded_at: Date | null;
  version: number;
  created_at: Date;
  updated_at: Date;
};

type RfqListRow = RfqRow & {
  purchase_demand: { demand_no: string; title: string };
  _count: { rfq_supplier: number };
};

type RfqSupplierRow = {
  id: bigint;
  supplier_id: bigint;
  supplier: { code: string; name: string };
};

type RfqItemRow = {
  id: bigint;
  demand_item_id: bigint;
  material_id: bigint | null;
  quantity: { toFixed(digits: number): string };
  purchase_demand_item: {
    material_name: string;
    spec: string | null;
    unit: string;
  };
};

type RfqDetailRow = RfqRow & {
  purchase_demand: { demand_no: string; title: string };
  rfq_supplier: RfqSupplierRow[];
  rfq_item: RfqItemRow[];
};

type AuditEntry = {
  bizId: bigint;
  action: string;
  operatorId: bigint;
  operatorName: string;
  beforeData?: Prisma.InputJsonValue;
  afterData?: Prisma.InputJsonValue;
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

const RFQ_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  QUOTING: '询价中',
  CLOSED: '已关闭',
  AWARDED: '已中标',
  VOID: '已作废',
};

@Injectable()
export class RfqService {
  constructor(private readonly prisma: PrismaService) {}

  /** 询价单列表：分页 + 单号关键字 + 状态 + 需求单筛选 */
  async findAll(
    query: QueryRfqDto,
    operator: RfqOperator,
  ): Promise<PaginatedRfqDto> {
    const { page, pageSize } = query;

    const access = await loadAccessContext(
      this.prisma,
      operator.id,
      operator.deptName ?? null,
    );
    const scopeWhere = buildRfqScopeWhere(access);

    const where: Prisma.rfqWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    const kw = query.keyword?.trim();
    if (kw) {
      where.rfq_no = { contains: kw, mode: 'insensitive' };
    }

    if (query.demandId) {
      where.demand_id = this.toId(query.demandId, '需求单');
    }

    if (scopeWhere) {
      where.AND = [scopeWhere];
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.rfq.findMany({
        where,
        include: {
          purchase_demand: { select: { demand_no: true, title: true } },
          _count: { select: { rfq_supplier: true } },
        },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.rfq.count({ where }),
    ]);

    const items = rows.map((row) => this.toListItem(row as RfqListRow));
    if (access.supplierId != null) {
      for (const item of items) {
        item.supplierCount = 1;
      }
    }

    return {
      items,
      total,
      page,
      pageSize,
    };
  }

  /** 询价单详情（GET :id）：带数据范围过滤，不可见按不存在返回 404 */
  async findOne(
    id: string,
    operator: RfqOperator,
  ): Promise<RfqDetailDto> {
    const access = await loadAccessContext(
      this.prisma,
      operator.id,
      operator.deptName ?? null,
    );
    const scopeWhere = buildRfqScopeWhere(access);
    const detail = await this.loadDetail(id, scopeWhere);
    if (access.supplierId != null) {
      const supplierId = access.supplierId.toString();
      detail.suppliers = detail.suppliers.filter(
        (supplier) => supplier.supplierId === supplierId,
      );
      detail.supplierCount = detail.suppliers.length;
    }
    return detail;
  }

  /** 写接口落库后返回详情：不带范围过滤，避免已写入却返回 404 */
  private async loadDetail(
    id: string,
    scopeWhere: Prisma.rfqWhereInput | null = null,
  ): Promise<RfqDetailDto> {
    const rfqId = this.toId(id, '询价单');

    const row = await this.prisma.rfq.findFirst({
      where: { id: rfqId, ...(scopeWhere ?? {}) },
      include: {
        purchase_demand: { select: { demand_no: true, title: true } },
        rfq_supplier: {
          include: { supplier: { select: { code: true, name: true } } },
          orderBy: { id: 'asc' },
        },
        rfq_item: {
          include: {
            purchase_demand_item: {
              select: { material_name: true, spec: true, unit: true },
            },
          },
          orderBy: { id: 'asc' },
        },
      },
    });

    if (!row) {
      throw new BusinessException(
        'DATA4001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.toDetail(row as RfqDetailRow);
  }

  /**
   * 新建询价单（草稿）。
   * 校验顺序固定：需求单存在 → 需求单 APPROVED → 无进行中询价 →
   * 供应商非空 → 供应商有效 → 截止时间未过期。
   */
  async create(
    dto: CreateRfqDto,
    operator: RfqOperator,
  ): Promise<RfqDetailDto> {
    const demandId = this.toId(dto.demandId, '需求单');
    const operatorId = this.toId(operator.id, '用户');

    // a. 需求单不存在
    const demand = await this.prisma.purchase_demand.findFirst({
      where: { id: demandId, deleted_at: null },
      select: { id: true, demand_no: true, status: true },
    });
    if (!demand) {
      throw new BusinessException(
        'DATA4001',
        '需求单不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    // b/c. 先判是否有进行中的询价（重复发起返回 DATA4004），
    // 再校验需求单状态必须为 APPROVED（否则 DATA4003 并带中文状态）
    const activeRfq = await this.prisma.rfq.findFirst({
      where: {
        demand_id: demandId,
        status: { in: ['DRAFT', 'QUOTING'] },
      },
      select: { id: true },
    });
    if (activeRfq) {
      throw new BusinessException(
        'DATA4004',
        '该需求单已有进行中的询价',
        HttpStatus.CONFLICT,
      );
    }
    if (demand.status !== 'APPROVED') {
      throw new BusinessException(
        'DATA4003',
        `需求单当前状态为「${this.demandStatusLabel(demand.status)}」，不允许发起询价`,
        HttpStatus.CONFLICT,
      );
    }

    // d. 供应商非空且去重后至少 1 个
    const supplierIds = this.normalizeSupplierIds(dto.supplierIds);

    // e. 供应商必须存在且为启用（status=1）
    await this.validateSuppliers(supplierIds);

    // f. 截止时间不能早于当前时间
    const deadline = this.parseDeadline(dto.deadline);

    const rfqId = await this.prisma.$transaction(async (tx) => {
      const rfqNo = await this.nextRfqNo(tx);

      const rfq = await tx.rfq.create({
        data: {
          rfq_no: rfqNo,
          demand_id: demandId,
          status: 'DRAFT',
          deadline,
          created_by: operatorId,
        },
      });

      const demandItems = await tx.purchase_demand_item.findMany({
        where: { demand_id: demandId },
        select: { id: true, material_id: true, quantity: true },
        orderBy: { id: 'asc' },
      });
      const missingMaterialCount = demandItems.filter(
        (item) => item.material_id === null,
      ).length;
      if (missingMaterialCount > 0) {
        throw new BusinessException(
          'DATA4015',
          `有 ${missingMaterialCount} 行明细未挂物料，请先在需求单里补齐物料再发起询价`,
          HttpStatus.BAD_REQUEST,
        );
      }
      if (demandItems.length > 0) {
        await tx.rfq_item.createMany({
          data: demandItems.map((item) => ({
            rfq_id: rfq.id,
            demand_item_id: item.id,
            material_id: item.material_id,
            quantity: item.quantity,
          })),
        });
      }

      await tx.rfq_supplier.createMany({
        data: supplierIds.map((supplierId) => ({
          rfq_id: rfq.id,
          supplier_id: supplierId,
        })),
      });

      await tx.purchase_demand.update({
        where: { id: demandId },
        data: { status: 'IN_RFQ' },
      });

      await this.writeAudit(tx, {
        bizId: rfq.id,
        action: 'CREATE',
        operatorId,
        operatorName: operator.name,
        afterData: {
          rfqNo,
          demandId: demandId.toString(),
          demandNo: demand.demand_no,
          status: 'DRAFT',
          deadline: deadline.toISOString(),
          supplierIds: supplierIds.map((id) => id.toString()),
        },
      });

      return rfq.id;
    });

    return this.loadDetail(rfqId.toString());
  }

  /**
   * 修改询价单（仅草稿、仅创建人）。
   * 校验顺序：存在 → 状态 DRAFT → 创建人本人 → supplierIds → deadline。
   */
  async update(
    id: string,
    dto: UpdateRfqDto,
    operator: RfqOperator,
  ): Promise<RfqDetailDto> {
    const rfqId = this.toId(id, '询价单');
    const operatorId = this.toId(operator.id, '用户');

    const current = await this.prisma.rfq.findFirst({
      where: { id: rfqId },
    });
    if (!current) {
      throw new BusinessException(
        'DATA4001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }
    if (current.status !== 'DRAFT') {
      throw this.stateError(current.status, '修改');
    }
    if (current.created_by !== operatorId) {
      throw new BusinessException(
        'DATA4008',
        '无权操作该询价单',
        HttpStatus.FORBIDDEN,
      );
    }

    let nextDeadline: Date | undefined;
    if (dto.deadline !== undefined) {
      nextDeadline = this.parseDeadline(dto.deadline);
    }

    let nextSupplierIds: bigint[] | undefined;
    if (dto.supplierIds !== undefined) {
      nextSupplierIds = this.normalizeSupplierIds(dto.supplierIds);
      await this.validateSuppliers(nextSupplierIds);
    }

    await this.prisma.$transaction(async (tx) => {
      const beforeSuppliers = await tx.rfq_supplier.findMany({
        where: { rfq_id: rfqId },
        select: { supplier_id: true },
        orderBy: { supplier_id: 'asc' },
      });

      if (nextDeadline !== undefined) {
        await tx.rfq.update({
          where: { id: rfqId },
          data: { deadline: nextDeadline },
        });
      }

      if (nextSupplierIds !== undefined) {
        // 传来 supplierIds 时整体替换：先删后建
        await tx.rfq_supplier.deleteMany({ where: { rfq_id: rfqId } });
        await tx.rfq_supplier.createMany({
          data: nextSupplierIds.map((supplierId) => ({
            rfq_id: rfqId,
            supplier_id: supplierId,
          })),
        });
      }

      const afterDeadline =
        nextDeadline !== undefined ? nextDeadline : current.deadline;
      const afterSupplierIds =
        nextSupplierIds !== undefined
          ? nextSupplierIds
          : beforeSuppliers.map((row) => row.supplier_id);

      await this.writeAudit(tx, {
        bizId: rfqId,
        action: 'UPDATE',
        operatorId,
        operatorName: operator.name,
        beforeData: {
          deadline: current.deadline.toISOString(),
          supplierIds: beforeSuppliers.map((row) =>
            row.supplier_id.toString(),
          ),
        },
        afterData: {
          deadline: afterDeadline.toISOString(),
          supplierIds: afterSupplierIds.map((value) => value.toString()),
        },
      });
    });

    return this.loadDetail(id);
  }

  /** 发布询价：仅 DRAFT → QUOTING */
  async publish(id: string, operator: RfqOperator): Promise<RfqDetailDto> {
    const rfqId = this.toId(id, '询价单');
    const operatorId = this.toId(operator.id, '用户');

    const current = await this.prisma.rfq.findFirst({
      where: { id: rfqId },
      select: { id: true, status: true, created_by: true, deadline: true },
    });
    if (!current) {
      throw new BusinessException(
        'DATA4001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }
    if (current.status !== 'DRAFT') {
      throw this.stateError(current.status, '发布');
    }
    if (current.created_by !== operatorId) {
      throw new BusinessException(
        'DATA4008',
        '无权操作该询价单',
        HttpStatus.FORBIDDEN,
      );
    }
    if (current.deadline.getTime() <= Date.now()) {
      throw new BusinessException(
        'DATA4007',
        '截止时间已过，请先修改截止时间',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.rfq.update({
        where: { id: rfqId },
        data: { status: 'QUOTING' },
      });
      await this.writeAudit(tx, {
        bizId: rfqId,
        action: 'STATUS_CHANGE',
        operatorId,
        operatorName: operator.name,
        beforeData: { status: 'DRAFT' },
        afterData: { status: 'QUOTING', reason: '发布询价' },
      });
    });

    return this.loadDetail(id);
  }

  /** 作废询价：DRAFT 或 QUOTING → VOID，并把需求单从 IN_RFQ 改回 APPROVED */
  async void(id: string, operator: RfqOperator): Promise<RfqDetailDto> {
    const rfqId = this.toId(id, '询价单');
    const operatorId = this.toId(operator.id, '用户');

    const current = await this.prisma.rfq.findFirst({
      where: { id: rfqId },
      select: { id: true, status: true, demand_id: true, created_by: true },
    });
    if (!current) {
      throw new BusinessException(
        'DATA4001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }
    if (current.status !== 'DRAFT' && current.status !== 'QUOTING') {
      throw this.stateError(current.status, '作废');
    }
    if (current.created_by !== operatorId) {
      throw new BusinessException(
        'DATA4008',
        '无权操作该询价单',
        HttpStatus.FORBIDDEN,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.rfq.update({
        where: { id: rfqId },
        data: { status: 'VOID' },
      });
      await tx.purchase_demand.update({
        where: { id: current.demand_id },
        data: { status: 'APPROVED' },
      });
      await this.writeAudit(tx, {
        bizId: rfqId,
        action: 'STATUS_CHANGE',
        operatorId,
        operatorName: operator.name,
        beforeData: { status: current.status },
        afterData: { status: 'VOID', reason: '作废询价' },
      });
    });

    return this.loadDetail(id);
  }

  /**
   * 发号：事务内 SELECT ... FOR UPDATE 锁 RFQ 行，
   * 候选号若已被占用（如种子 XJ2001 未同步进 doc_sequence）则继续递增跳过。
   */
  private async nextRfqNo(tx: Prisma.TransactionClient): Promise<string> {
    const sequence = await tx.$queryRaw<
      Array<{ prefix: string; current_no: bigint }>
    >`
      select prefix, current_no
        from doc_sequence
       where biz_type = 'RFQ'
         for update
    `;
    if (sequence.length === 0) {
      throw new Error('doc_sequence 缺少 RFQ 发号配置');
    }

    const { prefix } = sequence[0];
    let nextNo = sequence[0].current_no + 1n;

    for (;;) {
      const candidate = `${prefix}${String(nextNo).padStart(3, '0')}`;
      const exists = await tx.rfq.findFirst({
        where: { rfq_no: candidate },
        select: { id: true },
      });
      if (!exists) {
        await tx.$executeRaw`
          update doc_sequence
             set current_no = ${nextNo},
                 updated_at = now()
           where biz_type = 'RFQ'
        `;
        return candidate;
      }
      nextNo += 1n;
    }
  }

  /** 供应商 ID 列表清洗：trim、去空、去重；少于 1 个抛 DATA4005 */
  private normalizeSupplierIds(input: string[] | undefined): bigint[] {
    const rawIds = [
      ...new Set(
        (input ?? [])
          .map((value) => value.trim())
          .filter((value) => value.length > 0),
      ),
    ];
    if (rawIds.length === 0) {
      throw new BusinessException(
        'DATA4005',
        '至少选择一家供应商',
        HttpStatus.BAD_REQUEST,
      );
    }
    const unique = new Set<string>();
    for (const raw of rawIds) {
      unique.add(this.toId(raw, '供应商').toString());
    }
    return [...unique].map((value) => BigInt(value));
  }

  /** 供应商必须存在（未软删）且 status === 1 */
  private async validateSuppliers(supplierIds: bigint[]): Promise<void> {
    const rows = await this.prisma.supplier.findMany({
      where: { id: { in: supplierIds }, deleted_at: null },
      select: { id: true, status: true },
    });
    if (
      rows.length !== supplierIds.length ||
      rows.some((row) => row.status !== 1)
    ) {
      throw new BusinessException(
        'DATA4006',
        '供应商不存在或已停用',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  /** 解析 ISO 时间并校验不能早于当前时间 */
  private parseDeadline(value: string): Date {
    const deadline = new Date(value);
    if (Number.isNaN(deadline.getTime())) {
      throw new BusinessException(
        'DATA2004',
        'deadline 格式不正确',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (deadline.getTime() < Date.now()) {
      throw new BusinessException(
        'DATA4007',
        '截止时间不能早于当前时间',
        HttpStatus.BAD_REQUEST,
      );
    }
    return deadline;
  }

  private stateError(status: string, actionName: string): BusinessException {
    return new BusinessException(
      'DATA4002',
      `当前状态 ${this.rfqStatusLabel(status)} 不允许${actionName}`,
      HttpStatus.CONFLICT,
    );
  }

  private demandStatusLabel(status: string): string {
    return DEMAND_STATUS_LABELS[status] ?? status;
  }

  private rfqStatusLabel(status: string): string {
    return RFQ_STATUS_LABELS[status] ?? status;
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

  /** 在业务事务内写审计日志（prev_hash / hash 暂为 null） */
  private async writeAudit(
    tx: Prisma.TransactionClient,
    entry: AuditEntry,
  ): Promise<void> {
    await tx.audit_log.create({
      data: {
        biz_type: 'rfq',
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

  private toListItem(row: RfqListRow): RfqListItemDto {
    return {
      id: row.id.toString(),
      rfqNo: row.rfq_no,
      demandId: row.demand_id.toString(),
      demandNo: row.purchase_demand.demand_no,
      demandTitle: row.purchase_demand.title,
      status: row.status,
      deadline: row.deadline.toISOString(),
      supplierCount: row._count.rfq_supplier,
      createdAt: row.created_at.toISOString(),
    };
  }

  private toDetail(row: RfqDetailRow): RfqDetailDto {
    const suppliers: RfqSupplierDto[] = row.rfq_supplier.map((item) => ({
      id: item.id.toString(),
      supplierId: item.supplier_id.toString(),
      supplierName: item.supplier.name,
      supplierCode: item.supplier.code,
    }));

    const items: RfqItemDto[] = row.rfq_item.map((item) => ({
      id: item.id.toString(),
      demandItemId: item.demand_item_id.toString(),
      materialId: item.material_id === null ? null : item.material_id.toString(),
      materialName: item.purchase_demand_item.material_name,
      spec: item.purchase_demand_item.spec,
      quantity: item.quantity.toFixed(3),
      unit: item.purchase_demand_item.unit,
    }));

    return {
      id: row.id.toString(),
      rfqNo: row.rfq_no,
      demandId: row.demand_id.toString(),
      demandNo: row.purchase_demand.demand_no,
      demandTitle: row.purchase_demand.title,
      status: row.status,
      deadline: row.deadline.toISOString(),
      supplierCount: suppliers.length,
      createdAt: row.created_at.toISOString(),
      createdBy: row.created_by.toString(),
      updatedAt: row.updated_at.toISOString(),
      suppliers,
      items,
    };
  }
}
