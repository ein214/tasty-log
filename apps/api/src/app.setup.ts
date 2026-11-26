import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { validationExceptionFactory } from './common/validation/validation-exception.js';

export const API_PREFIX = 'api/v1';

/** main.ts와 e2e 테스트가 동일한 전역 설정을 쓰도록 분리한다. */
export function configureApp(
  app: INestApplication,
  options: { swagger: boolean; trustProxy: string },
): void {
  app.setGlobalPrefix(API_PREFIX);
  // rate limit이 실제 클라이언트 IP를 보도록 (TRUST_PROXY, 기본 loopback = 로컬 Next.js 프록시)
  (
    app.getHttpAdapter().getInstance() as {
      set(key: string, value: unknown): void;
    }
  ).set('trust proxy', parseTrustProxy(options.trustProxy));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: validationExceptionFactory,
    }),
  );

  if (options.swagger) {
    const config = new DocumentBuilder()
      .setTitle('Tasty Log API')
      .setDescription('개인 미식 평론가 서비스 Tasty Log REST API')
      .setVersion('1.0')
      .addCookieAuth('tl_session')
      .build();
    SwaggerModule.setup('api/docs', app, () =>
      SwaggerModule.createDocument(app, config),
    );
  }
}

/** 'true'/'false'/숫자(홉 수)/그 외(서브넷·이름 목록)를 Express 설정값으로 바꾼다 */
export function parseTrustProxy(value: string): boolean | number | string {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}
