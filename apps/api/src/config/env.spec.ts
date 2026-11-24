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
    });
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
