import { DataSource } from 'typeorm';
import { createDataSourceOptions } from '../../src/database/data-source.js';

/** 사용자 데이터 테이블. 참조 데이터(categories, attribute_definitions, achievements)는 유지한다. */
const USER_DATA_TABLES = [
  'users',
  'auth_identities',
  'sessions',
  'products',
  'tasting_logs',
  'tasting_attribute_values',
  'photos',
  'user_achievements',
  'article_drafts',
  'article_draft_sources',
  'article_generation_requests',
];

export async function createTestDataSource(): Promise<DataSource> {
  const dataSource = new DataSource({
    ...createDataSourceOptions(),
    logging: ['error'],
  });
  return dataSource.initialize();
}

/**
 * 테스트 간 격리: 트랜잭션 롤백 대신 TRUNCATE를 쓴다.
 * (서비스 내부 트랜잭션과 충돌하지 않도록 — docs/05-work-plan.md 테스트 계획)
 */
export async function resetUserData(dataSource: DataSource): Promise<void> {
  await dataSource.query(
    `TRUNCATE ${USER_DATA_TABLES.join(', ')} RESTART IDENTITY CASCADE`,
  );
}
