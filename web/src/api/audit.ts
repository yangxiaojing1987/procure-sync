import http from './http'
import type { PageResult } from './material'

/**
 * 字段与 server/src/audit/dto 下的定义一一对应。
 * id / bizId / operatorId 后端都以字符串返回，bizId 和 operatorId 可能为 null。
 */

export interface AuditLogItem {
  id: string
  bizType: string
  bizId: string | null
  action: string
  operatorId: string | null
  operatorName: string | null
  beforeData: unknown
  afterData: unknown
  prevHash: string | null
  hash: string | null
  /** 完整 ISO 8601 字符串（UTC） */
  createdAt: string
}

export interface AuditLogQuery {
  page?: number
  pageSize?: number
  bizType?: string
  bizId?: string
  action?: string
  operatorId?: string
  keyword?: string
  /** YYYY-MM-DD */
  dateFrom?: string
  /** YYYY-MM-DD */
  dateTo?: string
}

/** 审计日志列表（分页 + 多条件筛选，只读） */
export function fetchAuditLogs(query: AuditLogQuery = {}) {
  return http.get<PageResult<AuditLogItem>>('/audit-logs', { params: query })
}
