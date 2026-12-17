import { getUser } from './auth'

/** 当前用户是否拥有某个权限码；未登录或无权限数据时返回 false */
// 每次调用都会解析一次 localStorage 里的用户信息，量级很小，但不要放进 v-for 或 computed 的高频循环里反复调用；需要批量判断时先读一次 permissions 再用 includes。
export function can(code: string): boolean {
  const permissions = getUser()?.permissions
  return Array.isArray(permissions) ? permissions.includes(code) : false
}

/** 当前用户是否拥有任意一个权限码（任一命中即通过） */
export function canAny(...codes: string[]): boolean {
  const permissions = getUser()?.permissions
  if (!Array.isArray(permissions)) return false
  return codes.some((code) => permissions.includes(code))
}
