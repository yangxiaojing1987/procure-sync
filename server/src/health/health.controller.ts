import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check() {
    const startedAt = Date.now();

    const rows = await this.prisma.$queryRaw<
      { db: string; version: string; tables: bigint }[]
    >`
      select
        current_database() as db,
        split_part(version(), ',', 1) as version,
        (
          select count(*)
          from information_schema.tables
          where table_schema = 'public'
            and table_type = 'BASE TABLE'
        ) as tables
    `;

    const row = rows[0];

    return {
      status: 'ok',
      db: {
        name: row?.db,
        version: row?.version,
        tables: Number(row?.tables ?? 0),
      },
      latencyMs: Date.now() - startedAt,
      time: new Date().toISOString(),
    };
  }
}