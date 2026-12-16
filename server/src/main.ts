import { HttpException, Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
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
      // 参数校验失败也统一成 { code, message, detail }，
      // 否则前端要同时兼容 Nest 默认的 { statusCode, message, error } 两种格式
      exceptionFactory: (errors) => {
        const messages = errors.flatMap((error) =>
          error.constraints ? Object.values(error.constraints) : [],
        );
        return new HttpException(
          {
            code: 'DATA2004',
            message: messages[0] ?? '请求参数不正确',
            detail: errors,
          },
          400,
        );
      },
    }),
  );

  const port = Number(process.env.PORT ?? 3000);

  // 接口文档：按 @ApiTags 分组成折叠块，每个接口可 Try it out 直接请求
  const swaggerConfig = new DocumentBuilder()
    .setTitle('procure-sync · 采购协同管理系统')
    .setDescription(
      '按业务模块分组。每个接口点开可看到中文说明、参数含义与示例值，' +
        '点击 Try it out 可直接调用本地数据库。',
    )
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, {
    // 配合 setGlobalPrefix('api')，最终地址是 /api/docs
    useGlobalPrefix: true,
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: 'list',
      defaultModelsExpandDepth: -1,
      displayRequestDuration: true,
    },
  });

  await app.listen(port);

  Logger.log(`接口已启动：http://localhost:${port}/api`, 'Bootstrap');
  Logger.log(`接口文档：http://localhost:${port}/api/docs`, 'Bootstrap');
}

await bootstrap();