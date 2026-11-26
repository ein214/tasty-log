import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('loadEnv', () => {
  it('기본값을 채운다', () => {
    const env = loadEnv({ DATABASE_URL: 'postgres://u:p@localhost:5432/db' });
    expect(env).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      DATABASE_URL: 'postgres://u:p@localhost:5432/db',
      DATABASE_SSL: false,
      WEB_ORIGIN: 'http://localhost:3000',
      TRUST_PROXY: 'loopback',
      AUTH_RATE_LIMIT_PER_MINUTE: 30,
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

  it('운영 환경에서는 카카오 키가 모두 필요하다', () => {
    const base = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgres://u:p@localhost:5432/db',
    };
    expect(() => loadEnv({ ...base, KAKAO_REST_API_KEY: 'rest' })).toThrow(
      /KAKAO_CLIENT_SECRET[\s\S]*KAKAO_ADMIN_KEY/,
    );
    const kakao = {
      KAKAO_REST_API_KEY: 'rest',
      KAKAO_CLIENT_SECRET: 'secret',
      KAKAO_ADMIN_KEY: 'admin',
    };
    expect(() => loadEnv({ ...base, ...kakao })).toThrow(/STORAGE_DRIVER/);
    expect(
      loadEnv({ ...base, ...kakao, STORAGE_DRIVER: 's3', S3_BUCKET: 'photos' })
        .KAKAO_ADMIN_KEY,
    ).toBe('admin');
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
