import http from './http'
import type { PageResult } from './material'

/**
 * 字段与 server/src/supplier/dto 下的定义一一对应。
 * 注意列表只返回脱敏后的 bankAccountMasked，不返回完整银行账号。
 */

export interface SupplierItem {
  id: string
  code: string
  name: string
  taxNo: string | null
  contactName: string | null
  contactPhone: string | null
  /** 脱敏账号，格式固定为 "**** " + 账号数字后四位 */
  bankAccountMasked: string | null
  /** 资质到期日 YYYY-MM-DD */
  qualificationExpire: string | null
  /** 到期日早于今天为 true，为空时 false */
  qualificationExpired: boolean
  /** 1 合格 / 2 观察 / 0 停用 */
  status: number
  createdAt: string
  updatedAt: string
}

export interface SupplierQuery {
  page?: number
  pageSize?: number
  keyword?: string
  /** 1 合格 / 2 观察 / 0 停用 */
  status?: number
}

export interface CreateSupplierPayload {
  name: string
  /** 18 位统一社会信用代码 */
  taxNo: string
  contactName?: string
  contactPhone?: string
  /** 入库前后端会去掉所有空格 */
  bankAccount?: string
  /** 资质到期日 YYYY-MM-DD */
  qualificationExpire: string
  /** 1 合格 / 2 观察 / 0 停用，默认 1 */
  status?: number
}

export interface UpdateSupplierPayload extends Partial<CreateSupplierPayload> {}

export interface ChangeStatusPayload {
  /** 1 合格 / 2 观察 / 0 停用 */
  status: number
  reason: string
}

/** 供应商列表（分页 + 关键字 + 状态筛选） */
export function fetchSuppliers(params: SupplierQuery = {}) {
  return http.get<PageResult<SupplierItem>>('/suppliers', { params })
}

/** 新建供应商（编码由后端自动生成） */
export function createSupplier(payload: CreateSupplierPayload) {
  return http.post<SupplierItem>('/suppliers', payload)
}

/** 修改供应商（code 不可改；bankAccount 不传或传空串保持原值） */
export function updateSupplier(id: string, payload: UpdateSupplierPayload) {
  return http.put<SupplierItem>(`/suppliers/${id}`, payload)
}

/** 切换供应商状态（停用前后端会检查未结订单） */
export function changeSupplierStatus(id: string, payload: ChangeStatusPayload) {
  // http.ts 的类型声明只覆盖了 get/post/put/delete，
  // 运行时仍是 axios 实例，自带 patch，这里局部补一下类型，不改 http.ts
  return (
    http as unknown as {
      patch<T = unknown>(url: string, data?: unknown): Promise<T>
    }
  ).patch<SupplierItem>(`/suppliers/${id}/status`, payload)
}
