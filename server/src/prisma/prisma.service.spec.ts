import { PrismaService } from './prisma.service.js';

describe('PrismaService', () => {
  it('未配置 DATABASE_URL 时构造 PrismaService 应抛错并提示检查 .env', () => {
    const original = process.env.DATABASE_URL;
    try {
      delete process.env.DATABASE_URL;
      expect(() => new PrismaService()).toThrow(/DATABASE_URL 未配置/);
    } finally {
      if (original === undefined) {
        delete process.env.DATABASE_URL;
      } else {
        process.env.DATABASE_URL = original;
      }
    }
  });
});
