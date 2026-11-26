import { Global, Module } from '@nestjs/common';
import { loadEnv } from './env.js';

/** 검증된 환경변수 주입 토큰. 테스트에서는 overrideProvider로 바꿀 수 있다. */
export const ENV = Symbol('ENV');

@Global()
@Module({
  providers: [{ provide: ENV, useFactory: () => loadEnv() }],
  exports: [ENV],
})
export class ConfigModule {}
