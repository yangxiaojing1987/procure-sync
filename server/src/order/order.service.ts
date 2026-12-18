import { HttpStatus, Injectable } from '@nestjs/common';
import { BusinessException } from '../common/exceptions/business.exception.js';
import {
  buildOrderScopeWhere,
  loadAccessContext,
} from '../common/scope/data-scope.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateOrderDto } from './dto/create-order.dto.js';
import type {
  OrderDetailDto,
  OrderItemDto,
} from './dto/order-detail.dto.js';
import type {
  OrderListItemDto,
  PaginatedOrderDto,
} from './dto/order-list.dto.js';
import type { QueryOrderDto } from './dto/query-order.dto.js';

export interface OrderOperator {
  id: string;
  name: string;
  deptName?: string | null;
}

type OrderRow = {
  id: bigint;
  order_no: string;
  rfq_id: bigint | null;
  supplier_id: bigint;
  supplier_name: string;
  status: string;
  total_amount: Prisma.Decimal;
  tax_amount: Prisma.Decimal;
  version: number;
  created_at: Date;
  updated_at: Date;
  created_by: bigint | null;
  expected_date: Date | null;
};

type OrderListRow = OrderRow & {
  rfq: {
    rfq_no: string;
    purchase_demand: { demand_no: string };
  } | null;
  sys_user: { display_name: string } | null;
  _count: { purchase_order_item: number };
};

type OrderItemRow = {
  id: bigint;
  material_id: bigint | null;
  material_name: string;
  spec: string | null;
  unit: string;
  quantity: Prisma.Decimal;
  received_qty: Prisma.Decimal;
  unit_price: Prisma.Decimal;
  tax_rate: Prisma.Decimal;
  amount: Prisma.Decimal | null;
};

type OrderDetailRow = OrderListRow & {
  purchase_order_item: OrderItemRow[];
};

type AuditEntry = {
  bizType: 'purchase_order' | 'demand';
  bizId: bigint;
  action: string;
  operatorId: bigint;
  operatorName: string;
  beforeData?: Prisma.InputJsonValue;
  afterData?: Prisma.InputJsonValue;
};

const MAX_BIGINT = 9223372036854775807n;

@Injectable()
export class OrderService {
  constructor(private readonly prisma: PrismaService) {}

  /** 采购订单列表：分页 + 订单号关键字 + 状态 + 供应商 + 创建日期范围 */
  async findAll(
    query: QueryOrderDto,
    operator: OrderOperator,
  ): Promise<PaginatedOrderDto> {
    const { page, pageSize } = query;

    const access = await loadAccessContext(
      this.prisma,
      operator.id,
      operator.deptName ?? null,
    );
    const scopeWhere = buildOrderScopeWhere(access);

    const where: Prisma.purchase_orderWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    const kw = query.keyword?.trim();
    if (kw) {
      where.order_no = { contains: kw, mode: 'insensitive' };
    }

    if (query.supplierId) {
      where.supplier_id = this.toId(query.supplierId, '供应商');
    }

    if (query.rfqId) {
      where.rfq_id = this.toId(query.rfqId, '询价单');
    }

    if (query.dateFrom || query.dateTo) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (query.dateFrom) {
        createdAt.gte = this.parseDateBoundary(
          query.dateFrom,
          'dateFrom',
          false,
        );
      }
      if (query.dateTo) {
        createdAt.lte = this.parseDateBoundary(query.dateTo, 'dateTo', true);
      }
      where.created_at = createdAt;
    }

    if (scopeWhere) {
      where.AND = [scopeWhere];
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.purchase_order.findMany({
        where,
        include: {
          rfq: {
            select: {
              rfq_no: true,
              purchase_demand: { select: { demand_no: true } },
            },
          },
          sys_user: { select: { display_name: true } },
          _count: { select: { purchase_order_item: true } },
        },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.purchase_order.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toListItem(row as OrderListRow)),
      total,
      page,
      pageSize,
    };
  }

  /** 采购订单详情（GET :id）：带数据范围过滤，不可见按不存在返回 404 */
  async findOne(id: string, operator: OrderOperator): Promise<OrderDetailDto> {
    const access = await loadAccessContext(
      this.prisma,
      operator.id,
      operator.deptName ?? null,
    );
    const scopeWhere = buildOrderScopeWhere(access);
    return this.loadDetail(id, scopeWhere);
  }

