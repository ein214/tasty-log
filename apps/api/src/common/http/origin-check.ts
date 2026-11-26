import { HttpStatus } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { AppException } from '../errors/app.exception.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * 상태 변경 요청의 Origin 검증 (CSRF 2차 방어, R-14).
 * 1차 방어는 SameSite=Lax 세션 쿠키다. Origin 헤더가 있는데 웹 앱과 다르면 거부한다.
 * Origin이 없는 요청(서버 간 호출·도구)은 쿠키가 자동 첨부되는 브라우저 요청이 아니므로 통과시킨다.
 */
export function createOriginCheckMiddleware(allowedOrigin: string) {
  const allowed = new URL(allowedOrigin).origin;
  return function originCheck(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): void {
    const origin = req.headers.origin;
    if (
      SAFE_METHODS.has(req.method) ||
      origin === undefined ||
      origin === allowed
    ) {
      next();
      return;
    }
    next(
      new AppException(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN_ORIGIN',
        '허용되지 않은 출처의 요청이에요.',
      ),
    );
  };
}
