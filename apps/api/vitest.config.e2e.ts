import { defineConfig } from 'vitest/config';

// 통합 테스트는 실제 PostgreSQL 테스트 DB를 사용한다 (docs/05-work-plan.md 테스트 계획).
// globalSetup(마이그레이션)은 테스트 워커 밖에서 실행되므로 test.env가 아닌 process.env에 직접 지정한다.
// 그래야 로컬 .env(개발 DB)를 읽지 않는다.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://tastylog:tastylog@localhost:5434/tastylog_test';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    fileParallelism: false,
  },
});
