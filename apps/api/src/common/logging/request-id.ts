import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const HEADER = 'x-request-id';
const SAFE_ID = /^[A-Za-z0-9-]{8,64}$/;
const requestIds = new WeakMap<Request, string>();

/** 요청마다 ID를 부여한다. 프록시가 넘긴 안전한 형식의 ID는 이어서 사용한다. */
export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header(HEADER);
  const id = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
  requestIds.set(req, id);
  res.setHeader(HEADER, id);
  next();
}

export function getRequestId(req: Request): string | undefined {
  return requestIds.get(req);
}
