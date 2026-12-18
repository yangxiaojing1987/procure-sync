import { HttpStatus, Injectable } from '@nestjs/common';
import { BusinessException } from '../common/exceptions/business.exception.js';
import {
  buildRfqScopeWhere,
  loadAccessContext,
} from '../common/scope/data-scope.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AwardRfqDto } from './dto/award-rfq.dto.js';
import type {
  QuoteDto,
  QuoteItemDto,
  QuoteListDto,
} from './dto/quote-list.dto.js';
import type {
  CompareLineDto,
  CompareSupplierDto,
  RfqCompareDto,
} from './dto/rfq-compare.dto.js';
import type { SubmitQuoteDto } from './dto/submit-quote.dto.js';
import type { RfqOperator } from './rfq.service.js';

type QuoteItemDetailRow = {
  id: bigint;
  rfq_item_id: bigint;
  unit_price: Prisma.Decimal;
  tax_rate: Prisma.Decimal;
  is_tax_included: boolean;
  unit_price_excl: Prisma.Decimal | null;
  delivery_days: number | null;
  rfq_item: {
    id: bigint;
    quantity: Prisma.Decimal;
    purchase_demand_item: {
      material_name: string;
      spec: string | null;
      unit: string;
    };
  };
};

type QuoteDetailRow = {
  id: bigint;
  rfq_id: bigint;
  supplier_id: bigint;
  status: string;
  submitted_at: Date;
  remark: string | null;
  supplier: { name: string };
  quote_item: QuoteItemDetailRow[];
};

type ComputedQuote = {
  id: bigint;
  supplierId: bigint;
  supplierName: string;
  status: string;
  submittedAt: Date;
  remark: string | null;
  totalIncl: Prisma.Decimal;
  totalExcl: Prisma.Decimal;
  deliveryDays: number | null;
  itemDtos: QuoteItemDto[];
  /** rfqItemId(string) -> 行含税小计（未四舍五入，用于比价取最小值） */
  lineTotals: Map<string, Prisma.Decimal>;
};

type AuditEntry = {
  bizType: 'quote' | 'rfq';
  bizId: bigint;
  action: string;
  operatorId: bigint;
  operatorName: string;
  beforeData?: Prisma.InputJsonValue;
  afterData?: Prisma.InputJsonValue;
};

const MAX_BIGINT = 9223372036854775807n;

const RFQ_STATUS_LABELS: Record<string, string> = {
  DRAFT: '草稿',
  QUOTING: '询价中',
  CLOSED: '已关闭',
  AWARDED: '已中标',
  VOID: '已作废',
};

const QUOTE_INCLUDE = {
  supplier: { select: { name: true } },
  quote_item: {
    include: {
      rfq_item: {
        include: {
          purchase_demand_item: {
            select: { material_name: true, spec: true, unit: true },
          },
        },
      },
    },
    orderBy: { id: 'asc' as const },
  },
};

