import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { loadEnv } from './config/env.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule);
  configureApp(app, {
    swagger: env.NODE_ENV !== 'production',
    trustProxy: env.TRUST_PROXY,
  });
  app.enableShutdownHooks();
  await app.listen(env.PORT);
}

await bootstrap();
