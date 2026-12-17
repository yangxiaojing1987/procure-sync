import http from './http'
import type { PageResult } from './material'

/**
 * 字段与 server/src/order/dto 下的定义一一对应。
 * id、金额、数量、单价后端都以字符串返回，前端只在渲染时格式化。
 */

export type OrderStatus =
  | 'DRAFT'
  | 'PENDING'
  | 'TO_PLACE'
  | 'PLACED'
  | 'PARTIAL'
  | 'DONE'
  | 'CLOSED'
  | 'VOID'

export interface OrderListItem {
  id: string
  orderNo: string
  rfqNo: string | null
  rfqId: string | null
  demandNo: string | null
  supplierId: string
  supplierName: string
  status: OrderStatus
  totalAmount: string
  taxAmount: string
  expectedDate: string | null
  createdByName: string | null
  itemCount: number
  createdAt: string
}

export interface OrderDetailItem {
  id: string
  materialId: string | null
  materialName: string
  spec: string | null
  unit: string
  quantity: string
  receivedQty: string
  unitPrice: string
  taxRate: string
  amount: string
}

export interface OrderDetail extends OrderListItem {
  items: OrderDetailItem[]
}

export type OrderPageResult = Omit<PageResult<OrderListItem>, 'totalPages'>

export interface OrderQuery {
  page?: number
  pageSize?: number
  keyword?: string
  status?: string
  supplierId?: string
  /** 按来源询价单筛选，比价页用来判断是否已生成订单 */
  rfqId?: string
  /** YYYY-MM-DD */
  dateFrom?: string
  /** YYYY-MM-DD */
  dateTo?: string
}

export interface CreateOrderPayload {
  rfqId: string
  /** YYYY-MM-DD，可选 */
  expectedDate?: string
}

/** 采购订单列表（分页 + 订单号 + 状态 + 供应商 + 创建日期区间） */
export function fetchOrders(params: OrderQuery = {}) {
  const query: Record<string, string | number> = {}
  if (params.page !== undefined) query.page = params.page
  if (params.pageSize !== undefined) query.pageSize = params.pageSize
  const keyword = params.keyword?.trim()
  if (keyword) query.keyword = keyword
  if (params.status) query.status = params.status
  if (params.supplierId) query.supplierId = params.supplierId
  if (params.rfqId) query.rfqId = params.rfqId
  if (params.dateFrom) query.dateFrom = params.dateFrom
  if (params.dateTo) query.dateTo = params.dateTo
  return http.get<OrderPageResult>('/orders', { params: query })
}

/** 采购订单详情（单据头 + 明细） */
export function fetchOrderDetail(id: string) {
  return http.get<OrderDetail>(`/orders/${id}`)
}

/** 从已定标询价单生成采购订单 */
export function createOrder(payload: CreateOrderPayload) {
  return http.post<OrderDetail>('/orders', payload)
}
