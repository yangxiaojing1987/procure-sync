import http from './http'
import type { PageResult } from './material'

/**
 * 字段与 server/src/rfq/dto 下的定义一一对应。
 * id / 金额 / 数量后端都以字符串返回。
 */

export type RfqStatus = 'DRAFT' | 'QUOTING' | 'CLOSED' | 'AWARDED' | 'VOID'

export interface RfqListItem {
  id: string
  rfqNo: string
  demandId: string
  demandNo: string
  demandTitle: string
  status: RfqStatus
  /** ISO 8601 */
  deadline: string
  supplierCount: number
  createdAt: string
}

export interface RfqSupplier {
  id: string
  supplierId: string
  supplierName: string
  supplierCode: string
}

export interface RfqItemDetail {
  id: string
  demandItemId: string
  materialId: string | null
  materialName: string
  spec: string | null
  quantity: string
  unit: string
}

export interface RfqDetail extends RfqListItem {
  createdBy: string
  updatedAt: string
  suppliers: RfqSupplier[]
  items: RfqItemDetail[]
}

export interface RfqQuery {
  page?: number
  pageSize?: number
  keyword?: string
  status?: string
  demandId?: string
}

export type RfqPageResult = Omit<PageResult<RfqListItem>, 'totalPages'>

export interface CreateRfqPayload {
  demandId: string
  /** ISO 8601 字符串 */
  deadline: string
  supplierIds: string[]
}

export interface UpdateRfqPayload {
  deadline?: string
  supplierIds?: string[]
}

export interface QuoteItemDetail {
  rfqItemId: string
  materialName: string
  spec: string | null
  quantity: string
  unitPrice: string
  taxRate: string
  isTaxIncluded: boolean
  unitPriceExcl: string
  lineTotalIncl: string
}

export interface QuoteDetail {
  id: string
  supplierId: string
  supplierName: string
  status: string
  submittedAt: string
  remark: string | null
  totalIncl: string
  totalExcl: string
  deliveryDays: number | null
  items: QuoteItemDetail[]
}

export interface QuoteListResult {
  items: QuoteDetail[]
}

export interface SubmitQuoteItemPayload {
  rfqItemId: string
  unitPrice: string
  taxRate?: string
  isTaxIncluded?: boolean
  deliveryDays?: number
}

export interface SubmitQuotePayload {
  supplierId: string
  remark?: string
  items: SubmitQuoteItemPayload[]
}

export interface CompareRfq {
  id: string
  rfqNo: string
  demandNo: string
  demandTitle: string
  deadline: string
  status: RfqStatus
}

export interface CompareLine {
  rfqItemId: string
  materialName: string
  spec: string | null
  quantity: string
  unit: string
  bestPrice: string | null
  bestSupplierId: string | null
}

export interface CompareSupplier {
  supplierId: string
  supplierName: string
  totalIncl: string
  totalExcl: string
  deliveryDays: number | null
  rank: number
  isBest: boolean
  awarded: boolean
}

export interface CompareResult {
  rfq: CompareRfq
  lines: CompareLine[]
  suppliers: CompareSupplier[]
}

export interface AwardRfqPayload {
  supplierId: string
  reason?: string
}

/** 询价单列表（分页 + 单号关键字 + 状态 + 需求单） */
export function fetchRfqs(params: RfqQuery = {}) {
  return http.get<RfqPageResult>('/rfqs', { params })
}

/** 询价单详情（单据头 + 受邀供应商 + 明细） */
export function fetchRfq(id: string) {
  return http.get<RfqDetail>(`/rfqs/${id}`)
}

/** 新建询价单（草稿） */
export function createRfq(payload: CreateRfqPayload) {
  return http.post<RfqDetail>('/rfqs', payload)
}

/** 修改询价单（仅草稿） */
export function updateRfq(id: string, payload: UpdateRfqPayload) {
  return http.put<RfqDetail>(`/rfqs/${id}`, payload)
}

/** 发布询价（DRAFT → QUOTING） */
export function publishRfq(id: string) {
  return http.patch<RfqDetail>(`/rfqs/${id}/publish`)
}

/** 作废询价（DRAFT / QUOTING → VOID） */
export function voidRfq(id: string) {
  return http.patch<RfqDetail>(`/rfqs/${id}/void`)
}

/** 录入或覆盖某家供应商的报价 */
export function submitQuote(id: string, payload: SubmitQuotePayload) {
  return http.post<QuoteDetail>(`/rfqs/${id}/quotes`, payload)
}

/** 询价单的全部有效报价；includeAll=true 时包含已落标/已撤回报价 */
export function fetchQuotes(id: string, includeAll?: boolean) {
  const url = includeAll
    ? `/rfqs/${id}/quotes?includeAll=true`
    : `/rfqs/${id}/quotes`
  return http.get<QuoteListResult>(url)
}

/** 比价矩阵 */
export function fetchCompare(id: string) {
  return http.get<CompareResult>(`/rfqs/${id}/compare`)
}

/** 定标 */
export function awardRfq(id: string, payload: AwardRfqPayload) {
  return http.patch<CompareResult>(`/rfqs/${id}/award`, payload)
}
