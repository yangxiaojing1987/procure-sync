import { Injectable } from '@nestjs/common';
import {
  EXPRESS_STATE_LABELS,
  type ExpressProvider,
  type ExpressQueryResult,
  type ExpressTrackDto,
} from './express.types.js';

@Injectable()
export class MockProvider implements ExpressProvider {
  readonly name = 'mock' as const;

  async query(input: {
    nu: string;
    com?: string;
    phone?: string;
  }): Promise<ExpressQueryResult> {
    const com = input.com?.trim() || 'yuantong';
    const seed = [...input.nu].reduce(
      (sum, char) => sum + char.charCodeAt(0),
      0,
    );
    const state = seed % 2 === 0 ? 3 : 5;
    const now = Date.now();
    const timeAt = (offsetMs: number) =>
      new Date(now - offsetMs).toISOString();

    const tracks: ExpressTrackDto[] = [
      {
        time: timeAt(3 * 24 * 60 * 60 * 1000),
        context: '【天津市】快件已揽收，揽收员 张师傅，电话 138****1234',
      },
      {
        time: timeAt(2 * 24 * 60 * 60 * 1000),
        context: '【天津市】快件已到达天津转运中心',
      },
      {
        time: timeAt(24 * 60 * 60 * 1000),
        context:
          state === 3
            ? '【北京市】快件正在派送中，派送员 李师傅'
            : '【北京市】快件已到达北京转运中心',
      },
      {
        time: timeAt(2 * 60 * 60 * 1000),
        context:
          state === 3
            ? '【北京市】快件已签收，签收人：前台'
            : '【北京市】快件正在派送中，派送员 李师傅',
      },
    ];

    return {
      nu: input.nu,
      com,
      state,
      stateText: EXPRESS_STATE_LABELS[state] ?? '未知状态',
      tracks,
      provider: 'mock',
      degraded: false,
      latencyMs: 0,
    };
  }
}
