import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { BusinessException } from '../common/exceptions/business.exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { IS_PUBLIC_KEY } from './public.decorator.js';

/** 挂到 request.user 上的登录用户信息 */
export interface RequestUser {
  id: string;
  username: string;
  displayName: string;
  deptName: string | null;
  roles: string[];
  tokenVersion: number;
}

interface JwtPayload {
  sub: string;
  username: string;
  tv: number;
}

/** Swagger 文档及其静态资源路径，按前缀放行 */
function isSwaggerPath(path: string): boolean {
  return (
    path === '/api/docs' ||
    path.startsWith('/api/docs/') ||
    path === '/api/docs-json' ||
    path.startsWith('/api/docs-json/')
  );
}

function unauthorized(): BusinessException {
  return new BusinessException(
    'DATA1001',
    '登录已过期，请重新登录',
    HttpStatus.UNAUTHORIZED,
  );
}

/**
 * 全局 JWT 守卫。
 * 每个请求都校验 token 签名，并回查 sys_user 确认用户仍启用且 token_version 未变，
 * 这样改密或停用后旧 token 立即失效。
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string };
      originalUrl?: string;
      url?: string;
      user?: RequestUser;
    }>();

    // Swagger 页面与文档 JSON 直接放行（不靠装饰器）
    const path = (request.originalUrl ?? request.url ?? '').split('?')[0];
    if (isSwaggerPath(path)) return true;

    // @Public() 标记的接口放行
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw unauthorized();
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) throw unauthorized();

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw unauthorized();
    }

    if (
      typeof payload?.sub !== 'string' ||
      !/^\d{1,19}$/.test(payload.sub) ||
      BigInt(payload.sub) > 9223372036854775807n ||
      typeof payload.username !== 'string' ||
      typeof payload.tv !== 'number'
    ) {
      throw unauthorized();
    }

    const user = await this.prisma.sys_user.findFirst({
      where: { id: BigInt(payload.sub), deleted_at: null },
      select: {
        id: true,
        username: true,
        display_name: true,
        dept_name: true,
        status: true,
        token_version: true,
        sys_user_role: {
          select: { sys_role: { select: { code: true } } },
          orderBy: { role_id: 'asc' },
        },
      },
    });

    if (
      !user ||
      user.status !== 1 ||
      user.token_version !== payload.tv
    ) {
      throw unauthorized();
    }

    request.user = {
      id: user.id.toString(),
      username: user.username,
      displayName: user.display_name,
      deptName: user.dept_name,
      roles: user.sys_user_role.map((item) => item.sys_role.code),
      tokenVersion: user.token_version,
    };

    return true;
  }
}
