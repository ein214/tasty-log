import { existsSync } from 'node:fs';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** 운영 환경에서 TLS 연결을 요구하는 관리형 PostgreSQL 대응 */
  DATABASE_SSL: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/**
 * 환경변수를 검증해 반환한다. 누락·형식 오류가 있으면 기동을 즉시 중단한다.
 * 로컬 개발 편의를 위해 작업 디렉터리의 .env 파일이 있으면 먼저 읽는다
 * (이미 설정된 환경변수는 덮어쓰지 않는다).
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  if (cached && source === process.env) return cached;
  if (source === process.env && existsSync('.env')) process.loadEnvFile('.env');

  const result = envSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`환경변수 검증 실패:\n${issues}`);
  }
  if (source === process.env) cached = result.data;
  return result.data;
}
