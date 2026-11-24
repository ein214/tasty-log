import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 스키마에서 사용할 PostgreSQL 확장.
 * - citext: 대소문자 무관 이메일 유니크
 * - pg_trgm: 제품명·브랜드 부분 검색 인덱스
 * gen_random_uuid()는 PostgreSQL 13+ 기본 내장이라 pgcrypto가 필요 없다.
 */
export class EnableExtensions1764000000000 implements MigrationInterface {
  name = 'EnableExtensions1764000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS citext');
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP EXTENSION IF EXISTS pg_trgm');
    await queryRunner.query('DROP EXTENSION IF EXISTS citext');
  }
}
