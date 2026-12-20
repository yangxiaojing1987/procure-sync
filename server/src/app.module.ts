import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { createObserveModule } from '@nestjs/observe';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { PermissionGuard } from './auth/permission.guard.js';
import { AuditModule } from './audit/audit.module.js';
import { DemandModule } from './demand/demand.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthModule } from './health/health.module.js';
import { MaterialModule } from './material/material.module.js';
import { SupplierModule } from './supplier/supplier.module.js';
import { RfqModule } from './rfq/rfq.module.js';
import { OrderModule } from './order/order.module.js';
import { ExpressModule } from './integration/express/express.module.js';
import { AiModule } from './ai/ai.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'server',
    }),
    // 定时任务调度（询价单截止自动关闭）
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    HealthModule,
    MaterialModule,
    SupplierModule,
    AuditModule,
    DemandModule,
    RfqModule,
    OrderModule,
    ExpressModule,
    AiModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // 全局登录守卫：默认所有接口都需要 Bearer token
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // 全局权限守卫：必须排在登录守卫之后，保证 request.user 已填充
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AppModule {}
