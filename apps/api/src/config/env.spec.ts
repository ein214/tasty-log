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
      DATABASE_URL: 'postgres://u:p@localhost:5432/db',
      DATABASE_SSL: 'true',
      WEB_ORIGIN: 'https://tastylog.example',
      KAKAO_REDIRECT_URI: 'https://tastylog.example/api/v1/auth/kakao/callback',
      KAKAO_REST_API_KEY: 'rest',
      KAKAO_CLIENT_SECRET: 'secret',
      KAKAO_ADMIN_KEY: 'admin',
      STORAGE_DRIVER: 's3',
      S3_BUCKET: 'photos',
    };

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
    ] as const)('%s가 없으면 실패한다', (key) => {
      const { [key]: _omitted, ...rest } = valid;
      expect(() => loadEnv(rest)).toThrow(new RegExp(key));
    });

    it('웹 주소와 카카오 Redirect URI는 https여야 한다', () => {
      expect(() =>
        loadEnv({ ...valid, WEB_ORIGIN: 'http://tastylog.example' }),
      ).toThrow(/WEB_ORIGIN/);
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
