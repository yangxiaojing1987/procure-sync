import http from './http'

export interface ExpressTrack {
  time: string
  context: string
}

export interface ExpressQueryResult {
  nu: string
  com: string
  state: number | null
  stateText: string
  tracks: ExpressTrack[]
  provider: 'kuaidi100' | 'mock'
  degraded: boolean
  reason?: string
  latencyMs: number
}

export function queryExpress(body: { nu: string; com?: string }) {
  return http.post<ExpressQueryResult>('/integrations/express/query', body)
}
