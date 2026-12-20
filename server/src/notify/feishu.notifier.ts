import { createHmac } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { Notifier } from './notifier.interface.js';
import type { DemandNotifyPayload } from './notify.types.js';

interface FeishuMessage {
  msg_type: 'interactive';
  card: {
    config: { wide_screen_mode: boolean };
    header: {
      template: string;
      title: { tag: 'plain_text'; content: string };
    };
    elements: Array<Record<string, unknown>>;
  };
  timestamp?: string;
  sign?: string;
}

const ACTION_META: Record<
  DemandNotifyPayload['action'],
  { template: string; title: string }
> = {
  SUBMITTED: { template: 'blue', title: '需求单待审批' },
  APPROVED: { template: 'green', title: '需求单审批通过' },
  REJECTED: { template: 'red', title: '需求单已驳回' },
};

@Injectable()
export class FeishuNotifier implements Notifier {
  private readonly logger = new Logger(FeishuNotifier.name);

  async notifyDemand(payload: DemandNotifyPayload): Promise<void> {
    const url = (process.env.FEISHU_WEBHOOK_URL ?? '').trim();
    if (!url) {
      this.logger.debug('未配置 FEISHU_WEBHOOK_URL，跳过飞书通知');
      return;
    }

    try {
      const meta = ACTION_META[payload.action];
      const time = payload.occurredAt.toLocaleString('zh-CN', {
        timeZone: 'Asia/Shanghai',
        hour12: false,
      });
      const body: FeishuMessage = {
        msg_type: 'interactive',
        card: {
          config: { wide_screen_mode: true },
          header: {
            template: meta.template,
            title: { tag: 'plain_text', content: meta.title },
          },
          elements: [
            {
              tag: 'div',
              fields: [
                {
                  is_short: true,
                  text: {
                    tag: 'lark_md',
                    content: `**需求单号**\n${payload.demandNo}`,
                  },
                },
                {
                  is_short: true,
                  text: {
                    tag: 'lark_md',
                    content: `**状态**\n${payload.statusText}`,
                  },
                },
                {
                  is_short: false,
                  text: {
                    tag: 'lark_md',
                    content: `**标题**\n${payload.title}`,
                  },
                },
                {
                  is_short: true,
                  text: {
                    tag: 'lark_md',
                    content: `**申请人**\n${payload.requesterName}`,
                  },
                },
                {
                  is_short: true,
                  text: {
                    tag: 'lark_md',
                    content: `**申请部门**\n${payload.deptName}`,
                  },
                },
                {
                  is_short: true,
                  text: {
                    tag: 'lark_md',
                    content: `**合计金额**\n¥${payload.totalAmount}`,
                  },
                },
                {
                  is_short: true,
                  text: {
                    tag: 'lark_md',
                    content: `**操作人**\n${payload.operatorName}`,
                  },
                },
              ],
            },
            { tag: 'hr' },
            {
              tag: 'note',
              elements: [
                {
                  tag: 'plain_text',
                  content: `${time} · 采购协同管理系统 自动通知`,
                },
              ],
            },
          ],
        },
      };

      const secret = (process.env.FEISHU_WEBHOOK_SECRET ?? '').trim();
      if (secret) {
        const timestamp = Math.floor(Date.now() / 1000).toString();
        const key = `${timestamp}\n${secret}`;
        const sign = createHmac('sha256', key).update('').digest('base64');
        body.timestamp = timestamp;
        body.sign = sign;
      }

      const rawTimeout = Number(process.env.FEISHU_WEBHOOK_TIMEOUT_MS);
      const timeoutMs =
        Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : 3000;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        throw new Error(`飞书 webhook 返回 HTTP ${res.status}`);
      }
      const raw = await res.text();
      let code: unknown;
      let msg: unknown;
      try {
        ({ code, msg } = JSON.parse(raw) as { code?: unknown; msg?: unknown });
      } catch {
        this.logger.warn(`飞书返回非 JSON：${raw.slice(0, 200)}`);
        return;
      }
      if (typeof code === 'number' && code !== 0) {
        throw new Error(`飞书 webhook 返回错误：${String(msg ?? '')}`);
      }
    } catch (error) {
      this.logger.warn(
        `飞书通知发送失败（${payload.demandNo}）：${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
