import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { getRequestId } from './request-id.js';

const logger = new Logger('HTTP');

/**
 * 요청 단위 로그: 요청 ID, 메서드, 경로, 상태 코드, 소요 시간만 남긴다.
 * 쿼리스트링·본문·쿠키·헤더는 민감 정보(검색어, 리뷰, 세션)를 포함할 수 있어 기록하지 않는다.
 */
export function requestLoggerMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.log(
      `[${getRequestId(req) ?? '-'}] ${req.method} ${req.originalUrl.split('?')[0]} ${res.statusCode} ${durationMs.toFixed(1)}ms`,
    );
  });
  next();
}
