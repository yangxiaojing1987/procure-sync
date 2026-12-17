import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { PermissionGuard } from './permission.guard.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret) {
          throw new Error('JWT_SECRET 未配置，请检查 server/.env');
        }
        return {
          secret,
          signOptions: {
            expiresIn: (process.env.JWT_EXPIRES_IN ?? '8h') as never,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PermissionGuard],
  exports: [JwtModule, PermissionGuard],
})
export class AuthModule {}
