import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const API_PREFIX = 'api/v1';

/** main.ts와 e2e 테스트가 동일한 전역 설정을 쓰도록 분리한다. */
export function configureApp(
  app: INestApplication,
  options: { swagger: boolean },
): void {
  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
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
