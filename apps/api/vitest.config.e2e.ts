import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // 통합 테스트는 실제 PostgreSQL 테스트 DB를 사용한다 (docs/05-work-plan.md 테스트 계획)
    env: {
      NODE_ENV: 'test',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        'postgres://tastylog:tastylog@localhost:5434/tastylog_test',
    },
    globalSetup: ['./test/global-setup.ts'],
    fileParallelism: false,
  },
});
