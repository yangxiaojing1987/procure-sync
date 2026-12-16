import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { RequestUser } from './jwt-auth.guard.js';

/**
 * 取当前登录用户：
 *   @CurrentUser() user: RequestUser
 *   @CurrentUser('id') userId: string
 */
export const CurrentUser = createParamDecorator(
  (
    data: keyof RequestUser | undefined,
    ctx: ExecutionContext,
  ): RequestUser | RequestUser[keyof RequestUser] | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: RequestUser }>();
    const user = request.user;
    if (!user) return undefined;
    return data ? user[data] : user;
  },
);
