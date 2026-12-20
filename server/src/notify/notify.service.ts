import { Inject, Injectable, Logger } from '@nestjs/common';
import { NOTIFIER, type Notifier } from './notifier.interface.js';
import type { DemandNotifyPayload } from './notify.types.js';

@Injectable()
export class NotifyService {
  private readonly logger = new Logger(NotifyService.name);

  constructor(@Inject(NOTIFIER) private readonly notifier: Notifier) {}

  demand(payload: DemandNotifyPayload): void {
    this.notifier.notifyDemand(payload).catch((err: unknown) => {
      this.logger.warn(
        `通知发送失败（${payload.demandNo}）：${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    });
  }
}
