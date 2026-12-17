import axios, { type AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import { clearAuth, getToken } from '../utils/auth'

/** 后端统一错误体：{ code, message, detail } */
interface ApiErrorBody {
  code?: string
  message?: string
  detail?: unknown
}

const http = axios.create({
  // 走 vite proxy，/api -> http://localhost:3000/api
  baseURL: '/api',
  timeout: 15000,
})

// 已登录时自动带上 Bearer token
http.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  // 成功时直接返回业务数据，调用方不用再 .data
  (response) => response.data,
  (error) => {
    const body = error?.response?.data as ApiErrorBody | undefined
    // 优先用后端给的 message，其次兜底 axios 的错误信息
    const message = body?.message || error?.message || '请求失败'
    ElMessage.error(message)
    // 只有 token 失效（DATA1001）才清理登录态并跳转登录页；
    // 其他错误（如登录密码错误的 DATA1002）只弹提示，不跳转
    if (body?.code === 'DATA1001') {
      clearAuth()
      if (window.location.pathname !== '/login') {
        const current = window.location.pathname + window.location.search
        window.location.href =
          '/login?redirect=' + encodeURIComponent(current)
      }
    }
    return Promise.reject(error)
  },
)

/**
 * 拦截器把响应解包成了 data，类型上要跟着改，
 * 否则调用方拿到的会被认为还是 AxiosResponse。
 */
export default http as unknown as {
  get<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T>
  post<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<T>
  put<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<T>
  patch<T = unknown>(
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig,
  ): Promise<T>
  delete<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T>
}