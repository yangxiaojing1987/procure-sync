import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BusinessException } from '../common/exceptions/business.exception.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RequestUser } from './jwt-auth.guard.js';
import { REQUIRE_PERMISSION_KEY } from './permission.decorator.js';

interface PermissionCacheEntry {
  codes: Set<string>;
  expireAt: number;
}

/** 权限查询结果缓存 60 秒，避免每个请求都打一次多表关联查询 */
const PERMISSION_CACHE_TTL_MS = 60_000;
const permissionCache = new Map<string, PermissionCacheEntry>();

/**
 * 清空权限缓存。
 * 以后改角色/权限后调用：传 userId 只清该用户，不传清空全部。
 */
export function clearPermissionCache(userId?: string): void {
  if (userId === undefined) {
    permissionCache.clear();
  } else {
    permissionCache.delete(userId);
  }
}

/**
 * 全局权限守卫（排在 JwtAuthGuard 之后，确保 request.user 已就绪）。
 * 只校验带 @RequirePermission 的接口；未标注的接口直接放行。
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(
      REQUIRE_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    // 没有权限元数据：保持原行为，不误杀
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<{
      user?: RequestUser;
    }>();
    const user = request.user;
    if (!user) {
      // 正常由前一个 JwtAuthGuard 拦截；这里只是防御性兜底，不能降级成 403
      throw new BusinessException(
        'DATA1001',
        '登录已过期，请重新登录',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const permissionCodes = await this.getPermissionCodes(user.id);
    if (required.some((code) => permissionCodes.has(code))) {
      return true;
    }

    throw new BusinessException(
      'DATA1004',
      `无操作权限（需要 ${required.join(' 或 ')}）`,
      HttpStatus.FORBIDDEN,
    );
  }

  private async getPermissionCodes(userId: string): Promise<Set<string>> {
    const now = Date.now();
    const cached = permissionCache.get(userId);
    if (cached && cached.expireAt > now) {
      return cached.codes;
    }

    // 一次嵌套查询取完 sys_user_role → sys_role_permission → sys_permission.code
    // 用户没有权限记录时得到空集合，后续会按无权限返回 403，绝不放行
    const row = await this.prisma.sys_user.findUnique({
      where: { id: BigInt(userId) },
      select: {
        sys_user_role: {
          select: {
            sys_role: {
              select: {
                sys_role_permission: {
                  select: {
                    sys_permission: { select: { code: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    const codes = new Set<string>();
    for (const userRole of row?.sys_user_role ?? []) {
      for (const rolePermission of userRole.sys_role.sys_role_permission) {
        codes.add(rolePermission.sys_permission.code);
      }
    }

    permissionCache.set(userId, {
      codes,
      expireAt: now + PERMISSION_CACHE_TTL_MS,
    });
    return codes;
  }
}