  /** 写接口落库后返回详情：不带范围过滤，避免已写入却返回 404 */
  private async loadDetail(
    id: string,
    scopeWhere: Prisma.purchase_orderWhereInput | null = null,
  ): Promise<OrderDetailDto> {
    const orderId = this.toId(id, '订单');

    const row = await this.prisma.purchase_order.findFirst({
      where: { id: orderId, ...(scopeWhere ?? {}) },
      include: {
        rfq: {
          select: {
            rfq_no: true,
            purchase_demand: { select: { demand_no: true } },
          },
        },
        sys_user: { select: { display_name: true } },
        _count: { select: { purchase_order_item: true } },
        purchase_order_item: { orderBy: { id: 'asc' } },
      },
    });

    if (!row) {
      throw new BusinessException(
        'DATA5001',
        '订单不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    return this.toDetail(row as OrderDetailRow);
  }

  /**
   * 从已定标询价单生成采购订单。
   * 校验顺序：询价单存在 → 已定标 AWARDED → 未生成过订单 → 存在中标报价。
   */
  async create(
    dto: CreateOrderDto,
    operator: OrderOperator,
  ): Promise<OrderDetailDto> {
    const operatorId = this.toId(operator.id, '用户');
    const rfqId = this.toId(dto.rfqId, '询价单');

    // a. 询价单不存在
    const rfq = await this.prisma.rfq.findFirst({
      where: { id: rfqId },
      include: {
        purchase_demand: {
          select: { id: true, need_date: true, status: true },
        },
      },
    });
    if (!rfq) {
      throw new BusinessException(
        'DATA5001',
        '询价单不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    // b. 必须是已定标状态
    if (rfq.status !== 'AWARDED') {
      throw new BusinessException(
        'DATA5002',
        '询价单尚未定标，不能生成订单',
        HttpStatus.CONFLICT,
      );
    }

    // c. 该询价单已有订单
    const existingOrder = await this.prisma.purchase_order.findFirst({
      where: { rfq_id: rfqId },
      select: { id: true },
    });
    if (existingOrder) {
      throw new BusinessException(
        'DATA5004',
        '该询价单已生成过订单',
        HttpStatus.CONFLICT,
      );
    }

    // d. 找不到中标报价
    const winner = await this.prisma.quote.findFirst({
      where: { rfq_id: rfqId, status: 'AWARDED' },
      include: { supplier: { select: { name: true } } },
    });
    if (!winner) {
      throw new BusinessException(
        'DATA5003',
        '询价单缺少中标报价',
        HttpStatus.CONFLICT,
      );
    }

    // expectedDate 优先取入参，否则取需求单的 need_date
    const expectedDate = dto.expectedDate
      ? this.parseDateOnly(dto.expectedDate)
      : rfq.purchase_demand.need_date;

    let orderId: bigint;
    try {
      orderId = await this.prisma.$transaction(async (tx) => {
        // 1. 发号
        const orderNo = await this.nextOrderNo(tx);

        // 2. 建订单头（total_amount / tax_amount 待明细插入后回写）
        const order = await tx.purchase_order.create({
          data: {
            order_no: orderNo,
            rfq_id: rfqId,
            supplier_id: winner.supplier_id,
            supplier_name: winner.supplier.name,
            status: 'DRAFT',
            created_by: operatorId,
            expected_date: expectedDate,
          },
        });

        // 3. 建订单明细：物料快照来自需求明细，价格来自中标报价
        const rfqItems = await tx.rfq_item.findMany({
          where: { rfq_id: rfqId },
          include: {
            purchase_demand_item: {
              select: {
                material_id: true,
                material_name: true,
                spec: true,
                unit: true,
              },
            },
          },
          orderBy: { id: 'asc' },
        });
        const quoteItems = await tx.quote_item.findMany({
          where: { quote_id: winner.id },
          select: {
            rfq_item_id: true,
            unit_price: true,
            tax_rate: true,
            is_tax_included: true,
          },
        });
        const quoteItemMap = new Map(
          quoteItems.map((item) => [item.rfq_item_id.toString(), item]),
        );

        const orderItemsData = rfqItems.map((rfqItem) => {
          const quoteItem = quoteItemMap.get(rfqItem.id.toString());
          if (!quoteItem) {
            throw new BusinessException(
              'DATA5003',
              '询价单缺少中标报价',
              HttpStatus.CONFLICT,
            );
          }
          const demandItem = rfqItem.purchase_demand_item;
          // 订单单价只表达含税单价：若中标报价按不含税录入（is_tax_included=false），
          // 需用 unit_price × (1 + tax_rate / 100) 换算成含税单价，四舍五入到 4 位小数
          const unitPrice = quoteItem.is_tax_included
            ? new Prisma.Decimal(quoteItem.unit_price.toString())
            : new Prisma.Decimal(quoteItem.unit_price.toString())
                .mul(
                  new Prisma.Decimal(1).plus(
                    new Prisma.Decimal(quoteItem.tax_rate.toString()).div(100),
                  ),
                )
                .toDecimalPlaces(4);
          return {
            order_id: order.id,
            material_id: demandItem.material_id,
            material_name: demandItem.material_name,
            spec: demandItem.spec,
            unit: demandItem.unit,
            quantity: rfqItem.quantity,
            unit_price: unitPrice,
            tax_rate: quoteItem.tax_rate,
            // amount 是数据库生成列，绝对不能在这里赋值
          };
        });
        if (orderItemsData.length > 0) {
          await tx.purchase_order_item.createMany({ data: orderItemsData });
        }

        // 4. 重新查询明细（拿到生成列 amount）汇总金额并回写订单头
        const insertedItems = await tx.purchase_order_item.findMany({
          where: { order_id: order.id },
          select: {
            quantity: true,
            unit_price: true,
            tax_rate: true,
            amount: true,
          },
        });

        let totalAmount = new Prisma.Decimal(0);
        let taxAmount = new Prisma.Decimal(0);
        for (const item of insertedItems) {
          const quantity = new Prisma.Decimal(item.quantity.toString());
          const unitPrice = new Prisma.Decimal(item.unit_price.toString());
          const taxRate = new Prisma.Decimal(item.tax_rate.toString());
          const lineTotal = quantity.mul(unitPrice);
          totalAmount = totalAmount.plus(lineTotal);

          const amount =
            item.amount === null
              ? lineTotal.toDecimalPlaces(2)
              : new Prisma.Decimal(item.amount.toString());
          const taxFactor = new Prisma.Decimal(1).plus(taxRate.div(100));
          const exclTax = amount.div(taxFactor).toDecimalPlaces(2);
          taxAmount = taxAmount.plus(amount.minus(exclTax));
        }
        const totalAmountText = totalAmount.toFixed(2);
        const taxAmountText = taxAmount.toFixed(2);

        const updatedOrder = await tx.purchase_order.update({
          where: { id: order.id },
          data: {
            total_amount: totalAmountText,
            tax_amount: taxAmountText,
          },
        });

        // 5. 审计：采购订单 CREATE
        await this.writeAudit(tx, {
          bizType: 'purchase_order',
          bizId: order.id,
          action: 'CREATE',
          operatorId,
          operatorName: operator.name,
          afterData: {
            orderNo: updatedOrder.order_no,
            supplierName: updatedOrder.supplier_name,
            totalAmount: totalAmountText,
            taxAmount: taxAmountText,
            expectedDate: updatedOrder.expected_date
              ? this.formatDate(updatedOrder.expected_date)
              : null,
          },
        });

        // 6. 需求单：仅当当前状态是 IN_RFQ 时置为 CLOSED
        const demand = await tx.purchase_demand.findFirst({
          where: { id: rfq.demand_id },
          select: { id: true, status: true },
        });
        if (demand && demand.status === 'IN_RFQ') {
          await tx.purchase_demand.update({
            where: { id: demand.id },
            data: { status: 'CLOSED' },
          });
          await this.writeAudit(tx, {
            bizType: 'demand',
            bizId: demand.id,
            action: 'STATUS_CHANGE',
            operatorId,
            operatorName: operator.name,
            beforeData: { status: 'IN_RFQ' },
            afterData: { status: 'CLOSED', reason: '已生成采购订单' },
          });
        }

        return order.id;
      });
    } catch (error) {
      if (this.isRfqOrderUniqueViolation(error)) {
        throw new BusinessException(
          'DATA5004',
          '该询价单已生成过订单',
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }

    return this.loadDetail(orderId.toString());
  }

  /**
   * 发号：事务内 SELECT ... FOR UPDATE 锁 PO 行，
   * 候选号若已被占用（如种子单 DD3001）继续递增跳过。
   */
  private async nextOrderNo(tx: Prisma.TransactionClient): Promise<string> {
    const sequence = await tx.$queryRaw<
      Array<{ prefix: string; current_no: bigint }>
    >`
      select prefix, current_no
        from doc_sequence
       where biz_type = 'PO'
         for update
    `;
    if (sequence.length === 0) {
      throw new Error('doc_sequence 缺少 PO 发号配置');
    }

    const { prefix } = sequence[0];
    let nextNo = sequence[0].current_no + 1n;

    for (;;) {
      const candidate = `${prefix}${String(nextNo).padStart(3, '0')}`;
      const exists = await tx.purchase_order.findFirst({
        where: { order_no: candidate },
        select: { id: true },
      });
      if (!exists) {
        await tx.$executeRaw`
          update doc_sequence
             set current_no = ${nextNo},
                 updated_at = now()
           where biz_type = 'PO'
        `;
        return candidate;
      }
      nextNo += 1n;
    }
  }

  /** 并发撞上 uq_order_rfq 部分唯一索引（P2002 / 23505）统一映射 DATA5004 */
  private isRfqOrderUniqueViolation(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) return false;
    const err = error as {
      code?: unknown;
      meta?: { target?: unknown; constraint?: unknown };
      message?: unknown;
    };
    const code = typeof err.code === 'string' ? err.code : '';
    if (code !== 'P2002' && code !== '23505') return false;
    const rawTarget =
      err.meta?.target ?? err.meta?.constraint ?? err.message ?? '';
    const target = Array.isArray(rawTarget)
      ? rawTarget.join(',')
      : String(rawTarget);
    return (
      target.includes('uq_order_rfq') ||
      target.includes('rfq_id') ||
      target.includes('rfq')
    );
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

  /** 解析 YYYY-MM-DD 为 UTC 零点日期 */
  private parseDateOnly(value: string): Date {
    const raw = value.trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (!match) {
      throw new BusinessException(
        'DATA2004',
        'expectedDate 格式不正确，应为 YYYY-MM-DD',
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
        'expectedDate 格式不正确，应为 YYYY-MM-DD',
        HttpStatus.BAD_REQUEST,
      );
    }
    return date;
  }

  /** 查询条件的 YYYY-MM-DD 按服务器本地时区解析为当天起点/当天最后一毫秒 */
  private parseDateBoundary(
    value: string,
    field: string,
    endOfDay: boolean,
  ): Date {
    const time = endOfDay ? '23:59:59.999' : '00:00:00';
    const date = new Date(`${value}T${time}`);
    if (Number.isNaN(date.getTime())) {
      throw new BusinessException(
        'DATA2004',
        `${field} 日期格式不正确`,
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

  private toListItem(row: OrderListRow): OrderListItemDto {
    return {
      id: row.id.toString(),
      orderNo: row.order_no,
      rfqNo: row.rfq?.rfq_no ?? null,
      rfqId: row.rfq_id === null ? null : row.rfq_id.toString(),
      demandNo: row.rfq?.purchase_demand.demand_no ?? null,
      supplierId: row.supplier_id.toString(),
      supplierName: row.supplier_name,
      status: row.status,
      totalAmount: row.total_amount.toFixed(2),
      taxAmount: row.tax_amount.toFixed(2),
      expectedDate: row.expected_date
        ? this.formatDate(row.expected_date)
        : null,
      createdByName: row.sys_user?.display_name ?? null,
      itemCount: row._count.purchase_order_item,
      createdAt: row.created_at.toISOString(),
    };
  }

  private toDetail(row: OrderDetailRow): OrderDetailDto {
    const items: OrderItemDto[] = row.purchase_order_item.map((item) => ({
      id: item.id.toString(),
      materialId:
        item.material_id === null ? null : item.material_id.toString(),
      materialName: item.material_name,
      spec: item.spec,
      unit: item.unit,
      quantity: item.quantity.toFixed(3),
      receivedQty: item.received_qty.toFixed(3),
      unitPrice: item.unit_price.toFixed(4),
      taxRate: item.tax_rate.toFixed(2),
      amount: item.amount === null ? '0.00' : item.amount.toFixed(2),
    }));

    return {
      ...this.toListItem(row),
      items,
    };
  }
}
