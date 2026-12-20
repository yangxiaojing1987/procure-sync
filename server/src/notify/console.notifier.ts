import { Injectable, Logger } from '@nestjs/common';
import type { Notifier } from './notifier.interface.js';
import type { DemandNotifyPayload } from './notify.types.js';

@Injectable()
export class ConsoleNotifier implements Notifier {
  private readonly logger = new Logger(ConsoleNotifier.name);

  async notifyDemand(payload: DemandNotifyPayload): Promise<void> {
    this.logger.log(
      `[通知] 需求单 ${payload.demandNo} ${payload.statusText} | 申请人：${payload.requesterName} | 金额：¥${payload.totalAmount}`,
    );
  }
}
