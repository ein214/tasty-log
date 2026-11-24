import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpExceptionFilter } from './common/errors/http-exception.filter.js';
import { requestIdMiddleware } from './common/logging/request-id.js';
import { requestLoggerMiddleware } from './common/logging/request-logger.js';
import { createDataSourceOptions } from './database/data-source.js';
import { HealthModule } from './modules/health/health.module.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...createDataSourceOptions(),
        autoLoadEntities: false,
      }),
    }),
    HealthModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(requestIdMiddleware, requestLoggerMiddleware)
      .forRoutes('*path');
  }
}
