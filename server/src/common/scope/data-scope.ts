import type { Prisma } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../prisma/prisma.service.js';

export type ScopeType = 'ALL' | 'DEPT' | 'SELF';

export interface AccessContext {
  userId: bigint;
  deptName: string | null;
  scopeType: ScopeType;
  permissions: Set<string>;
  /** 账号绑定的供应商主键，只有供应商账号有值；非供应商账号为 null */
  supplierId: bigint | null;
  /**
   * 是否可查看全部单据（不加数据范围过滤）：
   * 1. 任一角色 scope_type === 'ALL' → true（admin、gm01）；
   * 2. 否则拥有 rfq:create / ap:task:handle / po:create 任一跨部门处理权限 → true；
   * 3. 两者都没有才按「本部门 + 本人」过滤。
   * 后续详情接口的越权校验复用同一判定。
   */
  canSeeAllDocs: boolean;
}

/** 跨部门处理权限：拥有任一即可看全部单据 */
const CROSS_DEPT_PERMISSIONS = ['rfq:create', 'ap:task:handle', 'po:create'];

/**
 * 一次嵌套查询加载当前用户的数据范围上下文。
 * 多角色取最宽 scope_type：有 ALL 即 ALL，否则有 DEPT 即 DEPT，否则 SELF。
 * 不做缓存：每次请求查一次，避免与「改授权要重新登录」的现有口径冲突。
 */
export async function loadAccessContext(
  prisma: PrismaService,
  userId: string,
  deptName: string | null,
): Promise<AccessContext> {
  const row = await prisma.sys_user.findUnique({
    where: { id: BigInt(userId) },
    select: {
      supplier_id: true,
      sys_user_role: {
        select: {
          sys_role: {
            select: {
              scope_type: true,
              sys_role_permission: {
                select: { sys_permission: { select: { code: true } } },
              },
            },
          },
        },
      },
    },
  });

  const permissions = new Set<string>();
  let scopeType: ScopeType = 'SELF';
  for (const userRole of row?.sys_user_role ?? []) {
    const role = userRole.sys_role;
    for (const rolePermission of role.sys_role_permission) {
      permissions.add(rolePermission.sys_permission.code);
    }
    if (role.scope_type === 'ALL') {
      scopeType = 'ALL';
    } else if (role.scope_type === 'DEPT' && scopeType !== 'ALL') {
      scopeType = 'DEPT';
    }
  }

  const canSeeAllDocs =
    scopeType === 'ALL' ||
    CROSS_DEPT_PERMISSIONS.some((code) => permissions.has(code));

  return {
    userId: BigInt(userId),
    deptName,
    scopeType,
    permissions,
    supplierId: row?.supplier_id ?? null,
    canSeeAllDocs,
  };
}

/** 需求单列表范围：本人提交 或 本部门；部门为空时只按本人 */
export function buildDemandScopeWhere(
  ctx: AccessContext,
): Prisma.purchase_demandWhereInput | null {
  if (ctx.canSeeAllDocs) return null;
  // 供应商与需求单没有业务关系，显式返回空集，
  // 不依赖「本人 + 空部门」的巧合（主键不可能小于 0）
  if (ctx.supplierId != null) {
    return { id: { lt: 0n } };
  }
  const or: Prisma.purchase_demandWhereInput[] = [
    { requester_id: ctx.userId },
  ];
  if (ctx.deptName) {
    or.push({ dept_name: ctx.deptName });
  }
  return { OR: or };
}

/**
 * 询价单列表范围：
 * - 供应商：只看被邀请且已发布的询价单（QUOTING / CLOSED / AWARDED）；
 * - 内部员工：本人创建 或 所属需求单属于本部门（关系 rfq.purchase_demand）。
 */
export function buildRfqScopeWhere(
  ctx: AccessContext,
): Prisma.rfqWhereInput | null {
  if (ctx.canSeeAllDocs) return null;
  if (ctx.supplierId != null) {
    // DRAFT 未发布、VOID 已作废，不向供应商公开
    return {
      rfq_supplier: { some: { supplier_id: ctx.supplierId } },
      status: { in: ['QUOTING', 'CLOSED', 'AWARDED'] },
    };
  }
  const or: Prisma.rfqWhereInput[] = [{ created_by: ctx.userId }];
  if (ctx.deptName) {
    or.push({ purchase_demand: { dept_name: ctx.deptName } });
  }
  return { OR: or };
}

/**
 * 采购订单列表范围：本人创建 或 来源询价单所属需求单属于本部门
 * （关系 purchase_order.rfq → rfq.purchase_demand）
 */
export function buildOrderScopeWhere(
  ctx: AccessContext,
): Prisma.purchase_orderWhereInput | null {
  if (ctx.canSeeAllDocs) return null;
  // 供应商与采购订单没有业务关系，显式返回空集，
  // 不依赖「本人 + 空部门」的巧合（主键不可能小于 0）
  if (ctx.supplierId != null) {
    return { id: { lt: 0n } };
  }
  const or: Prisma.purchase_orderWhereInput[] = [{ created_by: ctx.userId }];
  if (ctx.deptName) {
    or.push({ rfq: { purchase_demand: { dept_name: ctx.deptName } } });
  }
  return { OR: or };
}
