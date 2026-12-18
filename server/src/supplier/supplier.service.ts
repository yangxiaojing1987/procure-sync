import { HttpStatus, Injectable } from '@nestjs/common';
import { BusinessException } from '../common/exceptions/business.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ChangeSupplierStatusDto } from './dto/change-supplier-status.dto.js';
import type { CreateSupplierDto } from './dto/create-supplier.dto.js';
import type { QuerySupplierDto } from './dto/query-supplier.dto.js';
import type {
  PaginatedSupplierDto,
  SupplierItemDto,
} from './dto/supplier-list.dto.js';
import type { UpdateSupplierDto } from './dto/update-supplier.dto.js';

/** 从 Prisma 查出来的行，只声明本模块用得到的字段 */
type SupplierRow = {
  id: bigint;
  code: string;
  name: string;
  tax_no: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  bank_account: string | null;
  qualification_expire: Date | null;
  status: number;
  created_at: Date;
  updated_at: Date;
};

/** 未结订单状态（停用供应商前要检查） */
const UNSETTLED_ORDER_STATUSES = [
  'DRAFT',
  'PENDING',
  'TO_PLACE',
  'PLACED',
  'PARTIAL',
];

/** 18 位统一社会信用代码：数字与大写字母 */
const TAX_NO_PATTERN = /^[0-9A-Z]{18}$/;

@Injectable()
export class SupplierService {
  constructor(private readonly prisma: PrismaService) {}

