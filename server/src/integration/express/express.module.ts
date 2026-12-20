import { Module } from '@nestjs/common';
import { ExpressController } from './express.controller.js';
import { ExpressService } from './express.service.js';
import {
  EXPRESS_PROVIDER,
  type ExpressProvider,
} from './express.types.js';
import { Kuaidi100Provider } from './kuaidi100.provider.js';
import { MockProvider } from './mock.provider.js';

@Module({
  controllers: [ExpressController],
  providers: [
    Kuaidi100Provider,
    MockProvider,
    {
      provide: EXPRESS_PROVIDER,
      inject: [Kuaidi100Provider, MockProvider],
      useFactory: (
        kuaidi100Provider: Kuaidi100Provider,
        mockProvider: MockProvider,
      ): ExpressProvider =>
        process.env.EXPRESS_PROVIDER === 'kuaidi100' &&
        (process.env.KUAIDI100_CUSTOMER ?? '').trim().length > 0 &&
        (process.env.KUAIDI100_KEY ?? '').trim().length > 0
          ? kuaidi100Provider
          : mockProvider,
    },
    ExpressService,
  ],
  exports: [ExpressService],
})
export class ExpressModule {}
