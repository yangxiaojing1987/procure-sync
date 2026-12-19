import { Test, TestingModule } from '@nestjs/testing';
import { HttpException, INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';

interface DraftItem {
  materialId: string | null;
  materialName: string;
  spec: string | null;
  quantity: number | null;
  unit: string | null;
}

interface DraftBody {
  degraded: boolean;
  reason?: string;
  title?: string;
  needDateHint?: string;
  remark?: string;
  items: DraftItem[];
}

describe('AI 一句话填单（e2e）', () => {
  let app: INestApplication<App> | undefined;
  let adminToken = '';

  function http() {
    if (!app) {
      throw new Error(
        'e2e 初始化失败：请确认 PostgreSQL 已启动、procure_sync 已按 02 文档 seed',
      );
    }
    return request(app.getHttpServer());
  }

  beforeAll(async () => {
    try {
      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      app = moduleFixture.createNestApplication();
      app.setGlobalPrefix('api');
      // 与 data-scope.e2e-spec.ts 同步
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

      const res = await http()
        .post('/api/auth/login')
        .send({ username: 'admin', password: '123456' });
      if (res.status !== 200 || !res.body?.token) {
        throw new Error(`登录 admin 失败：HTTP ${res.status}`);
      }
      adminToken = res.body.token as string;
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

  it('AI 关闭时返回降级草稿', async () => {
    const originalAiEnabled = process.env.AI_ENABLED;
    process.env.AI_ENABLED = 'false';
    try {
      const res = await http()
        .post('/api/ai/demand-draft')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ text: '买 5 台 27 寸显示器' });

      expect(res.status).toBe(200);
      const body = res.body as DraftBody;
      expect(body.degraded).toBe(true);
      expect(body.reason).toBe('disabled');
      expect(Array.isArray(body.items)).toBe(true);
      expect(body.items.length).toBeGreaterThan(0);
      expect(typeof body.title).toBe('string');
      expect((body.title ?? '').length).toBeGreaterThan(0);

      for (const item of body.items) {
        expect(typeof item.materialName).toBe('string');
        expect(item.materialName.length).toBeGreaterThan(0);
        expect(
          item.quantity === null || typeof item.quantity === 'number',
        ).toBe(true);
        expect(item.unit === null || typeof item.unit === 'string').toBe(true);
      }
    } finally {
      if (originalAiEnabled === undefined) {
        delete process.env.AI_ENABLED;
      } else {
        process.env.AI_ENABLED = originalAiEnabled;
      }
    }
  });

  it('空文本返回 400 DATA2004', async () => {
    const res = await http()
      .post('/api/ai/demand-draft')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ text: '   ' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('DATA2004');
  });

  it('超长文本返回 400 DATA2004', async () => {
    const res = await http()
      .post('/api/ai/demand-draft')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ text: '字'.repeat(501) });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('DATA2004');
  });

  it('无 token 返回 401 DATA1001', async () => {
    const res = await http()
      .post('/api/ai/demand-draft')
      .send({ text: '买 1 台显示器' });

    expect(res.status).toBe(401);
    expect(res.body.code).toBe('DATA1001');
  });
});