  /** 供应商列表：分页 + 关键字 + 状态筛选，按编码升序 */
  async findAll(query: QuerySupplierDto): Promise<PaginatedSupplierDto> {
    const { page, pageSize, keyword, status } = query;

    const where: Prisma.supplierWhereInput = {
      // 软删除的行默认不返回
      deleted_at: null,
    };

    if (status !== undefined) {
      where.status = status;
    }

    const kw = keyword?.trim();
    if (kw) {
      where.OR = [
        { code: { contains: kw, mode: 'insensitive' } },
        { name: { contains: kw, mode: 'insensitive' } },
      ];
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.supplier.findMany({
        where,
        orderBy: { code: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.supplier.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toItem(row as SupplierRow)),
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  }

  /**
   * 新建供应商。
   * 编码由 doc_sequence 发号：UPDATE ... RETURNING 自带行锁，
   * 取号与插入放在同一个事务里，避免并发重号。
   */
  async create(
    dto: CreateSupplierDto,
    operator: { id: string; name: string },
  ): Promise<SupplierItemDto> {
    const operatorId = this.toId(operator.id);
    const taxNo = this.validateTaxNo(dto.taxNo);
    const qualificationExpire = this.parseQualificationExpire(
      dto.qualificationExpire,
    );
    const bankAccount = this.normalizeBankAccount(dto.bankAccount);
    if (bankAccount !== null && bankAccount.length > 64) {
      throw new BusinessException(
        'DATA2015',
        '银行账号长度不能超过 64',
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const duplicate = await tx.supplier.findFirst({
          where: { tax_no: taxNo, deleted_at: null },
          select: { id: true },
        });
        if (duplicate) {
          throw new BusinessException(
            'DATA2003',
            '税号已存在',
            HttpStatus.CONFLICT,
          );
        }

        const sequence = await tx.$queryRaw<
          Array<{ prefix: string; current_no: bigint }>
        >`
          update doc_sequence
             set current_no = current_no + 1,
                 updated_at = now()
           where biz_type = 'supplier'
          returning prefix, current_no
        `;
        if (sequence.length === 0) {
          throw new Error('doc_sequence 缺少 supplier 发号配置');
        }
        const { prefix, current_no } = sequence[0];
        const code = `${prefix}${String(current_no).padStart(3, '0')}`;

        const row = await tx.supplier.create({
          data: {
            code,
            name: dto.name,
            tax_no: taxNo,
            contact_name: dto.contactName ?? null,
            contact_phone: dto.contactPhone ?? null,
            bank_account: bankAccount,
            qualification_expire: qualificationExpire,
            status: dto.status ?? 1,
          },
        });

        await tx.audit_log.create({
          data: {
            biz_type: 'supplier',
            biz_id: row.id,
            action: 'CREATE',
            operator_id: operatorId,
            operator_name: operator.name,
            after_data: {
              code: row.code,
              name: row.name,
              taxNo: row.tax_no,
              contactName: row.contact_name,
              contactPhone: row.contact_phone,
              bankAccount: this.maskBankAccount(row.bank_account),
              qualificationExpire: row.qualification_expire
                ? row.qualification_expire.toISOString()
                : null,
              status: row.status,
            },
            prev_hash: null,
            hash: null,
          },
        });

        return row;
      });
      return this.toItem(created as SupplierRow);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        await this.handleUniqueViolation(error, taxNo);
      }
      throw error;
    }
  }

  /**
   * 修改供应商。
   * code 忽略（不可改）；bankAccount 不传或传空串时保持原值不变；
   * 其余字段传了才更新。
   */
  async update(
    id: string,
    dto: UpdateSupplierDto,
    operator: { id: string; name: string },
  ): Promise<SupplierItemDto> {
    const supplierId = this.toId(id);
    const operatorId = this.toId(operator.id);

    const current = await this.prisma.supplier.findFirst({
      where: { id: supplierId, deleted_at: null },
    });
    if (!current) {
      throw new BusinessException(
        'DATA2005',
        '供应商不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    const data: Prisma.supplierUpdateInput = {};
    let changedTaxNo: string | undefined;

    if (dto.name != null) {
      data.name = dto.name;
    }
    if (dto.taxNo != null) {
      const taxNo = this.validateTaxNo(dto.taxNo);
      const duplicate = await this.prisma.supplier.findFirst({
        where: {
          tax_no: taxNo,
          deleted_at: null,
          id: { not: supplierId },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new BusinessException(
          'DATA2003',
          '税号已存在',
          HttpStatus.CONFLICT,
        );
      }
      data.tax_no = taxNo;
      changedTaxNo = taxNo;
    }
    if (dto.contactName !== undefined) {
      data.contact_name = dto.contactName;
    }
    if (dto.contactPhone !== undefined) {
      data.contact_phone = dto.contactPhone;
    }
    if (dto.bankAccount != null) {
      const bankAccount = this.normalizeBankAccount(dto.bankAccount) ?? '';
      // 不传或传空串（含纯空格）：保持库里原值不变，不能被清空
      if (bankAccount !== '') {
        if (bankAccount.length > 64) {
          throw new BusinessException(
            'DATA2015',
            '银行账号长度不能超过 64',
            HttpStatus.BAD_REQUEST,
          );
        }
        data.bank_account = bankAccount;
      }
    }
    if (dto.qualificationExpire !== undefined) {
      data.qualification_expire = this.parseQualificationExpire(
        dto.qualificationExpire,
      );
    }

    if (Object.keys(data).length === 0) {
      return this.toItem(current as SupplierRow);
    }

    const beforeData: Record<string, string | number | null> = {};
    const afterData: Record<string, string | number | null> = {};

    if (data.name !== undefined) {
      beforeData.name = current.name;
      afterData.name = data.name as string;
    }
    if (data.tax_no !== undefined) {
      beforeData.taxNo = current.tax_no;
      afterData.taxNo = data.tax_no as string | null;
    }
    if (data.contact_name !== undefined) {
      beforeData.contactName = current.contact_name;
      afterData.contactName = data.contact_name as string | null;
    }
    if (data.contact_phone !== undefined) {
      beforeData.contactPhone = current.contact_phone;
      afterData.contactPhone = data.contact_phone as string | null;
    }
    if (data.bank_account !== undefined) {
      beforeData.bankAccount = this.maskBankAccount(current.bank_account);
      afterData.bankAccount = this.maskBankAccount(data.bank_account as string | null);
    }
    if (data.qualification_expire !== undefined) {
      beforeData.qualificationExpire = current.qualification_expire
        ? current.qualification_expire.toISOString()
        : null;
      afterData.qualificationExpire =
        data.qualification_expire instanceof Date
          ? data.qualification_expire.toISOString()
          : null;
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const row = await tx.supplier.update({
          where: { id: supplierId },
          data,
        });
        await tx.audit_log.create({
          data: {
            biz_type: 'supplier',
            biz_id: supplierId,
            action: 'UPDATE',
            operator_id: operatorId,
            operator_name: operator.name,
            before_data: beforeData,
            after_data: afterData,
            prev_hash: null,
            hash: null,
          },
        });
        return row;
      });
      return this.toItem(updated as SupplierRow);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        await this.handleUniqueViolation(error, changedTaxNo);
      }
      throw error;
    }
  }

  /** 状态切换：停用前检查未结订单，并写一条审计日志 */
  async changeStatus(
    id: string,
    dto: ChangeSupplierStatusDto,
    operator: { id: string; name: string },
  ): Promise<SupplierItemDto> {
    const supplierId = this.toId(id);
    const operatorId = this.toId(operator.id);

    const current = await this.prisma.supplier.findFirst({
      where: { id: supplierId, deleted_at: null },
    });
    if (!current) {
      throw new BusinessException(
        'DATA2005',
        '供应商不存在',
        HttpStatus.NOT_FOUND,
      );
    }

    if (dto.status === 0) {
      const unsettledCount = await this.prisma.purchase_order.count({
        where: {
          supplier_id: supplierId,
          status: { in: UNSETTLED_ORDER_STATUSES },
        },
      });
      if (unsettledCount > 0) {
        throw new BusinessException(
          'DATA2016',
          `该供应商存在 ${unsettledCount} 张未结订单，请先处理`,
          HttpStatus.CONFLICT,
          { count: unsettledCount },
        );
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.supplier.update({
        where: { id: supplierId },
        data: { status: dto.status },
      });
      await tx.audit_log.create({
        data: {
          biz_type: 'supplier',
          biz_id: supplierId,
          action: 'STATUS_CHANGE',
          operator_id: operatorId,
          operator_name: operator.name,
          before_data: { status: current.status },
          after_data: { status: dto.status, reason: dto.reason },
          prev_hash: null,
          hash: null,
        },
      });
      return row;
    });

    return this.toItem(updated as SupplierRow);
  }

  /** 校验税号格式，不合格返回 DATA2011 */
  private validateTaxNo(value: string | null | undefined): string {
    const taxNo = (value ?? '').trim();
    if (!TAX_NO_PATTERN.test(taxNo)) {
      throw new BusinessException(
        'DATA2011',
        '税号必须为 18 位统一社会信用代码',
        HttpStatus.BAD_REQUEST,
      );
    }
    return taxNo;
  }

  /** 解析 YYYY-MM-DD；缺失返回 DATA2012，格式不对同样按资质到期日错误处理 */
  private parseQualificationExpire(
    value: string | null | undefined,
  ): Date {
    const raw = (value ?? '').trim();
    if (!raw) {
      throw new BusinessException(
        'DATA2012',
        '请填写供应商资质到期日',
        HttpStatus.BAD_REQUEST,
      );
    }
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    if (!match) {
      throw new BusinessException(
        'DATA2012',
        '资质到期日格式不正确，应为 YYYY-MM-DD',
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
        'DATA2012',
        '资质到期日格式不正确，应为 YYYY-MM-DD',
        HttpStatus.BAD_REQUEST,
      );
    }
    return date;
  }

  /** 去掉银行账号里的所有空白；空串视为未填写返回 null */
  private normalizeBankAccount(
    value: string | null | undefined,
  ): string | null {
    if (value == null) return null;
    const cleaned = value.replace(/\s+/g, '');
    return cleaned === '' ? null : cleaned;
  }

  /** 只返回脱敏账号："**** " + 数字后四位 */
  private maskBankAccount(account: string | null): string | null {
    if (!account) return null;
    const digits = account.replace(/\D/g, '');
    if (!digits) return null;
    return `**** ${digits.slice(-4)}`;
  }

  /** 路径参数转主键，非法格式直接 400，不要让 BigInt 抛原始错误 */
  private toId(id: string): bigint {
    if (!/^\d+$/.test(id)) {
      throw new BusinessException(
        'DATA2004',
        '供应商 ID 格式不正确',
        HttpStatus.BAD_REQUEST,
      );
    }
    return BigInt(id);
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

  /**
   * 区分唯一索引冲突：
   *   uq_supplier_tax_no → DATA2003 税号已存在
   *   uq_supplier_code   → DATA2017 供应商编码已存在，请重试
   * meta.target 在不同版本/adapter 下形态不一，兜底再查一次税号。
   */
  private async handleUniqueViolation(
    error: unknown,
    taxNo?: string,
  ): Promise<never> {
    const meta = (
      error as { meta?: { target?: unknown; constraint?: unknown } }
    ).meta;
    const rawTarget = meta?.target ?? meta?.constraint;
    const target = Array.isArray(rawTarget)
      ? rawTarget.join(',')
      : String(rawTarget ?? '');

    if (target.includes('tax_no') || target.includes('uq_supplier_tax_no')) {
      throw new BusinessException(
        'DATA2003',
        '税号已存在',
        HttpStatus.CONFLICT,
      );
    }
    if (target.includes('code') || target.includes('uq_supplier_code')) {
      throw new BusinessException(
        'DATA2017',
        '供应商编码已存在，请重试',
        HttpStatus.CONFLICT,
      );
    }
    if (taxNo) {
      const duplicate = await this.prisma.supplier.findFirst({
        where: { tax_no: taxNo, deleted_at: null },
        select: { id: true },
      });
      if (duplicate) {
        throw new BusinessException(
          'DATA2003',
          '税号已存在',
          HttpStatus.CONFLICT,
        );
      }
    }
    throw new BusinessException(
      'DATA2017',
      '供应商编码已存在，请重试',
      HttpStatus.CONFLICT,
    );
  }

  /**
   * 数据库 Date → 'YYYY-MM-DD'。
   * 用 UTC 分量：@db.Date 经 Prisma 返回的是 UTC 零点的 Date；
   * timestamptz 经当前 adapter 返回的是「本地墙上时间标成 UTC」的 Date，
   * 取 UTC 分量正好是本地日期，不会差一天。
   */
  private formatDate(date: Date): string {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /** 服务器本地时区的今天，用于判断资质是否过期 */
  private todayLocalDate(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /** 数据库列名 → 接口字段名；BigInt 转字符串，账号只输出脱敏值 */
  private toItem(row: SupplierRow): SupplierItemDto {
    const qualificationExpire = row.qualification_expire
      ? this.formatDate(row.qualification_expire)
      : null;

    return {
      id: row.id.toString(),
      code: row.code,
      name: row.name,
      taxNo: row.tax_no,
      contactName: row.contact_name,
      contactPhone: row.contact_phone,
      bankAccountMasked: this.maskBankAccount(row.bank_account),
      qualificationExpire,
      qualificationExpired:
        qualificationExpire !== null &&
        qualificationExpire < this.todayLocalDate(),
      status: row.status,
      createdAt: this.formatDate(row.created_at),
      updatedAt: this.formatDate(row.updated_at),
    };
  }
}
