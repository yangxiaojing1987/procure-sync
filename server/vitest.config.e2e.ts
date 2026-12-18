import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';

// 读取 server/.env，注入到测试进程环境变量，让 AppModule 能拿到 DATABASE_URL / JWT_SECRET
const env = loadEnv('', process.cwd(), '');

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env,
    testTimeout: 30000,
    fileParallelism: false,
  },
});
