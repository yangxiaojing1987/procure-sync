import { vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import {
  buildDemandScopeWhere,
  buildOrderScopeWhere,
  buildRfqScopeWhere,
  loadAccessContext,
  type AccessContext,
} from './data-scope.js';

interface RoleFixture {
  sys_role: {
    scope_type: string;
    sys_role_permission: Array<{ sys_permission: { code: string } }>;
  };
}

/** 角色工厂：sys_role_permission 默认给空数组，用例只写要改的部分 */
function makeRole(scopeType: string, codes: string[] = []): RoleFixture {
  return {
    sys_role: {
      scope_type: scopeType,
      sys_role_permission: codes.map((code) => ({
        sys_permission: { code },
      })),
    },
  };
}

/** 用户行工厂：显式带全 sys_user_role → sys_role → sys_role_permission 三层 */
function makeUserRow(roles: RoleFixture[] = [], supplierId: bigint | null = null) {
  return { supplier_id: supplierId, sys_user_role: roles };
}

function createFakePrisma() {
  const findUnique = vi.fn();
  const prisma = { sys_user: { findUnique } } as unknown as PrismaService;
  return { prisma, findUnique };
}

function makeContext(
  overrides: {
    userId?: bigint;
    deptName?: string | null;
    scopeType?: 'ALL' | 'DEPT' | 'SELF';
    permissions?: Set<string>;
    supplierId?: bigint | null;
    canSeeAllDocs?: boolean;
  } = {},
): AccessContext {
  return {
    userId: 2n,
    deptName: '采购部',
    scopeType: 'DEPT',
    permissions: new Set(['md:material:view']),
    supplierId: null,
    canSeeAllDocs: false,
    ...overrides,
  };
}

describe('loadAccessContext 的数据范围判定', () => {
  it('单角色 scope_type=ALL 时 scopeType 为 ALL 且可看全部单据', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(
      makeUserRow([makeRole('ALL', ['auth:login', 'md:material:create'])]),
    );

    const ctx = await loadAccessContext(prisma, '1', '信息部');

    expect(ctx).toEqual({
      userId: 1n,
      deptName: '信息部',
      scopeType: 'ALL',
      permissions: new Set(['auth:login', 'md:material:create']),
      supplierId: null,
      canSeeAllDocs: true,
    });
  });

  it('单角色 scope_type=DEPT 且无跨部门权限时只能看本部门', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(
      makeUserRow([makeRole('DEPT', ['md:material:view', 'pd:demand:create'])]),
    );

    const ctx = await loadAccessContext(prisma, '2', '采购部');

    expect(ctx).toEqual({
      userId: 2n,
      deptName: '采购部',
      scopeType: 'DEPT',
      permissions: new Set(['md:material:view', 'pd:demand:create']),
      supplierId: null,
      canSeeAllDocs: false,
    });
  });

  it('DEPT 角色仅有 rfq:create 时 canSeeAllDocs 为 true 但 scopeType 仍为 DEPT', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(makeUserRow([makeRole('DEPT', ['rfq:create'])]));

    const ctx = await loadAccessContext(prisma, '3', '采购部');

    expect(ctx.scopeType).toBe('DEPT');
    expect(ctx.canSeeAllDocs).toBe(true);
    expect(ctx).toEqual({
      userId: 3n,
      deptName: '采购部',
      scopeType: 'DEPT',
      permissions: new Set(['rfq:create']),
      supplierId: null,
      canSeeAllDocs: true,
    });
  });

  it('跨部门权限 rfq:create 单独存在时即可看全部单据', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(makeUserRow([makeRole('DEPT', ['rfq:create'])]));

    const ctx = await loadAccessContext(prisma, '4', '采购部');

    expect(ctx.canSeeAllDocs).toBe(true);
  });

  it('跨部门权限 ap:task:handle 单独存在时即可看全部单据', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(
      makeUserRow([makeRole('DEPT', ['ap:task:handle'])]),
    );

    const ctx = await loadAccessContext(prisma, '5', '采购部');

    expect(ctx.canSeeAllDocs).toBe(true);
  });

  it('跨部门权限 po:create 单独存在时即可看全部单据', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(makeUserRow([makeRole('DEPT', ['po:create'])]));

    const ctx = await loadAccessContext(prisma, '6', '采购部');

    expect(ctx.canSeeAllDocs).toBe(true);
  });

  it('多角色 DEPT + ALL 时取最宽的 ALL', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(
      makeUserRow([
        makeRole('DEPT', ['md:material:view']),
        makeRole('ALL', ['auth:login']),
      ]),
    );

    const ctx = await loadAccessContext(prisma, '7', '信息部');

    expect(ctx).toEqual({
      userId: 7n,
      deptName: '信息部',
      scopeType: 'ALL',
      permissions: new Set(['md:material:view', 'auth:login']),
      supplierId: null,
      canSeeAllDocs: true,
    });
  });

  it('多角色 SELF + DEPT 时取更宽的 DEPT', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(
      makeUserRow([
        makeRole('SELF', ['auth:login']),
        makeRole('DEPT', ['md:material:view']),
      ]),
    );

    const ctx = await loadAccessContext(prisma, '8', '采购部');

    expect(ctx).toEqual({
      userId: 8n,
      deptName: '采购部',
      scopeType: 'DEPT',
      permissions: new Set(['auth:login', 'md:material:view']),
      supplierId: null,
      canSeeAllDocs: false,
    });
  });

  it('多角色 ALL + DEPT 顺序颠倒时结果仍为 ALL', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(
      makeUserRow([
        makeRole('ALL', ['auth:login']),
        makeRole('DEPT', ['md:material:view']),
      ]),
    );

    const ctx = await loadAccessContext(prisma, '9', '信息部');

    expect(ctx).toEqual({
      userId: 9n,
      deptName: '信息部',
      scopeType: 'ALL',
      permissions: new Set(['auth:login', 'md:material:view']),
      supplierId: null,
      canSeeAllDocs: true,
    });
  });

  it('用户查不到时不抛异常并按 SELF 空权限处理，且查询 where.id 为 BigInt', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(null);

    const ctx = await loadAccessContext(prisma, '5', '仓储部');

    expect(ctx).toEqual({
      userId: 5n,
      deptName: '仓储部',
      scopeType: 'SELF',
      permissions: new Set(),
      supplierId: null,
      canSeeAllDocs: false,
    });
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 5n } }),
    );
    const callArg = findUnique.mock.calls[0]?.[0] as {
      where?: { id?: unknown };
    };
    expect(typeof callArg?.where?.id).toBe('bigint');
  });

  it('两个角色带同一个权限码时权限集合去重', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(
      makeUserRow([
        makeRole('DEPT', ['md:material:view']),
        makeRole('SELF', ['md:material:view']),
      ]),
    );

    const ctx = await loadAccessContext(prisma, '10', '采购部');

    expect(ctx.permissions).toEqual(new Set(['md:material:view']));
    expect(ctx.permissions.size).toBe(1);
  });

  it('传入字符串 userId 时返回的 userId 是 bigint 且数值正确', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(makeUserRow([]));

    const ctx = await loadAccessContext(prisma, '123', '采购部');

    expect(typeof ctx.userId).toBe('bigint');
    expect(ctx.userId).toBe(123n);
    expect(ctx).toEqual({
      userId: 123n,
      deptName: '采购部',
      scopeType: 'SELF',
      permissions: new Set(),
      supplierId: null,
      canSeeAllDocs: false,
    });
  });

  it('无角色的用户按 SELF 与空权限集合处理', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(makeUserRow([]));

    const ctx = await loadAccessContext(prisma, '11', '质检部');

    expect(ctx).toEqual({
      userId: 11n,
      deptName: '质检部',
      scopeType: 'SELF',
      permissions: new Set(),
      supplierId: null,
      canSeeAllDocs: false,
    });
  });

  it('用户绑定了 supplier_id 时 supplierId 返回对应 bigint', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(
      makeUserRow([makeRole('SELF', ['auth:login'])], 5n),
    );

    const ctx = await loadAccessContext(prisma, '13', null);

    expect(typeof ctx.supplierId).toBe('bigint');
    expect(ctx.supplierId).toBe(5n);
    expect(ctx.deptName).toBeNull();
  });

  it('用户未绑定供应商（supplier_id 为 null）时 supplierId 返回 null', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(makeUserRow([makeRole('DEPT')], null));

    const ctx = await loadAccessContext(prisma, '14', '采购部');

    expect(ctx.supplierId).toBeNull();
    expect(ctx).toEqual({
      userId: 14n,
      deptName: '采购部',
      scopeType: 'DEPT',
      permissions: new Set(),
      supplierId: null,
      canSeeAllDocs: false,
    });
  });

  it('permissions 必须是 Set 实例且支持 has 查询', async () => {
    const { prisma, findUnique } = createFakePrisma();
    findUnique.mockResolvedValue(
      makeUserRow([makeRole('DEPT', ['rfq:create', 'md:material:view'])]),
    );

    const ctx = await loadAccessContext(prisma, '12', '采购部');

    expect(ctx.permissions).toBeInstanceOf(Set);
    expect(ctx.permissions.has('rfq:create')).toBe(true);
    expect(ctx.permissions.has('不存在的权限码')).toBe(false);
  });
});

