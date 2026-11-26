import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ENV } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { PhotosModule } from '../photos/photos.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { HttpKakaoClient } from './kakao/http-kakao.client.js';
import { KAKAO_CLIENT } from './kakao/kakao.client.js';
import { SessionGuard } from './session.guard.js';
import { SessionsService } from './sessions.service.js';

@Module({
  imports: [
    PhotosModule,
    // 로그인 엔드포인트에만 @UseGuards(ThrottlerGuard)로 적용한다 (IP 기준, 메모리 저장)
    ThrottlerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        throttlers: [{ ttl: 60_000, limit: env.AUTH_RATE_LIMIT_PER_MINUTE }],
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionsService,
    {
      provide: KAKAO_CLIENT,
      inject: [ENV],
      useFactory: (env: Env) => new HttpKakaoClient(env),
    },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [SessionsService],
})
export class AuthModule {}
