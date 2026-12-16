import axios, { type AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'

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

http.interceptors.response.use(
  // 成功时直接返回业务数据，调用方不用再 .data
  (response) => response.data,
  (error) => {
    const body = error?.response?.data as ApiErrorBody | undefined
    // 优先用后端给的 message，其次兜底 axios 的错误信息
    const message = body?.message || error?.message || '请求失败'
    ElMessage.error(message)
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
  delete<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T>
}