import http from './http'
import type { AuthUser } from '../utils/auth'

export interface LoginPayload {
  username: string
  password: string
}

export interface LoginResult {
  token: string
  user: AuthUser
}

/** 登录，成功后返回 JWT 与用户信息 */
export function login(payload: LoginPayload) {
  return http.post<LoginResult>('/auth/login', payload)
}
