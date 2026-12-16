import { HttpStatus, Injectable } from '@nestjs/common';
import { BusinessException } from '../common/exceptions/business.exception.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AuditLogItemDto,
  PaginatedAuditLogDto,
} from './dto/audit-log-list.dto.js';
import type { QueryAuditLogDto } from './dto/query-audit-log.dto.js';

/** 从 Prisma 查出来的行，只声明本模块用得到的字段 */
type AuditLogRow = {
  id: bigint;
  biz_type: string;
  biz_id: bigint | null;
  action: string;
  operator_id: bigint | null;
  operator_name: string | null;
  before_data: Prisma.JsonValue | null;
  after_data: Prisma.JsonValue | null;
  prev_hash: string | null;
  hash: string | null;
  created_at: Date;
};

const MAX_BIGINT = 9223372036854775807n;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** 审计日志列表：两条 SQL 分别取当页数据与总数 */
  async findAll(query: QueryAuditLogDto): Promise<PaginatedAuditLogDto> {
    const { page, pageSize } = query;

    const where: Prisma.audit_logWhereInput = {};

    if (query.bizType) {
      where.biz_type = query.bizType;
    }
    if (query.bizId) {
      where.biz_id = this.toBigInt(query.bizId, 'bizId');
    }
    if (query.action) {
      where.action = query.action;
    }
    if (query.operatorId) {
      where.operator_id = this.toBigInt(query.operatorId, 'operatorId');
    }

    const kw = query.keyword?.trim();
    if (kw) {
      where.operator_name = { contains: kw, mode: 'insensitive' };
    }

    if (query.dateFrom || query.dateTo) {
      const createdAt: Prisma.DateTimeFilter = {};
      if (query.dateFrom) {
        createdAt.gte = this.parseDateBoundary(query.dateFrom, 'dateFrom', false);
      }
      if (query.dateTo) {
        createdAt.lte = this.parseDateBoundary(query.dateTo, 'dateTo', true);
      }
      where.created_at = createdAt;
    }

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.audit_log.findMany({
        where,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.audit_log.count({ where }),
    ]);

    return {
      items: rows.map((row) => this.toItem(row as AuditLogRow)),
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
    };
  }

  /** 查询参数里的数字字符串转 BigInt，非法格式直接 400 */
  private toBigInt(value: string, field: string): bigint {
    if (!/^\d+$/.test(value)) {
      throw new BusinessException(
        'DATA2004',
        `${field} 格式不正确`,
        HttpStatus.BAD_REQUEST,
      );
    }
    const result = BigInt(value);
    if (result > MAX_BIGINT) {
      throw new BusinessException(
        'DATA2004',
        `${field} 超出范围`,
        HttpStatus.BAD_REQUEST,
      );
    }
    return result;
  }

  /** YYYY-MM-DD 按服务器本地时区解析为当天起点或当天最后一毫秒 */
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

  /** 数据库列名 → 接口字段名；BigInt 转字符串，时间返回完整 ISO */
  private toItem(row: AuditLogRow): AuditLogItemDto {
    return {
      id: row.id.toString(),
      bizType: row.biz_type,
      bizId: row.biz_id === null ? null : row.biz_id.toString(),
      action: row.action,
      operatorId: row.operator_id === null ? null : row.operator_id.toString(),
      operatorName: row.operator_name,
      beforeData: row.before_data,
      afterData: row.after_data,
      prevHash: row.prev_hash,
      hash: row.hash,
      createdAt: row.created_at.toISOString(),
    };
  }
}
