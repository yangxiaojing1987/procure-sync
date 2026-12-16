import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';

declare global {
  interface BigInt {
    toJSON(): string;
  }
}

// Prisma 的主键是 BigInt，原生 JSON.stringify 会抛 TypeError，这里统一转字符串
BigInt.prototype.toJSON = function (this: bigint) {
  return this.toString();
};

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  app.setGlobalPrefix('api');
  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port);

  Logger.log(`接口已启动：http://localhost:${port}/api`, 'Bootstrap');
}

await bootstrap();