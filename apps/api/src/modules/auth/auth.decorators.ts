import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';

export const IS_PUBLIC = 'tastyLog:isPublic';

/** 로그인 없이 호출할 수 있는 엔드포인트. 기본은 모두 로그인 필요(SessionGuard 전역). */
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC, true);

export interface AuthContext {
  userId: string;
  sessionId: string;
  authenticatedAt: Date;
}

const authContexts = new WeakMap<Request, AuthContext>();

export function setAuthContext(req: Request, auth: AuthContext): void {
  authContexts.set(req, auth);
}

export function getAuthContext(req: Request): AuthContext | undefined {
  return authContexts.get(req);
}

/** SessionGuard가 확인한 현재 사용자·세션 */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthContext => {
    const auth = getAuthContext(ctx.switchToHttp().getRequest<Request>());
    if (!auth) {
      // @Public() 엔드포인트에서 잘못 쓴 경우 — 개발 단계에서 바로 드러나게 한다
      throw new Error(
        'CurrentAuth는 인증이 필요한 엔드포인트에서만 쓸 수 있어요.',
      );
    }
    return auth;
  },
);
