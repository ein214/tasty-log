import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { AppException } from '../errors/app.exception.js';
import { createOriginCheckMiddleware } from './origin-check.js';

function run(method: string, origin?: string): unknown {
  const next = vi.fn();
  const req = { method, headers: origin ? { origin } : {} } as Request;
  createOriginCheckMiddleware('http://localhost:3000/')(
    req,
    {} as Response,
    next,
  );
  expect(next).toHaveBeenCalledTimes(1);
  return next.mock.calls[0]?.[0];
}

describe('originCheck', () => {
  it('안전한 메서드는 Origin과 무관하게 통과', () => {
    expect(run('GET', 'https://evil.com')).toBeUndefined();
  });

  it('같은 Origin·Origin 없음은 통과', () => {
    expect(run('POST', 'http://localhost:3000')).toBeUndefined();
    expect(run('DELETE')).toBeUndefined();
  });

  it.each(['https://evil.com', 'http://localhost:3001', 'null'])(
    '다른 Origin(%s)의 상태 변경 요청은 403',
    (origin) => {
      const error = run('POST', origin);
      expect(error).toBeInstanceOf(AppException);
      expect((error as AppException).getStatus()).toBe(403);
    },
  );
});
