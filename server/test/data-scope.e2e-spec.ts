import { Test, TestingModule } from '@nestjs/testing';
import { HttpException, INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

type Username =
  | 'admin'
  | 'buyer01'
  | 'manager01'
  | 'gm01'
  | 'wh01'
  | 'qc01'
  | 'supplier01';

interface LoginUser {
  id: string;
  username: string;
  displayName: string;
  deptName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  roles: string[];
  permissions: string[];
}

interface DemandItem {
  id: string;
  demandNo: string;
  title: string;
  deptName: string;
  status: string;
  totalAmount: string;
  needDate: string | null;
  requesterId: string;
  requesterName: string;
  createdAt: string;
  itemCount: number;
}

interface DemandListBody {
  items: DemandItem[];
  total: number;
  page: number;
  pageSize: number;
}

interface RfqItem {
  id: string;
  rfqNo: string;
  demandId: string;
  demandNo: string;
  demandTitle: string;
  status: string;
}

interface RfqListBody {
  items: RfqItem[];
  total: number;
  page: number;
  pageSize: number;
}

interface RfqSupplierItem {
  id: string;
  supplierId: string;
  supplierName: string;
  supplierCode: string;
}

interface RfqDetailBody {
  id: string;
  supplierCount: number;
  suppliers: RfqSupplierItem[];
}

interface OrderItem {
  id: string;
  orderNo: string;
  rfqId: string | null;
  rfqNo: string | null;
  demandNo: string | null;
  createdByName: string | null;
}

interface OrderListBody {
  items: OrderItem[];
  total: number;
  page: number;
  pageSize: number;
}

const USERNAMES: Username[] = [
  'admin',
  'buyer01',
  'manager01',
  'gm01',
  'wh01',
  'qc01',
  'supplier01',
];

describe('数据范围（e2e）', () => {
  let app: INestApplication<App> | undefined;
  const tokens = {} as Record<Username, string>;
  const users = {} as Record<Username, LoginUser>;

  function http() {
    if (!app) {
      throw new Error(
        'e2e 初始化失败：请确认 PostgreSQL 已启动、procure_sync 已按 02 文档 seed',
      );
    }
    return request(app.getHttpServer());
  }

  function authHeader(username: Username): string {
    return `Bearer ${tokens[username]}`;
  }

  async function fetchDemandList(
    username: Username,
    query: Record<string, string | number> = {},
  ): Promise<DemandListBody> {
    const res = await http()
      .get('/api/demands')
      .query({ pageSize: 100, ...query })
      .set('Authorization', authHeader(username));
    expect(res.status).toBe(200);
    return res.body as DemandListBody;
  }

  async function fetchRfqList(
    username: Username,
    query: Record<string, string | number> = {},
  ): Promise<RfqListBody> {
    const res = await http()
      .get('/api/rfqs')
      .query({ pageSize: 100, ...query })
      .set('Authorization', authHeader(username));
    expect(res.status).toBe(200);
    return res.body as RfqListBody;
  }

  beforeAll(async () => {
    try {
      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      app = moduleFixture.createNestApplication();
      app.setGlobalPrefix('api');
      // 复制自 main.ts，两处需同步：只复制 whitelist / transform / forbidNonWhitelisted / exceptionFactory
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          transform: true,
          forbidNonWhitelisted: true,
          exceptionFactory: (errors) => {
            const messages = errors.flatMap((error) =>
              error.constraints ? Object.values(error.constraints) : [],
            );
            return new HttpException(
              {
                code: 'DATA2004',
                message: messages[0] ?? '请求参数不正确',
                detail: errors,
              },
              400,
            );
          },
        }),
      );
      await app.init();

      for (const username of USERNAMES) {
        const res = await http()
          .post('/api/auth/login')
          .send({ username, password: '123456' });
        if (res.status !== 200 || !res.body?.token) {
          throw new Error(`登录 ${username} 失败：HTTP ${res.status}`);
        }
        tokens[username] = res.body.token as string;
        users[username] = res.body.user as LoginUser;
      }
    } catch (error) {
      if (app) {
        await app.close().catch(() => undefined);
      }
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(
        `e2e 初始化失败（${reason}）：请确认 PostgreSQL 已启动、procure_sync 已按 02 文档 seed`,
      );
    }
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  it('admin 拉需求列表返回 200 且分页结构与条数自洽', async () => {
    const res = await http()
      .get('/api/demands')
      .set('Authorization', authHeader('admin'));

    expect(res.status).toBe(200);
    const body = res.body as DemandListBody;
    expect(Array.isArray(body.items)).toBe(true);
    expect(body.items.length).toBe(Math.min(body.total, body.pageSize));
    if (body.items.length > 0) {
      expect(body.items[0]).toEqual(
        expect.objectContaining({
          id: expect.any(String),
          demandNo: expect.any(String),
          title: expect.any(String),
          deptName: expect.any(String),
          requesterId: expect.any(String),
          requesterName: expect.any(String),
          itemCount: expect.any(Number),
        }),
      );
    }
  });

  it('buyer01 与 admin 的需求列表 total 相等（采购凭跨部门处理权看全量）', async () => {
    const adminList = await fetchDemandList('admin', { pageSize: 1 });
    const buyerList = await fetchDemandList('buyer01', { pageSize: 1 });

    expect(buyerList.total).toBe(adminList.total);
  });

  it('gm01 与 admin 的需求列表 total 相等（GM 角色 scope_type=ALL）', async () => {
    const adminList = await fetchDemandList('admin', { pageSize: 1 });
    const gmList = await fetchDemandList('gm01', { pageSize: 1 });

    expect(gmList.total).toBe(adminList.total);
  });

  it('wh01 拉需求列表时每条都归属仓储部或本人且总数小于 admin', async () => {
    const adminList = await fetchDemandList('admin', { pageSize: 1 });
    const whList = await fetchDemandList('wh01');
    const wh01Id = users.wh01.id;

    for (const item of whList.items) {
      expect(
        item.requesterId === wh01Id || item.deptName === '仓储部',
      ).toBe(true);
    }
    expect(whList.total).toBeLessThan(adminList.total);
  });

  it('qc01 拉需求列表时每条都归属质检部或本人且总数小于 admin', async () => {
    const adminList = await fetchDemandList('admin', { pageSize: 1 });
    const qcList = await fetchDemandList('qc01');
    const qc01Id = users.qc01.id;

    for (const item of qcList.items) {
      expect(
        item.requesterId === qc01Id || item.deptName === '质检部',
      ).toBe(true);
    }
    expect(qcList.total).toBeLessThan(adminList.total);
  });

  it('wh01 打开一条不属于仓储部也不属于自己的需求单详情返回 404 DATA3001', async () => {
    const adminList = await fetchDemandList('admin');
    const wh01Id = users.wh01.id;
    const target = adminList.items.find(
      (item) => item.deptName !== '仓储部' && item.requesterId !== wh01Id,
    );
    if (!target) {
      expect.fail(
        '演示数据不满足前置条件：admin 列表里找不到 deptName 不是「仓储部」的需求单，请先按 02 文档重新 seed',
      );
    }

    const res = await http()
      .get(`/api/demands/${target.id}`)
      .set('Authorization', authHeader('wh01'));

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('DATA3001');
  });

  it('wh01 打开自己那张需求单详情返回 200', async () => {
    const adminList = await fetchDemandList('admin');
    const wh01Id = users.wh01.id;
    const own = adminList.items.find((item) => item.requesterId === wh01Id);
    if (!own) {
      expect.fail(
        '演示数据不满足前置条件：admin 列表里找不到 wh01 创建的需求单，请先按 02 文档重新 seed',
      );
    }

    const res = await http()
      .get(`/api/demands/${own.id}`)
      .set('Authorization', authHeader('wh01'));

    expect(res.status).toBe(200);
  });

  it('buyer01 打开同一张范围外需求单详情返回 200', async () => {
    const adminList = await fetchDemandList('admin');
    const wh01Id = users.wh01.id;
    const target = adminList.items.find(
      (item) => item.deptName !== '仓储部' && item.requesterId !== wh01Id,
    );
    if (!target) {
      expect.fail(
        '演示数据不满足前置条件：admin 列表里找不到 deptName 不是「仓储部」的需求单，请先按 02 文档重新 seed',
      );
    }

    const res = await http()
      .get(`/api/demands/${target.id}`)
      .set('Authorization', authHeader('buyer01'));

    expect(res.status).toBe(200);
  });

  /**
   * 询价列表 DTO 只有 demandId，没有 createdBy，「本人创建」分支无法逐条断言；
   * 改用 qc01（质检部自己需求单开出的询价单）只验「所属需求单部门」这一支。
   * 不为了凑断言去改 DTO 或造数据。
   */
  it('qc01 的询价列表非空且每条所属需求单部门为质检部', async () => {
    const adminDemands = await fetchDemandList('admin');
    const demandDeptMap = new Map(
      adminDemands.items.map((item) => [item.id, item.deptName]),
    );

    const rfqRes = await http()
      .get('/api/rfqs')
      .query({ pageSize: 100 })
      .set('Authorization', authHeader('qc01'));
    expect(rfqRes.status).toBe(200);
    const rfqBody = rfqRes.body as RfqListBody;
    expect(Array.isArray(rfqBody.items)).toBe(true);
    expect(rfqBody.items.length).toBeGreaterThan(0);
    for (const rfq of rfqBody.items) {
      expect(demandDeptMap.get(rfq.demandId)).toBe('质检部');
    }
  });

  it('buyer01 的订单列表非空且每条来源需求单部门为采购部', async () => {
    const adminDemands = await fetchDemandList('admin');
    const demandDeptMap = new Map(
      adminDemands.items.map((item) => [item.id, item.deptName]),
    );

    const orderRes = await http()
      .get('/api/orders')
      .query({ pageSize: 100 })
      .set('Authorization', authHeader('buyer01'));
    expect(orderRes.status).toBe(200);
    const orderBody = orderRes.body as OrderListBody;
    expect(Array.isArray(orderBody.items)).toBe(true);
    expect(orderBody.items.length).toBeGreaterThan(0);
    for (const order of orderBody.items) {
      // rfqId 为 null 的无来源订单（如 DD3001）跳过穿透校验
      if (order.rfqId === null) continue;

      const rfqDetailRes = await http()
        .get(`/api/rfqs/${order.rfqId}`)
        .set('Authorization', authHeader('admin'));
      expect(rfqDetailRes.status).toBe(200);
      const demandId = rfqDetailRes.body.demandId as string;
      expect(demandDeptMap.get(demandId)).toBe('采购部');
    }
  });

  it('wh01 的询价单与订单 total 均小于 admin（证明确实被数据范围过滤）', async () => {
    for (const path of ['/api/rfqs', '/api/orders']) {
      const adminRes = await http()
        .get(path)
        .query({ pageSize: 1 })
        .set('Authorization', authHeader('admin'));
      const whRes = await http()
        .get(path)
        .query({ pageSize: 1 })
        .set('Authorization', authHeader('wh01'));

      expect(adminRes.status).toBe(200);
      expect(whRes.status).toBe(200);
      expect(whRes.body.total).toBeLessThan(adminRes.body.total);
    }
  });

  it('关键字筛选与数据范围是 AND 关系', async () => {
    const adminRes = await http()
      .get('/api/demands')
      .query({ keyword: '采购', pageSize: 100 })
      .set('Authorization', authHeader('admin'));
    const whRes = await http()
      .get('/api/demands')
      .query({ keyword: '采购', pageSize: 100 })
      .set('Authorization', authHeader('wh01'));

    expect(adminRes.status).toBe(200);
    expect(whRes.status).toBe(200);
    const adminBody = adminRes.body as DemandListBody;
    const whBody = whRes.body as DemandListBody;

    expect(adminBody.total).toBeGreaterThan(0);
    expect(adminBody.total).toBeGreaterThanOrEqual(whBody.total);
    const wh01Id = users.wh01.id;
    for (const item of whBody.items) {
      expect(
        item.requesterId === wh01Id || item.deptName === '仓储部',
      ).toBe(true);
    }
  });

  it('wh01 调 POST /api/demands 因缺少 pd:demand:create 被守卫拦成 403 DATA1004', async () => {
    const res = await http()
      .post('/api/demands')
      .set('Authorization', authHeader('wh01'))
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DATA1004');
  });

  it('不带 token 调需求列表返回 401 DATA1001', async () => {
    const res = await http().get('/api/demands');

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('DATA1001');
  });

  /**
   * 供应商侧数据范围（supplier01 绑定 SUP-002）：
   * - 只看到被邀请且已发布（QUOTING/CLOSED/AWARDED）的询价单；
   * - 看不到需求单、订单、比价矩阵；报价列表只能看到自己的报价。
   * 当前库里 SUP-002 被 6 张询价单全部邀请，没有「未受邀」的反例；
   * submitQuote 未受邀返回 404 DATA4001 的分支暂无自动化用例，仅靠代码审查覆盖；
   * 本文件不造数据、不硬编码任何 id。
   */
  it('supplier01 的询价列表非空且是 admin 列表的子集', async () => {
    const adminList = await fetchRfqList('admin');
    const supplierList = await fetchRfqList('supplier01');
    const adminIds = new Set(adminList.items.map((item) => item.id));

    expect(supplierList.total).toBeGreaterThan(0);
    expect(supplierList.items.length).toBeGreaterThan(0);
    for (const item of supplierList.items) {
      expect(adminIds.has(item.id)).toBe(true);
    }
  });

  it('supplier01 打开自己列表里第一张询价单详情返回 200', async () => {
    const supplierList = await fetchRfqList('supplier01');
    const first = supplierList.items[0];
    if (!first) {
      expect.fail(
        '演示数据不满足前置条件：supplier01 列表为空，请先按 02 文档重新 seed',
      );
    }

    const res = await http()
      .get(`/api/rfqs/${first.id}`)
      .set('Authorization', authHeader('supplier01'));

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(first.id);
  });

  it('supplier01 请求自己询价单的比价矩阵因缺少 rfq:compare 被守卫拦成 403 DATA1004', async () => {
    const supplierList = await fetchRfqList('supplier01');
    const first = supplierList.items[0];
    if (!first) {
      expect.fail(
        '演示数据不满足前置条件：supplier01 列表为空，请先按 02 文档重新 seed',
      );
    }

    const res = await http()
      .get(`/api/rfqs/${first.id}/compare`)
      .set('Authorization', authHeader('supplier01'));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DATA1004');
  });

  it('supplier01 请求任意需求单详情返回 404 DATA3001', async () => {
    const adminDemands = await fetchDemandList('admin', { pageSize: 1 });
    const target = adminDemands.items[0];
    if (!target) {
      expect.fail(
        '演示数据不满足前置条件：admin 列表里找不到需求单，请先按 02 文档重新 seed',
      );
    }

    const res = await http()
      .get(`/api/demands/${target.id}`)
      .set('Authorization', authHeader('supplier01'));

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('DATA3001');
  });

  it('supplier01 在报价列表里只能看到自己的报价', async () => {
    const supplierList = await fetchRfqList('supplier01');
    const first = supplierList.items[0];
    if (!first) {
      expect.fail(
        '演示数据不满足前置条件：supplier01 列表为空，请先按 02 文档重新 seed',
      );
    }
    const supplierId = users.supplier01.supplierId;
    expect(supplierId).not.toBeNull();

    const supplierRes = await http()
      .get(`/api/rfqs/${first.id}/quotes`)
      .set('Authorization', authHeader('supplier01'));
    expect(supplierRes.status).toBe(200);
    const supplierItems = supplierRes.body.items as Array<{
      supplierId: string;
    }>;
    expect(Array.isArray(supplierItems)).toBe(true);
    expect(supplierItems.length).toBeGreaterThan(0);
    for (const item of supplierItems) {
      expect(item.supplierId).toBe(supplierId);
    }

    const adminRes = await http()
      .get(`/api/rfqs/${first.id}/quotes`)
      .set('Authorization', authHeader('admin'));
    expect(adminRes.status).toBe(200);
    const adminItems = adminRes.body.items as Array<{ supplierId: string }>;
    expect(adminItems.length).toBeGreaterThanOrEqual(supplierItems.length);
  });

  it('supplier01 的询价单详情只保留自己的受邀信息，admin 仍看到完整名单', async () => {
    const supplierList = await fetchRfqList('supplier01');
    const first = supplierList.items[0];
    if (!first) {
      expect.fail(
        '演示数据不满足前置条件：supplier01 列表为空，请先按 02 文档重新 seed',
      );
    }
    const supplierId = users.supplier01.supplierId;
    expect(supplierId).not.toBeNull();

    const supplierRes = await http()
      .get(`/api/rfqs/${first.id}`)
      .set('Authorization', authHeader('supplier01'));
    expect(supplierRes.status).toBe(200);
    const supplierDetail = supplierRes.body as RfqDetailBody;
    expect(Array.isArray(supplierDetail.suppliers)).toBe(true);
    expect(supplierDetail.suppliers).toHaveLength(1);
    expect(supplierDetail.suppliers[0].supplierId).toBe(supplierId);
    expect(supplierDetail.supplierCount).toBe(1);

    const adminRes = await http()
      .get(`/api/rfqs/${first.id}`)
      .set('Authorization', authHeader('admin'));
    expect(adminRes.status).toBe(200);
    const adminDetail = adminRes.body as RfqDetailBody;
    expect(Array.isArray(adminDetail.suppliers)).toBe(true);
    expect(adminDetail.suppliers.length).toBeGreaterThan(1);
  });

  it('supplier01 请求供应商列表因缺少 md:supplier:view 被守卫拦成 403 DATA1004', async () => {
    const res = await http()
      .get('/api/suppliers')
      .set('Authorization', authHeader('supplier01'));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DATA1004');
  });

  it('supplier01 请求审计日志因缺少 sys:audit:view 被守卫拦成 403 DATA1004', async () => {
    const res = await http()
      .get('/api/audit-logs')
      .set('Authorization', authHeader('supplier01'));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DATA1004');
  });

  it('wh01 请求审计日志因缺少 sys:audit:view 被守卫拦成 403 DATA1004', async () => {
    const res = await http()
      .get('/api/audit-logs')
      .set('Authorization', authHeader('wh01'));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DATA1004');
  });

  it('manager01 请求自己列表第一张询价单的比价矩阵返回 200 且含 suppliers 数组', async () => {
    const rfqList = await fetchRfqList('manager01');
    const first = rfqList.items[0];
    if (!first) {
      expect.fail(
        '演示数据不满足前置条件：manager01 列表为空，请先按 02 文档重新 seed',
      );
    }

    const res = await http()
      .get(`/api/rfqs/${first.id}/compare`)
      .set('Authorization', authHeader('manager01'));

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.suppliers)).toBe(true);
  });

  it('buyer01 调 PUT /api/materials/:id 因缺少 md:material:create 被守卫拦成 403 DATA1004', async () => {
    const res = await http()
      .put('/api/materials/999999')
      .set('Authorization', authHeader('buyer01'))
      .send({ spec: 'x' });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DATA1004');
  });

  it('buyer01 调 DELETE /api/materials/:id 因缺少 md:material:create 被守卫拦成 403 DATA1004', async () => {
    const res = await http()
      .delete('/api/materials/999999')
      .set('Authorization', authHeader('buyer01'));

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DATA1004');
  });

  it('admin 调 PUT /api/materials/:id 通过守卫，物料不存在返回 404 DATA2005', async () => {
    const res = await http()
      .put('/api/materials/999999')
      .set('Authorization', authHeader('admin'))
      .send({ spec: 'x' });

    expect(res.status).toBe(404);
    expect(res.body.code).toBe('DATA2005');
  });

  it('wh01 调 PATCH /api/suppliers/:id/status 因缺少 md:supplier:status 被守卫拦成 403 DATA1004', async () => {
    const res = await http()
      .patch('/api/suppliers/999999/status')
      .set('Authorization', authHeader('wh01'))
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DATA1004');
  });

  it('buyer01 调 PATCH /api/suppliers/:id/status 因缺少 md:supplier:status 被守卫拦成 403 DATA1004', async () => {
    const res = await http()
      .patch('/api/suppliers/999999/status')
      .set('Authorization', authHeader('buyer01'))
      .send({});

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('DATA1004');
  });
});
