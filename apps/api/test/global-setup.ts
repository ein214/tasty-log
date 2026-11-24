import { DataSource } from 'typeorm';
import { createDataSourceOptions } from '../src/database/data-source.js';

/** e2e 실행 전에 테스트 DB를 최신 스키마로 맞춘다. */
export default async function setup(): Promise<void> {
  const dataSource = new DataSource({
    ...createDataSourceOptions(),
    logging: ['error'],
  });
  await dataSource.initialize();
  try {
    await dataSource.runMigrations({ transaction: 'each' });
  } finally {
    await dataSource.destroy();
  }
}