@Injectable()
export class QuoteService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 录入或覆盖某家供应商的报价。
   * 校验顺序：a 询价单存在 → b 状态 QUOTING（若已锁定则优先 DATA4011）→
   * c 截止时间 → d 供应商在受邀范围 → e 明细属于该询价单 →
   * f 报价未锁定 → g 覆盖全部询价明细。
   */
  async submitQuote(
    id: string,
    dto: SubmitQuoteDto,
    operator: RfqOperator,
  ): Promise<QuoteDto> {
    const access = await loadAccessContext(
      this.prisma,
      operator.id,
      operator.deptName ?? null,
    );
    const rfqId = this.toId(id, '询价单');
    const operatorId = this.toId(operator.id, '用户');
    // 供应商账号自报时忽略 dto.supplierId，一律以账号绑定的供应商为准；
    // 内部员工代录仍沿用 dto.supplierId
    const supplierId =
      access.supplierId != null
        ? access.supplierId
        : this.toId(dto.supplierId, '供应商');

    // a. 询价单不存在
    const rfq = await this.prisma.rfq.findFirst({
      where: { id: rfqId },
      select: { id: true, status: true, deadline: true },
    });
    if (!rfq) {
      throw new BusinessException(
        'DATA4001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    // 供应商账号只能看到自己被邀请的询价单，未被邀请与「不存在」返回同一个 404 DATA4001，避免用单号探测存在性。
    if (access.supplierId != null) {
      const invited = await this.prisma.rfq_supplier.findFirst({
        where: { rfq_id: rfqId, supplier_id: access.supplierId },
        select: { id: true },
      });
      if (!invited) {
        throw new BusinessException(
          'DATA4001',
          '询价单不存在',
          HttpStatus.NOT_FOUND,
        );
      }
    }

    const existing = await this.prisma.quote.findFirst({
      where: { rfq_id: rfqId, supplier_id: supplierId },
    });

    // b/f：询价单非 QUOTING 时默认 DATA4002；
    // 若该供应商已有被锁定的报价（定标/作废后）则返回 DATA4011
    if (rfq.status !== 'QUOTING') {
      if (existing && existing.status !== 'SUBMITTED') {
        throw new BusinessException(
          'DATA4011',
          '该供应商的报价已锁定，不能再改',
          HttpStatus.CONFLICT,
        );
      }
      throw this.stateError(rfq.status, '报价');
    }

    // c. 没有定时任务把过期单置 CLOSED，所以这里必须自己比一次时间；供应商账号和内部员工代录走同一个入口，一视同仁
    if (rfq.deadline.getTime() <= Date.now()) {
      throw new BusinessException(
        'DATA4014',
        '报价已截止',
        HttpStatus.CONFLICT,
      );
    }

    // d. 供应商必须在该询价单受邀范围内
    const invited = await this.prisma.rfq_supplier.findFirst({
      where: { rfq_id: rfqId, supplier_id: supplierId },
      select: { id: true },
    });
    if (!invited) {
      throw new BusinessException(
        'DATA4009',
        '该供应商不在本次询价范围内',
        HttpStatus.BAD_REQUEST,
      );
    }

    // e. 报价明细必须都属于该询价单（且不能重复）
    const rfqItems = await this.prisma.rfq_item.findMany({
      where: { rfq_id: rfqId },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    const rfqItemIdSet = new Set(rfqItems.map((item) => item.id.toString()));
    const normalizedSubmittedIds = dto.items.map((item) =>
      this.toId(item.rfqItemId.trim(), '询价明细').toString(),
    );
    const submittedIdSet = new Set(normalizedSubmittedIds);
    if (submittedIdSet.size !== normalizedSubmittedIds.length) {
      throw new BusinessException(
        'DATA4010',
        '报价明细不属于该询价单',
        HttpStatus.BAD_REQUEST,
      );
    }
    for (const itemId of normalizedSubmittedIds) {
      if (!rfqItemIdSet.has(itemId)) {
        throw new BusinessException(
          'DATA4010',
          '报价明细不属于该询价单',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    // f. 已存在报价且状态不是 SUBMITTED（已定标或已作废）不能再改
    if (existing && existing.status !== 'SUBMITTED') {
      throw new BusinessException(
        'DATA4011',
        '该供应商的报价已锁定，不能再改',
        HttpStatus.CONFLICT,
      );
    }

    // g. 必须覆盖该询价单的全部 rfq_item
    for (const rfqItem of rfqItems) {
      if (!submittedIdSet.has(rfqItem.id.toString())) {
        throw new BusinessException(
          'DATA4012',
          '报价必须覆盖全部询价明细',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    // unitPrice 必须 > 0（DTO 正则已拦截 0/负数，这里再兜一层）
    for (const item of dto.items) {
      const price = new Prisma.Decimal(item.unitPrice.trim());
      if (price.lessThanOrEqualTo(0)) {
        throw new BusinessException(
          'DATA2004',
          'unitPrice 必须大于 0',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    const quoteId = await this.prisma.$transaction(async (tx) => {
      const submittedAt = new Date();
      const quote = existing
        ? await tx.quote.update({
            where: { id: existing.id },
            data: { remark: dto.remark ?? null, submitted_at: submittedAt },
          })
        : await tx.quote.create({
            data: {
              rfq_id: rfqId,
              supplier_id: supplierId,
              status: 'SUBMITTED',
              remark: dto.remark ?? null,
              submitted_at: submittedAt,
            },
          });

      // 该 quote 的明细全删重建；unit_price_excl 是数据库生成列，不写入
      await tx.quote_item.deleteMany({ where: { quote_id: quote.id } });
      await tx.quote_item.createMany({
        data: dto.items.map((item) => ({
          quote_id: quote.id,
          rfq_item_id: this.toId(item.rfqItemId.trim(), '询价明细'),
          unit_price: item.unitPrice.trim(),
          tax_rate: (item.taxRate ?? '13.00').trim(),
          is_tax_included: item.isTaxIncluded ?? true,
          delivery_days: item.deliveryDays ?? null,
        })),
      });

      const afterData: Prisma.InputJsonValue = {
        rfqId: rfqId.toString(),
        supplierId: supplierId.toString(),
        status: 'SUBMITTED',
        remark: dto.remark ?? null,
        submittedAt: submittedAt.toISOString(),
        items: dto.items.map((item) => ({
          rfqItemId: item.rfqItemId.trim(),
          unitPrice: item.unitPrice.trim(),
          taxRate: (item.taxRate ?? '13.00').trim(),
          isTaxIncluded: item.isTaxIncluded ?? true,
          deliveryDays: item.deliveryDays ?? null,
        })),
      };

      await this.writeAudit(tx, {
        bizType: 'quote',
        bizId: quote.id,
        action: existing ? 'UPDATE' : 'CREATE',
        operatorId,
        operatorName: operator.name,
        ...(existing
          ? {
              beforeData: {
                rfqId: rfqId.toString(),
                supplierId: supplierId.toString(),
                status: existing.status,
                remark: existing.remark,
                submittedAt: existing.submitted_at.toISOString(),
              } satisfies Prisma.InputJsonValue,
            }
          : {}),
        afterData,
      });

      return quote.id;
    });

    const row = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: {
        supplier: { select: { name: true } },
        quote_item: {
          include: {
            rfq_item: {
              include: {
                purchase_demand_item: {
                  select: { material_name: true, spec: true, unit: true },
                },
              },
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
    return this.toQuoteDto(this.computeQuote(row as QuoteDetailRow));
  }

  /** 该询价单的全部有效报价（默认仅 SUBMITTED / AWARDED；includeAll=true 时含全部状态） */
  async findQuotes(
    rfqIdParam: string,
    includeAll: boolean,
    operator: RfqOperator,
  ): Promise<QuoteListDto> {
    const rfqId = this.toId(rfqIdParam, '询价单');

    const access = await loadAccessContext(
      this.prisma,
      operator.id,
      operator.deptName ?? null,
    );
    const scopeWhere = buildRfqScopeWhere(access);

    const rfq = await this.prisma.rfq.findFirst({
      where: { id: rfqId, ...(scopeWhere ?? {}) },
      select: { id: true },
    });
    if (!rfq) {
      throw new BusinessException(
        'DATA4001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    const rows = await this.prisma.quote.findMany({
      where: {
        rfq_id: rfqId,
        ...(access.supplierId != null
          ? { supplier_id: access.supplierId }
          : {}),
        ...(includeAll
          ? {}
          : { status: { in: ['SUBMITTED', 'AWARDED'] } }),
      },
      include: QUOTE_INCLUDE,
      orderBy: { id: 'asc' },
    });

    return {
      items: rows.map((row) =>
        this.toQuoteDto(this.computeQuote(row as QuoteDetailRow)),
      ),
    };
  }

  /** 比价矩阵 */
  async compare(
    rfqIdParam: string,
    operator: RfqOperator,
  ): Promise<RfqCompareDto> {
    const rfqId = this.toId(rfqIdParam, '询价单');
    return this.buildCompare(rfqId, operator);
  }

  /** 定标：rfq → AWARDED，中标 quote → AWARDED，其余 → LOST，写审计 */
  async award(
    id: string,
    dto: AwardRfqDto,
    operator: RfqOperator,
  ): Promise<RfqCompareDto> {
    const rfqId = this.toId(id, '询价单');
    const operatorId = this.toId(operator.id, '用户');
    const supplierId = this.toId(dto.supplierId, '供应商');

    // a. 询价单不存在
    const rfq = await this.prisma.rfq.findFirst({
      where: { id: rfqId },
      select: { id: true, status: true },
    });
    if (!rfq) {
      throw new BusinessException(
        'DATA4001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    // b. 只有 QUOTING 状态才能定标
    if (rfq.status !== 'QUOTING') {
      throw this.stateError(rfq.status, '定标');
    }

    // c. 该供应商必须有 SUBMITTED 状态的报价
    const winner = await this.prisma.quote.findFirst({
      where: {
        rfq_id: rfqId,
        supplier_id: supplierId,
        status: 'SUBMITTED',
      },
      include: { supplier: { select: { name: true } } },
    });
    if (!winner) {
      throw new BusinessException(
        'DATA4013',
        '该供应商尚未提交报价',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // 1. rfq 置 AWARDED 并写 awarded_at
      await tx.rfq.update({
        where: { id: rfqId },
        data: { status: 'AWARDED', awarded_at: new Date() },
      });
      // 2. 中标 quote 置 AWARDED
      await tx.quote.update({
        where: { id: winner.id },
        data: { status: 'AWARDED' },
      });
      // 3. 其余 quote 全部置 LOST（需求单保持 IN_RFQ，留给 M5 生成订单时再动）
      await tx.quote.updateMany({
        where: { rfq_id: rfqId, id: { not: winner.id } },
        data: { status: 'LOST' },
      });
      // 4. 写审计（biz_type='rfq'）
      await this.writeAudit(tx, {
        bizType: 'rfq',
        bizId: rfqId,
        action: 'STATUS_CHANGE',
        operatorId,
        operatorName: operator.name,
        beforeData: { status: 'QUOTING' },
        afterData: {
          status: 'AWARDED',
          supplierId: supplierId.toString(),
          supplierName: winner.supplier.name,
          reason: dto.reason ?? null,
        },
      });
    });

    return this.buildCompare(rfqId, operator);
  }

  private async buildCompare(
    rfqId: bigint,
    operator: RfqOperator,
  ): Promise<RfqCompareDto> {
    const access = await loadAccessContext(
      this.prisma,
      operator.id,
      operator.deptName ?? null,
    );
    // 守卫已在入口拦下供应商，此分支保留作防御，正常不可达
    // 比价矩阵是采购内部视图，供应商一律按不存在处理（404，不用 403 暴露存在性）
    if (access.supplierId != null) {
      throw new BusinessException(
        'DATA4001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }
    const scopeWhere = buildRfqScopeWhere(access);

    const rfq = await this.prisma.rfq.findFirst({
      where: { id: rfqId, ...(scopeWhere ?? {}) },
      include: {
        purchase_demand: { select: { demand_no: true, title: true } },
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
    if (!rfq) {
      throw new BusinessException(
        'DATA4001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    // 比价包含 SUBMITTED / AWARDED / LOST，排除 WITHDRAWN，
    // 这样定标后仍能展示全部供应商的排名并标出中标方
    const quotes = await this.prisma.quote.findMany({
      where: {
        rfq_id: rfqId,
        status: { in: ['SUBMITTED', 'AWARDED', 'LOST'] },
      },
      include: QUOTE_INCLUDE,
      orderBy: { id: 'asc' },
    });

    const computed = quotes.map((row) =>
      this.computeQuote(row as QuoteDetailRow),
    );
    computed.sort((a, b) => {
      const diff = a.totalIncl.comparedTo(b.totalIncl);
      if (diff !== 0) return diff;
      if (a.supplierId < b.supplierId) return -1;
      if (a.supplierId > b.supplierId) return 1;
      return 0;
    });

    const suppliers: CompareSupplierDto[] = computed.map((quote, index) => ({
      supplierId: quote.supplierId.toString(),
      supplierName: quote.supplierName,
      totalIncl: quote.totalIncl.toFixed(2),
      totalExcl: quote.totalExcl.toFixed(2),
      deliveryDays: quote.deliveryDays,
      rank: index + 1,
      isBest: index === 0,
      awarded: quote.status === 'AWARDED',
    }));

    const lines: CompareLineDto[] = rfq.rfq_item.map((item) => {
      const key = item.id.toString();
      let bestPrice: Prisma.Decimal | null = null;
      let bestSupplierId: bigint | null = null;
      for (const quote of computed) {
        const lineTotal = quote.lineTotals.get(key);
        if (lineTotal === undefined) continue;
        if (bestPrice === null || lineTotal.lessThan(bestPrice)) {
          bestPrice = lineTotal;
          bestSupplierId = quote.supplierId;
        }
      }
      return {
        rfqItemId: key,
        materialName: item.purchase_demand_item.material_name,
        spec: item.purchase_demand_item.spec,
        quantity: new Prisma.Decimal(item.quantity.toString()).toFixed(3),
        unit: item.purchase_demand_item.unit,
        bestPrice: bestPrice === null ? null : bestPrice.toFixed(2),
        bestSupplierId: bestSupplierId === null ? null : bestSupplierId.toString(),
      };
    });

    return {
      rfq: {
        id: rfq.id.toString(),
        rfqNo: rfq.rfq_no,
        demandNo: rfq.purchase_demand.demand_no,
        demandTitle: rfq.purchase_demand.title,
        deadline: rfq.deadline.toISOString(),
        status: rfq.status,
      },
      lines,
      suppliers,
    };
  }

  /**
   * 计算报价汇总。
   * 口径（写死并保持唯一）：
   *   totalIncl = Σ(含税单价 × 数量)
   *   totalExcl = Σ(不含税单价 × 数量)
   * 含税/不含税只影响单价换算，不能在总价上再乘一次税率：
   *   is_tax_included=true  → 含税单价 = unit_price
   *   is_tax_included=false → 含税单价 = unit_price × (1 + tax_rate / 100)
   * 不含税单价取数据库生成列 unit_price_excl（为 null 时按同样公式兜底计算）。
   */
  private computeQuote(row: QuoteDetailRow): ComputedQuote {
    let totalIncl = new Prisma.Decimal(0);
    let totalExcl = new Prisma.Decimal(0);
    let deliveryDays: number | null = null;
    const lineTotals = new Map<string, Prisma.Decimal>();
    const itemDtos: QuoteItemDto[] = [];

    for (const item of row.quote_item) {
      const unitPrice = new Prisma.Decimal(item.unit_price.toString());
      const taxRate = new Prisma.Decimal(item.tax_rate.toString());
      const quantity = new Prisma.Decimal(item.rfq_item.quantity.toString());
      const taxFactor = new Prisma.Decimal(1).plus(taxRate.div(100));

      const inclUnit = item.is_tax_included
        ? unitPrice
        : unitPrice.mul(taxFactor);
      const exclUnit =
        item.unit_price_excl !== null
          ? new Prisma.Decimal(item.unit_price_excl.toString())
          : item.is_tax_included
            ? unitPrice.div(taxFactor).toDecimalPlaces(4)
            : unitPrice;

      const lineIncl = inclUnit.mul(quantity);
      const lineExcl = exclUnit.mul(quantity);
      totalIncl = totalIncl.plus(lineIncl);
      totalExcl = totalExcl.plus(lineExcl);
      lineTotals.set(item.rfq_item_id.toString(), lineIncl);

      if (item.delivery_days !== null && item.delivery_days !== undefined) {
        deliveryDays =
          deliveryDays === null
            ? item.delivery_days
            : Math.max(deliveryDays, item.delivery_days);
      }

      itemDtos.push({
        rfqItemId: item.rfq_item_id.toString(),
        materialName: item.rfq_item.purchase_demand_item.material_name,
        spec: item.rfq_item.purchase_demand_item.spec,
        quantity: quantity.toFixed(3),
        unitPrice: unitPrice.toFixed(4),
        taxRate: taxRate.toFixed(2),
        isTaxIncluded: item.is_tax_included,
        unitPriceExcl: exclUnit.toFixed(4),
        lineTotalIncl: lineIncl.toFixed(2),
      });
    }

    return {
      id: row.id,
      supplierId: row.supplier_id,
      supplierName: row.supplier.name,
      status: row.status,
      submittedAt: row.submitted_at,
      remark: row.remark,
      totalIncl,
      totalExcl,
      deliveryDays,
      lineTotals,
      itemDtos,
    };
  }

  private toQuoteDto(quote: ComputedQuote): QuoteDto {
    return {
      id: quote.id.toString(),
      supplierId: quote.supplierId.toString(),
      supplierName: quote.supplierName,
      status: quote.status,
      submittedAt: quote.submittedAt.toISOString(),
      remark: quote.remark,
      totalIncl: quote.totalIncl.toFixed(2),
      totalExcl: quote.totalExcl.toFixed(2),
      deliveryDays: quote.deliveryDays,
      items: quote.itemDtos,
    };
  }

  private stateError(status: string, actionName: string): BusinessException {
    return new BusinessException(
      'DATA4002',
      `当前状态 ${RFQ_STATUS_LABELS[status] ?? status} 不允许${actionName}`,
      HttpStatus.CONFLICT,
    );
  }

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

  private async writeAudit(
    tx: Prisma.TransactionClient,
    entry: AuditEntry,
  ): Promise<void> {
    await tx.audit_log.create({
      data: {
        biz_type: entry.bizType,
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
}
