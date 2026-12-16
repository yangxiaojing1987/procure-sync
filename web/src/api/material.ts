import http from './http'

/**
 * 字段与 server/src/material/dto 下的定义一一对应。
 * 注意 id 和 taxRate 后端都以字符串返回（避免 BigInt / Decimal 精度丢失）。
 */

export interface MaterialItem {
  id: string
  code: string
  name: string
  spec: string | null
  categoryCode: string
  unit: string
  taxRate: string
  status: number
  createdAt: string
  updatedAt: string
}

export interface MaterialAlias {
  id: string
  alias: string
}

export interface MaterialDetail extends MaterialItem {
  aliases: MaterialAlias[]
}

export interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface MaterialQuery {
  page?: number
  pageSize?: number
  keyword?: string
  /** 品类编码：IT / PACK / WARE / MEDIA */
  category?: string
  /** 1 启用 / 0 停用 */
  status?: number
}

export interface CreateMaterialPayload {
  /** 只能包含字母、数字与短横线，全局唯一 */
  code: string
  name: string
  spec?: string
  categoryCode: string
  unit: string
  /** 字符串形式，最多两位小数，如 "13.00" */
  taxRate: string
  status?: number
}

export interface UpdateMaterialPayload extends Partial<CreateMaterialPayload> {}

export interface DuplicateItem {
  id: string
  code: string
  name: string
  spec: string | null
  /** 相似度 0–1，越大越像 */
  score: number
}

export interface DuplicateResult {
  /** score ≥ 0.85，强提示 */
  strong: DuplicateItem[]
  /** 0.3 ≤ score < 0.85，弱提示 */
  weak: DuplicateItem[]
}

/** 物料列表（分页 + 关键字 + 筛选） */
export function fetchMaterials(params: MaterialQuery = {}) {
  return http.get<PageResult<MaterialItem>>('/materials', { params })
}

/** 物料详情（含别名列表） */
export function fetchMaterial(id: string) {
  return http.get<MaterialDetail>(`/materials/${id}`)
}

/** 新建物料 */
export function createMaterial(payload: CreateMaterialPayload) {
  return http.post<MaterialItem>('/materials', payload)
}

/** 修改物料（编码不可改，传了不一致会 400） */
export function updateMaterial(id: string, payload: UpdateMaterialPayload) {
  return http.put<MaterialItem>(`/materials/${id}`, payload)
}

/** 删除物料（软删除，204 无响应体） */
export function deleteMaterial(id: string) {
  return http.delete<void>(`/materials/${id}`)
}

/** 查重：编辑时传 excludeId 排除自身 */
export function checkDuplicate(params: {
  name: string
  spec?: string
  excludeId?: string
}) {
  return http.get<DuplicateResult>('/materials/check-duplicate', { params })
}