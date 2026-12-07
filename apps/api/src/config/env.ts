import { existsSync } from 'node:fs';
import { z } from 'zod';

const optionalSecret = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined));

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    /** 관리형 PostgreSQL의 TLS 연결. 운영에서는 생략할 수 없다(실수로 평문 연결 방지). */
    DATABASE_SSL: z
      .enum(['true', 'false'])
      .optional()
      .transform((value) => (value ? value === 'true' : undefined)),
    /** 웹 앱 origin. 로그인 후 리다이렉트 대상이자 상태 변경 요청의 허용 Origin (R-14) */
    WEB_ORIGIN: z.url().default('http://localhost:3000'),
    /**
     * Express trust proxy 설정. rate limit이 프록시 IP가 아닌 실제 클라이언트 IP를 보도록 한다.
     * 기본값은 같은 머신의 Next.js 프록시(loopback)만 신뢰한다.
     */
    TRUST_PROXY: z.string().trim().min(1).default('loopback'),
    /** IP당 분당 허용 횟수: 로그인 시작·콜백, 평가 작성, 사진 업로드 각각 (docs/03-api.md) */
    RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(30),
    /** 카카오 로그인 (D-03). 개발·테스트에서는 비워둘 수 있다. */
    KAKAO_REST_API_KEY: optionalSecret,
    KAKAO_CLIENT_SECRET: optionalSecret,
    /** 탈퇴 시 카카오 연결 끊기용 (D-04) */
    KAKAO_ADMIN_KEY: optionalSecret,
    /** 사진 저장소 (D-06). local: 개발용 폴더, s3: S3 호환(AWS·R2·MinIO). 운영은 s3 필수 */
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    STORAGE_LOCAL_ROOT: z.string().trim().min(1).default('.storage'),
    S3_BUCKET: optionalSecret,
    /** AWS S3면 비우고, R2·MinIO는 엔드포인트 주소 */
    S3_ENDPOINT: z.url().optional(),
    S3_REGION: z.string().trim().min(1).default('auto'),
    /** MinIO는 true */
    S3_FORCE_PATH_STYLE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    KAKAO_REDIRECT_URI: z
      .url()
      .default('http://localhost:3000/api/v1/auth/kakao/callback'),
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_DRIVER === 's3' && !env.S3_BUCKET) {
      ctx.addIssue({
        code: 'custom',
        path: ['S3_BUCKET'],
        message: 'STORAGE_DRIVER=s3이면 필수예요.',
      });
    }
    if (env.NODE_ENV !== 'production') return;
    if (env.STORAGE_DRIVER !== 's3') {
      ctx.addIssue({
        code: 'custom',
        path: ['STORAGE_DRIVER'],
        message:
          '운영 환경에서는 s3여야 해요 (컨테이너 디스크는 배포 때 지워짐).',
      });
    }
    if (env.DATABASE_SSL === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_SSL'],
        message: '운영 환경에서는 true 또는 false로 정해야 해요.',
      });
    }
    // 기본값(localhost)이 남으면 로그인 후 이동·Origin 검증·카카오 콜백이 모두 틀린 주소를 본다.
    for (const key of ['WEB_ORIGIN', 'KAKAO_REDIRECT_URI'] as const) {
      if (!env[key].startsWith('https://')) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: '운영 환경에서는 https 주소여야 해요.',
        });
      }
    }
    for (const key of [
      'KAKAO_REST_API_KEY',
      'KAKAO_CLIENT_SECRET',
      'KAKAO_ADMIN_KEY',
    ] as const) {
      if (!env[key]) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: '운영 환경에서는 필수예요.',
        });
      }
    }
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
