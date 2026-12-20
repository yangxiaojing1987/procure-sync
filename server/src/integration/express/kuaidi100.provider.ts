import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  EXPRESS_STATE_LABELS,
  type ExpressProvider,
  type ExpressQueryResult,
  type ExpressTrackDto,
} from './express.types.js';

interface KuaidiResponse {
  status?: unknown;
  result?: unknown;
  returnCode?: unknown;
  message?: unknown;
  state?: unknown;
  data?: unknown;
}

@Injectable()
export class Kuaidi100Provider implements ExpressProvider {
  readonly name = 'kuaidi100' as const;

  async query(input: {
    nu: string;
    com?: string;
    phone?: string;
  }): Promise<ExpressQueryResult> {
    const customer = (process.env.KUAIDI100_CUSTOMER ?? '').trim();
    const key = (process.env.KUAIDI100_KEY ?? '').trim();
    if (!customer || !key) {
      const error = new Error(
        '未配置 KUAIDI100_CUSTOMER 或 KUAIDI100_KEY',
      ) as Error & { code?: string };
      error.code = 'no_key';
      throw error;
    }

    const com = input.com?.trim() || 'yuantong';
    const paramObject: { com: string; num: string; phone?: string } = {
      com,
      num: input.nu,
    };
    if (input.phone) paramObject.phone = input.phone;
    const param = JSON.stringify(paramObject);
    const sign = createHash('md5')
      .update(param + key + customer)
      .digest('hex')
      .toUpperCase();

    const body = new URLSearchParams({
      customer,
      param,
      sign,
    });

    const rawTimeout = Number(process.env.EXPRESS_TIMEOUT_MS);
    const timeoutMs =
      Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : 5000;

    const res = await fetch('https://poll.kuaidi100.com/poll/query.do', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'procure-sync/1.0',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`快递100返回 HTTP ${res.status}`);
    }

    const payload = (await res.json()) as KuaidiResponse;
    if (payload.status !== undefined && payload.status !== '200') {
      throw new Error(`快递100返回错误：${String(payload.message ?? '')}`);
    }
    if (payload.result === false) {
      throw new Error(
        `快递100返回错误：returnCode=${String(payload.returnCode ?? '')}，message=${String(payload.message ?? '')}`,
      );
    }

    const stateNum =
      payload.state === undefined ||
      payload.state === null ||
      payload.state === ''
        ? null
        : Number(payload.state);
    const state =
      stateNum === null || Number.isNaN(stateNum) ? null : stateNum;

    const rawData = Array.isArray(payload.data) ? payload.data : [];
    const tracks: ExpressTrackDto[] = rawData.map((item) => {
      const record =
        typeof item === 'object' && item !== null
          ? (item as { time?: unknown; context?: unknown })
          : {};
      return {
        time:
          typeof record.time === 'string'
            ? record.time
            : String(record.time ?? ''),
        context:
          typeof record.context === 'string'
            ? record.context
            : String(record.context ?? ''),
      };
    });

    return {
      nu: input.nu,
      com,
      state,
      stateText:
        state === null
          ? '未知状态'
          : (EXPRESS_STATE_LABELS[state] ?? '未知状态'),
      tracks,
      provider: 'kuaidi100',
      degraded: false,
      latencyMs: 0,
    };
  }
}