describe('buildDemandScopeWhere / buildRfqScopeWhere / buildOrderScopeWhere 的范围过滤结构', () => {
  it('canSeeAllDocs 为 true 时三个函数都返回 null（表示不过滤）', () => {
    const ctx = makeContext({ scopeType: 'ALL', canSeeAllDocs: true });

    expect(buildDemandScopeWhere(ctx)).toEqual(null);
    expect(buildRfqScopeWhere(ctx)).toEqual(null);
    expect(buildOrderScopeWhere(ctx)).toEqual(null);
  });

  it('需求单范围返回 requester_id 与 dept_name 两条 OR 分支', () => {
    const ctx = makeContext();

    expect(buildDemandScopeWhere(ctx)).toEqual({
      OR: [{ requester_id: 2n }, { dept_name: '采购部' }],
    });
  });

  it('询价单范围返回 created_by 与 purchase_demand.dept_name 两条 OR 分支', () => {
    const ctx = makeContext();

    expect(buildRfqScopeWhere(ctx)).toEqual({
      OR: [
        { created_by: 2n },
        { purchase_demand: { dept_name: '采购部' } },
      ],
    });
  });

  it('订单范围返回 created_by 与 rfq.purchase_demand.dept_name 两条 OR 分支（两层穿透）', () => {
    const ctx = makeContext();

    expect(buildOrderScopeWhere(ctx)).toEqual({
      OR: [
        { created_by: 2n },
        { rfq: { purchase_demand: { dept_name: '采购部' } } },
      ],
    });
  });

  it('deptName 为 null 时三个函数只返回本人分支，不产生部门条件', () => {
    const ctx = makeContext({ deptName: null });

    expect(buildDemandScopeWhere(ctx)).toEqual({
      OR: [{ requester_id: 2n }],
    });
    expect(buildRfqScopeWhere(ctx)).toEqual({
      OR: [{ created_by: 2n }],
    });
    expect(buildOrderScopeWhere(ctx)).toEqual({
      OR: [{ created_by: 2n }],
    });
  });

  it('deptName 为 undefined 时三个函数只返回本人分支，不产生部门条件', () => {
    const ctx = { ...makeContext(), deptName: undefined } as unknown as AccessContext;

    expect(buildDemandScopeWhere(ctx)).toEqual({
      OR: [{ requester_id: 2n }],
    });
    expect(buildRfqScopeWhere(ctx)).toEqual({
      OR: [{ created_by: 2n }],
    });
    expect(buildOrderScopeWhere(ctx)).toEqual({
      OR: [{ created_by: 2n }],
    });
  });

  it('deptName 为空字符串时需求单范围只返回本人分支', () => {
    const ctx = makeContext({ deptName: '' });

    expect(buildDemandScopeWhere(ctx)).toEqual({
      OR: [{ requester_id: 2n }],
    });
  });

  it('deptName 为空字符串时询价单范围只返回本人分支', () => {
    const ctx = makeContext({ deptName: '' });

    expect(buildRfqScopeWhere(ctx)).toEqual({
      OR: [{ created_by: 2n }],
    });
  });

  it('deptName 为空字符串时订单范围只返回本人分支', () => {
    const ctx = makeContext({ deptName: '' });

    expect(buildOrderScopeWhere(ctx)).toEqual({
      OR: [{ created_by: 2n }],
    });
  });

  it('供应商账号的询价单范围只看被邀请且已发布（QUOTING/CLOSED/AWARDED）的单', () => {
    const ctx = makeContext({
      scopeType: 'SELF',
      canSeeAllDocs: false,
      deptName: null,
      supplierId: 2n,
    });

    expect(buildRfqScopeWhere(ctx)).toEqual({
      rfq_supplier: { some: { supplier_id: 2n } },
      status: { in: ['QUOTING', 'CLOSED', 'AWARDED'] },
    });
  });

  it('供应商账号的需求单与订单范围返回显式空集 { id: { lt: 0n } }', () => {
    const ctx = makeContext({
      scopeType: 'SELF',
      canSeeAllDocs: false,
      deptName: null,
      supplierId: 2n,
    });

    expect(buildDemandScopeWhere(ctx)).toEqual({ id: { lt: 0n } });
    expect(buildOrderScopeWhere(ctx)).toEqual({ id: { lt: 0n } });
  });

  it('需求单范围同一 ctx 连续调用返回不同对象引用', () => {
    const ctx = makeContext();
    const first = buildDemandScopeWhere(ctx);
    const second = buildDemandScopeWhere(ctx);

    expect(first).not.toBe(second);
    expect(first).toEqual(second);
  });

  it('询价单范围同一 ctx 连续调用返回不同对象引用', () => {
    const ctx = makeContext();
    const first = buildRfqScopeWhere(ctx);
    const second = buildRfqScopeWhere(ctx);

    expect(first).not.toBe(second);
    expect(first).toEqual(second);
  });

  it('订单范围同一 ctx 连续调用返回不同对象引用', () => {
    const ctx = makeContext();
    const first = buildOrderScopeWhere(ctx);
    const second = buildOrderScopeWhere(ctx);

    expect(first).not.toBe(second);
    expect(first).toEqual(second);
  });
});
