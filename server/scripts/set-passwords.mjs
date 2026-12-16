import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import pg from 'pg';

// 支持直接 `node scripts/set-passwords.mjs` 运行，也支持 --env-file=.env
if (!process.env.DATABASE_URL) {
  const envPath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../.env',
  );
  if (existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL 未配置，请检查 server/.env');
  process.exit(1);
}

const USERNAMES = [
  'admin',
  'buyer01',
  'manager01',
  'gm01',
  'wh01',
  'qc01',
];
const PASSWORD = '123456';
const BCRYPT_COST = 10;

const client = new pg.Client({ connectionString });
await client.connect();

try {
  const hash = await bcrypt.hash(PASSWORD, BCRYPT_COST);
  let updated = 0;

  for (const username of USERNAMES) {
    const result = await client.query(
      `update sys_user set password_hash = $1 where username = $2 and deleted_at is null`,
      [hash, username],
    );
    updated += result.rowCount ?? 0;
    if (!result.rowCount) {
      console.warn(`未找到用户 ${username}，已跳过`);
    }
  }

  console.log(
    `已更新 ${updated} 个用户的密码为 ${PASSWORD}（bcrypt cost ${BCRYPT_COST}）`,
  );
} finally {
  await client.end();
}
