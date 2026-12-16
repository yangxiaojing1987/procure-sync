import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** 标记接口无需登录即可访问（全局守卫会放行） */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
