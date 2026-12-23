import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class RfqDeadlineTask {
  private readonly logger = new Logger(RfqDeadlineTask.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * 关闭已过报价截止时间的询价单。
   * 用一条 UPDATE ... RETURNING 而不是先查再改：多实例并发时，后到的那次
   * WHERE 会重新判定，拿到 0 行，不会重复写审计。
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async closeExpiredRfqs(): Promise<void> {
    const closed = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: bigint; demand_id: bigint }[]>`
        update rfq
           set status = 'CLOSED',
               updated_at = now()
         where status = 'QUOTING'
           and deadline < now()
        returning id, demand_id
      `;

      for (const row of rows) {
        await tx.audit_log.create({
          data: {
            biz_type: 'rfq',
            biz_id: row.id,
            action: 'STATUS_CHANGE',
            operator_id: null,
            operator_name: '系统',
            before_data: { status: 'QUOTING' },
            after_data: {
              status: 'CLOSED',
              reason: '报价截止时间已过，系统自动关闭',
            },
            prev_hash: null,
            hash: null,
          },
        });
        const affected = await tx.$executeRaw`
          update purchase_demand
             set status = 'APPROVED', updated_at = now()
           where id = ${row.demand_id} and status = 'IN_RFQ'
        `;
        if (affected === 1) {
          await tx.audit_log.create({
            data: {
              biz_type: 'demand',
              biz_id: row.demand_id,
              action: 'STATUS_CHANGE',
              operator_id: null,
              operator_name: '系统',
              before_data: { status: 'IN_RFQ' },
              after_data: {
                status: 'APPROVED',
                reason: '报价截止未定标，退回重新询价',
              },
              prev_hash: null,
              hash: null,
            },
          });
        }
      }

      return rows.length;
    });

    if (closed > 0) {
      this.logger.log(`自动关闭了 ${closed} 张已过报价截止时间的询价单`);
    }
  }
}
