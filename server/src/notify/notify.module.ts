import { Module } from '@nestjs/common';
import { ConsoleNotifier } from './console.notifier.js';
import { FeishuNotifier } from './feishu.notifier.js';
import { NOTIFIER, type Notifier } from './notifier.interface.js';
import { NotifyService } from './notify.service.js';

@Module({
  providers: [
    ConsoleNotifier,
    FeishuNotifier,
    {
      provide: NOTIFIER,
      inject: [ConsoleNotifier, FeishuNotifier],
      useFactory: (
        consoleNotifier: ConsoleNotifier,
        feishuNotifier: FeishuNotifier,
      ): Notifier =>
        process.env.NOTIFY_CHANNEL === 'feishu' &&
        (process.env.FEISHU_WEBHOOK_URL ?? '').trim().length > 0
          ? feishuNotifier
          : consoleNotifier,
    },
    NotifyService,
  ],
  exports: [NotifyService],
})
export class NotifyModule {}
