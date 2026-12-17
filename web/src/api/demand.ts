import http from './http'
import type { PageResult } from './material'

/**
 * 字段与 server/src/demand/dto 下的定义一一对应。
 * id / totalAmount 以及明细的数量、单价、金额后端都以字符串返回。
 */

export type DemandStatus =
  | 'DRAFT'
  | 'PENDING'
  | 'APPROVED'
  | 'IN_RFQ'
  | 'CLOSED'
  | 'REJECTED'

export interface DemandListItem {
  id: string
  demandNo: string
  title: string
  deptName: string
  status: DemandStatus
  totalAmount: string
  needDate: string | null
  requesterId: string
  requesterName: string
  createdAt: string
  itemCount: number
}

export interface DemandItemDetail {
  id: string
  materialId: string | null
  materialName: string
  spec: string | null
  quantity: string
  unit: string
  estPrice: string
  amount: string
}

export interface DemandDetail extends DemandListItem {
  remark: string | null
  updatedAt: string
  items: DemandItemDetail[]
}

/** 后端列表返回不含 totalPages，基于 PageResult 去掉该字段 */
export type DemandPageResult = Omit<PageResult<DemandListItem>, 'totalPages'>

export interface DemandQuery {
  page?: number
  pageSize?: number
  keyword?: string
  status?: string
  /** YYYY-MM-DD */
  dateFrom?: string
  /** YYYY-MM-DD */
  dateTo?: string
  mine?: boolean
}

export interface DemandItemPayload {
  materialId?: string
  materialName: string
  spec?: string
  /** 字符串形式，最多 3 位小数 */
  quantity: string
  unit: string
  /** 字符串形式，最多 4 位小数 */
  estPrice?: string
}

export interface DemandPayload {
  title: string
  needDate?: string
  remark?: string
  /** 注意：不包含 deptName，后端按登录用户自动填写 */
  items: DemandItemPayload[]
}

/** 需求单列表（分页 + 关键字 + 状态 + 日期范围 + 只看我创建的） */
export function fetchDemands(params: DemandQuery = {}) {
  return http.get<DemandPageResult>('/demands', { params })
}

/** 需求单详情（单据头 + 明细） */
export function fetchDemand(id: string) {
  return http.get<DemandDetail>(`/demands/${id}`)
}

/** 新建需求单（草稿） */
export function createDemand(payload: DemandPayload) {
  return http.post<DemandDetail>('/demands', payload)
}

/** 修改需求单（仅草稿 + 仅本人） */
export function updateDemand(id: string, payload: DemandPayload) {
  return http.put<DemandDetail>(`/demands/${id}`, payload)
}

/** 提交审批（DRAFT → PENDING） */
export function submitDemand(id: string) {
  return http.patch<DemandDetail>(`/demands/${id}/submit`)
}

/** 撤回（PENDING → DRAFT） */
export function withdrawDemand(id: string) {
  return http.patch<DemandDetail>(`/demands/${id}/withdraw`)
}

export interface ApproveDemandPayload {
  /** 审批备注，可选，≤200 字符 */
  remark?: string
}

export interface RejectDemandPayload {
  /** 驳回理由，必填，≤200 字符 */
  reason: string
}

/** 审批通过（PENDING → APPROVED） */
export function approveDemand(id: string, payload: ApproveDemandPayload = {}) {
  return http.patch<DemandDetail>(`/demands/${id}/approve`, payload)
}

/** 审批驳回（PENDING → REJECTED） */
export function rejectDemand(id: string, payload: RejectDemandPayload) {
  return http.patch<DemandDetail>(`/demands/${id}/reject`, payload)
}
