import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ExpressQueryDto } from './dto/express-query.dto.js';
import {
  EXPRESS_PROVIDER,
  EXPRESS_STATE_LABELS,
  type ExpressProvider,
  type ExpressQueryResult,
} from './express.types.js';

@Injectable()
export class ExpressService {
  private readonly logger = new Logger(ExpressService.name);

  constructor(
    @Inject(EXPRESS_PROVIDER) private readonly provider: ExpressProvider,
  ) {}

  async query(dto: ExpressQueryDto): Promise<ExpressQueryResult> {
    const startedAt = Date.now();
    const com = dto.com?.trim() || 'yuantong';

    try {
      const result = await this.provider.query({
        nu: dto.nu,
        com,
        phone: dto.phone,
      });
      return {
        ...result,
        nu: result.nu || dto.nu,
        com: result.com || com,
        degraded: false,
        stateText:
          result.state === null
            ? '未知状态'
            : (EXPRESS_STATE_LABELS[result.state] ?? '未知状态'),
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      const reason = this.resolveReason(error);
      this.logger.warn(
        `物流查询降级 nu=${dto.nu} provider=${this.provider.name} reason=${reason}`,
      );
      return {
        nu: dto.nu,
        com: dto.com?.trim() || 'yuantong',
        state: null,
        stateText: '查询失败',
        tracks: [],
        provider: this.provider.name,
        degraded: true,
        reason,
        latencyMs: Date.now() - startedAt,
      };
    }
  }

  private resolveReason(error: unknown): string {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 'no_key'
    ) {
      return 'no_key';
    }
    if (typeof error === 'object' && error !== null && 'name' in error) {
      const name = (error as { name?: unknown }).name;
      if (name === 'AbortError' || name === 'TimeoutError') {
        return 'timeout';
      }
    }
    return 'upstream_error';
  }
}
