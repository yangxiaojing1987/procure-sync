import { SetMetadata } from '@nestjs/common';

export const REQUIRE_PERMISSION_KEY = 'require_permission';

/**
 * 要求当前用户具备任意一个权限码（任一命中即通过）。
 * 未标注的接口不经过权限校验，行为与之前完全一致。
 */
export const RequirePermission = (...codes: string[]) =>
  SetMetadata(REQUIRE_PERMISSION_KEY, codes);
