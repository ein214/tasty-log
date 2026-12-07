import 'reflect-metadata';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { loadEnv } from '../config/env.js';
import { entities } from './entities.js';
import { migrations } from './migrations/index.js';

/**
 * 앱(TypeOrmModule)과 TypeORM CLI(마이그레이션)가 함께 쓰는 연결 설정.
 * 스키마는 마이그레이션으로만 변경한다(synchronize 사용 금지).
 */
export function createDataSourceOptions(): DataSourceOptions {
  const env = loadEnv();
  return {
    type: 'postgres',
    url: env.DATABASE_URL,
    // URL에 sslmode가 있으면 pg가 이 값보다 URL을 우선한다. 운영 조합은 env.ts가 검사한다.
    ssl: env.DATABASE_SSL ? { rejectUnauthorized: true } : false,
    entities,
    migrations,
    // 확장은 마이그레이션에서만 설치한다. UUID는 PG13+ 내장 gen_random_uuid()를 쓴다.
    installExtensions: false,
    uuidExtension: 'pgcrypto',
    synchronize: false,
    migrationsRun: false,
    logging:
      env.NODE_ENV === 'development'
        ? ['error', 'warn', 'migration']
        : ['error'],
  };
}

export default new DataSource(createDataSourceOptions());
