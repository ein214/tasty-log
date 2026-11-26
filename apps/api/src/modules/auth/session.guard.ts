import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { parseCookies } from '../../common/http/cookies.js';
import { ENV } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { SESSION_COOKIE } from './auth.constants.js';
import { setSessionCookie } from './auth.cookies.js';
import { IS_PUBLIC, setAuthContext } from './auth.decorators.js';
import { SessionsService } from './sessions.service.js';

/**
 * 전역 가드. @Public()이 아닌 모든 엔드포인트는 유효한 세션이 있어야 한다(기본 거부).
 * 세션이 연장되면 쿠키 만료도 함께 갱신한다.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    const session = await this.sessions.findActive(token);
    if (!session) throw new UnauthorizedException();

    setAuthContext(req, {
      userId: session.userId,
      sessionId: session.id,
      authenticatedAt: session.authenticatedAt,
    });
    if (session.extended && token) {
      setSessionCookie(
        http.getResponse<Response>(),
        this.env,
        token,
        session.expiresAt,
      );
    }
    return true;
  }
}
