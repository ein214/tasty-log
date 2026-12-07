import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('loadEnv', () => {
  it('기본값을 채운다', () => {
    const env = loadEnv({ DATABASE_URL: 'postgres://u:p@localhost:5432/db' });
    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      DATABASE_URL: 'postgres://u:p@localhost:5432/db',
      DATABASE_SSL: undefined,
      WEB_ORIGIN: 'http://localhost:3000',
      TRUST_PROXY: 'loopback',
      RATE_LIMIT_PER_MINUTE: 30,
      STORAGE_DRIVER: 'local',
      STORAGE_LOCAL_ROOT: '.storage',
      S3_BUCKET: undefined,
      S3_ENDPOINT: undefined,
      S3_REGION: 'auto',
      AWS_ACCESS_KEY_ID: undefined,
      AWS_SECRET_ACCESS_KEY: undefined,
      S3_FORCE_PATH_STYLE: false,
      KAKAO_REST_API_KEY: undefined,
      KAKAO_CLIENT_SECRET: undefined,
      KAKAO_ADMIN_KEY: undefined,
      KAKAO_REDIRECT_URI: 'http://localhost:3000/api/v1/auth/kakao/callback',
    });
  });

  describe('운영 환경', () => {
    const valid = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://u:p@db.example:5432/db?sslmode=verify-full',
      DATABASE_SSL: 'true',
      WEB_ORIGIN: 'https://tastylog.example',
      KAKAO_REDIRECT_URI: 'https://tastylog.example/api/v1/auth/kakao/callback',
      KAKAO_REST_API_KEY: 'rest',
      KAKAO_CLIENT_SECRET: 'secret',
      KAKAO_ADMIN_KEY: 'admin',
      STORAGE_DRIVER: 's3',
      S3_BUCKET: 'photos',
      S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
      AWS_ACCESS_KEY_ID: 'key',
      AWS_SECRET_ACCESS_KEY: 'secret',
    };

    /** 검증 실패 메시지에서 해당 변수 줄만 모은다 (다른 변수 메시지와 섞이지 않게) */
    function issuesFor(key: string, source: NodeJS.ProcessEnv): string[] {
      try {
        loadEnv(source);
        return [];
      } catch (error) {
        return (error as Error).message
          .split('\n')
          .filter((line) => line.startsWith(`  - ${key}: `));
      }
    }

    it('필수 값이 모두 있으면 통과한다', () => {
      const env = loadEnv(valid);
      expect(env.DATABASE_SSL).toBe(true);
      expect(env.KAKAO_ADMIN_KEY).toBe('admin');
    });

    it('DATABASE_SSL=false는 명시하면 허용한다', () => {
      expect(loadEnv({ ...valid, DATABASE_SSL: 'false' }).DATABASE_SSL).toBe(
        false,
      );
    });

    it.each([
      'DATABASE_SSL',
      'WEB_ORIGIN',
      'KAKAO_REDIRECT_URI',
      'KAKAO_REST_API_KEY',
      'KAKAO_CLIENT_SECRET',
      'KAKAO_ADMIN_KEY',
      'STORAGE_DRIVER',
      'S3_BUCKET',
      'S3_ENDPOINT',
      'AWS_ACCESS_KEY_ID',
      'AWS_SECRET_ACCESS_KEY',
    ] as const)('%s가 없으면 실패한다', (key) => {
      const { [key]: _omitted, ...rest } = valid;
      expect(issuesFor(key, rest)).not.toEqual([]);
    });

    describe('DATABASE_URL의 sslmode', () => {
      it.each([
        'sslmode=disable',
        'sslmode=allow',
        'sslmode=prefer',
        'sslmode=no-verify',
        'ssl=0',
        'uselibpqcompat=true&sslmode=require',
      ])('DATABASE_SSL=true와 %s는 함께 쓸 수 없다', (query) => {
        const url = `postgres://u:p@db.example:5432/db?${query}`;
        expect(
          issuesFor('DATABASE_URL', { ...valid, DATABASE_URL: url }),
        ).toHaveLength(1);
      });

      it.each(['', '?sslmode=require', '?sslmode=verify-full'])(
        '인증서를 검증하는 설정(%s)은 허용한다',
        (query) => {
          const url = `postgres://u:p@db.example:5432/db${query}`;
          expect(loadEnv({ ...valid, DATABASE_URL: url }).DATABASE_URL).toBe(
            url,
          );
        },
      );
    });

    describe('웹 주소와 카카오 Redirect URI', () => {
      it.each(['WEB_ORIGIN', 'KAKAO_REDIRECT_URI'] as const)(
        '%s가 http면 실패한다',
        (key) => {
          const source = {
            ...valid,
            [key]: valid[key].replace('https:', 'http:'),
          };
          expect(issuesFor(key, source)).toContain(
            `  - ${key}: 운영 환경에서는 https 주소여야 해요.`,
          );
        },
      );

      it.each([
        ['WEB_ORIGIN', 'https://localhost:3000'],
        ['WEB_ORIGIN', 'https://127.0.0.1'],
        ['KAKAO_REDIRECT_URI', 'https://localhost/api/v1/auth/kakao/callback'],
      ] as const)('%s가 localhost(%s)면 실패한다', (key, value) => {
        expect(issuesFor(key, { ...valid, [key]: value })).toContain(
          `  - ${key}: 운영 환경에서는 localhost 주소를 쓸 수 없어요.`,
        );
      });

      it.each([
        'https://other.example/api/v1/auth/kakao/callback',
        'https://tastylog.example/auth/kakao/callback',
      ])('콜백이 WEB_ORIGIN의 /api 경로와 다르면 실패한다(%s)', (value) => {
        expect(
          issuesFor('KAKAO_REDIRECT_URI', {
            ...valid,
            KAKAO_REDIRECT_URI: value,
          }),
        ).toHaveLength(1);
      });

      it('대문자 HTTPS도 https로 인정한다', () => {
        expect(() =>
          loadEnv({
            ...valid,
            WEB_ORIGIN: 'HTTPS://tastylog.example',
            KAKAO_REDIRECT_URI:
              'HTTPS://TASTYLOG.example/api/v1/auth/kakao/callback',
          }),
        ).not.toThrow();
      });
    });

    describe('S3', () => {
      it('S3_ENDPOINT가 http면 실패한다', () => {
        expect(
          issuesFor('S3_ENDPOINT', {
            ...valid,
            S3_ENDPOINT: 'http://account.r2.cloudflarestorage.com',
          }),
        ).toHaveLength(1);
      });

      it('AWS S3는 리전을 정하면 엔드포인트를 비워도 된다', () => {
        const { S3_ENDPOINT: _omitted, ...rest } = valid;
        expect(
          loadEnv({ ...rest, S3_REGION: 'ap-northeast-2' }).S3_ENDPOINT,
        ).toBeUndefined();
      });

      it('빈 문자열 키는 없는 것으로 본다', () => {
        expect(
          issuesFor('AWS_SECRET_ACCESS_KEY', {
            ...valid,
            AWS_SECRET_ACCESS_KEY: ' ',
          }),
        ).toHaveLength(1);
      });
    });
  });

  it('S3 저장소는 버킷이 필요하다', () => {
    expect(() =>
      loadEnv({
        DATABASE_URL: 'postgres://u:p@localhost:5432/db',
        STORAGE_DRIVER: 's3',
      }),
    ).toThrow(/S3_BUCKET/);
  });

  it('빈 문자열 키는 미설정으로 취급한다', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgres://u:p@localhost:5432/db',
      KAKAO_REST_API_KEY: '  ',
    });
    expect(env.KAKAO_REST_API_KEY).toBeUndefined();
  });

  it('DATABASE_URL이 없으면 실패한다', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });

  it('PostgreSQL이 아닌 URL은 거부한다', () => {
    expect(() => loadEnv({ DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });
});
