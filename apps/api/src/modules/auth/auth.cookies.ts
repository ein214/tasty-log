import type { CookieOptions, Response } from 'express';
import type { Env } from '../../config/env.js';
import {
  OAUTH_STATE_COOKIE,
  OAUTH_STATE_TTL_MS,
  SESSION_COOKIE,
} from './auth.constants.js';

/** state 쿠키는 콜백 경로에서만 필요하다 */
const OAUTH_STATE_PATH = '/api/v1/auth/kakao';

function baseOptions(env: Pick<Env, 'NODE_ENV'>): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
  };
}

export function setSessionCookie(
  res: Response,
  env: Pick<Env, 'NODE_ENV'>,
  token: string,
  expiresAt: Date,
): void {
  res.cookie(SESSION_COOKIE, token, {
    ...baseOptions(env),
    path: '/',
    maxAge: Math.max(0, expiresAt.getTime() - Date.now()),
  });
}

export function clearSessionCookie(
  res: Response,
  env: Pick<Env, 'NODE_ENV'>,
): void {
  res.clearCookie(SESSION_COOKIE, { ...baseOptions(env), path: '/' });
}

export function setOAuthStateCookie(
  res: Response,
  env: Pick<Env, 'NODE_ENV'>,
  value: string,
): void {
  res.cookie(OAUTH_STATE_COOKIE, value, {
    ...baseOptions(env),
    path: OAUTH_STATE_PATH,
    maxAge: OAUTH_STATE_TTL_MS,
  });
}

export function clearOAuthStateCookie(
  res: Response,
  env: Pick<Env, 'NODE_ENV'>,
): void {
  res.clearCookie(OAUTH_STATE_COOKIE, {
    ...baseOptions(env),
    path: OAUTH_STATE_PATH,
  });
}
