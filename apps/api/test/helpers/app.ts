import type { INestApplication } from '@nestjs/common';
import { InMemoryDisk, STORAGE_MODULE_OPTIONS } from '@nestjs/storage';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { ENV } from '../../src/config/config.module.js';
import { type Env, loadEnv } from '../../src/config/env.js';
import { KAKAO_CLIENT } from '../../src/modules/auth/kakao/kakao.client.js';
import { FakeKakaoClient } from './fake-kakao.js';

export const TEST_WEB_ORIGIN = 'http://localhost:3000';

export interface TestApp {
  app: INestApplication<App>;
  kakao: FakeKakaoClient;
  /** 사진 저장소 대신 쓰는 메모리 디스크 */
  photosDisk: InMemoryDisk;
}

/**
 * 통합 테스트용 앱. 카카오는 가짜, 사진 저장소는 메모리 디스크로 바꾸고, 로컬 .env 값과 무관하게
 * 웹 origin·rate limit을 고정한다.
 */
export async function createTestApp(
  options: { env?: Partial<Env>; realKakao?: boolean } = {},
): Promise<TestApp> {
  const kakao = new FakeKakaoClient();
  const env: Env = {
    ...loadEnv(),
    WEB_ORIGIN: TEST_WEB_ORIGIN,
    AUTH_RATE_LIMIT_PER_MINUTE: 1000,
    ...options.env,
  };

  const photosDisk = new InMemoryDisk();
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue(env)
    .overrideProvider(STORAGE_MODULE_OPTIONS)
    .useValue({ disks: { photos: photosDisk } });
  if (!options.realKakao) {
    builder = builder.overrideProvider(KAKAO_CLIENT).useValue(kakao);
  }
  const moduleRef = await builder.compile();

  const app = moduleRef.createNestApplication<INestApplication<App>>({
    logger: ['error'],
  });
  configureApp(app, { swagger: false, trustProxy: env.TRUST_PROXY });
  await app.init();
  return { app, kakao, photosDisk };
}
