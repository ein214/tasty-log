import {
  Inject,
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
import { createOriginCheckMiddleware } from './common/http/origin-check.js';
import { ConfigModule, ENV } from './config/config.module.js';
import type { Env } from './config/env.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CategoriesModule } from './modules/categories/categories.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ProductsModule } from './modules/products/products.module.js';
import { TastingLogsModule } from './modules/tasting-logs/tasting-logs.module.js';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...createDataSourceOptions(),
        autoLoadEntities: false,
      }),
    }),
    AuthModule,
    CategoriesModule,
    ProductsModule,
    TastingLogsModule,
    HealthModule,
  ],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule implements NestModule {
  constructor(@Inject(ENV) private readonly env: Env) {}

  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(
        requestIdMiddleware,
        requestLoggerMiddleware,
        createOriginCheckMiddleware(this.env.WEB_ORIGIN),
      )
      .forRoutes('*path');
  }
}
