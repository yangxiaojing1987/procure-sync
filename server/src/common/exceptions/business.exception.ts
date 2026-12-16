import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * 业务异常。
 *
 * 响应体固定为 { code, message, detail }，与 08 文档「3. 接口定义」的统一约定一致：
 *   { "code": "DATA2001", "message": "物料编码已存在", "detail": {...} }
 *
 * HTTP 状态码单独指定，不要只靠 code 区分——前端和网关都按状态码做第一层判断。
 */
export class BusinessException extends HttpException {
  constructor(
    readonly code: string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    readonly detail?: unknown,
  ) {
    super(
      { code, message, ...(detail === undefined ? {} : { detail }) },
      status,
    );
  }
}