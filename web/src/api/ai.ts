import http from './http'

export interface DemandDraftItem {
  materialId: string | null
  materialName: string
  spec: string | null
  quantity: number | null
  unit: string | null
}

export type DemandDraftDegradedReason =
  | 'disabled'
  | 'no_key'
  | 'timeout'
  | 'invalid_output'
  | 'error'

export interface DemandDraftResponse {
  degraded: boolean
  reason?: DemandDraftDegradedReason
  title?: string
  needDateHint?: string
  remark?: string
  items: DemandDraftItem[]
}

export function fetchDemandDraft(text: string): Promise<DemandDraftResponse> {
  return http.post<DemandDraftResponse>('/ai/demand-draft', { text })
}
