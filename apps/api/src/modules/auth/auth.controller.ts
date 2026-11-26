import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { parseCookies } from '../../common/http/cookies.js';
import { ENV } from '../../config/config.module.js';
import type { Env } from '../../config/env.js';
import { OAUTH_STATE_COOKIE, SESSION_COOKIE } from './auth.constants.js';
import {
  clearOAuthStateCookie,
  clearSessionCookie,
  setOAuthStateCookie,
  setSessionCookie,
} from './auth.cookies.js';
import { type AuthContext, CurrentAuth, Public } from './auth.decorators.js';
import { AuthService } from './auth.service.js';
import { KAKAO_CLIENT, type KakaoClient } from './kakao/kakao.client.js';
import {
  createOAuthState,
  parseOAuthState,
  serializeOAuthState,
  stateMatches,
} from './oauth-state.js';
import { SessionsService } from './sessions.service.js';

export interface MeResponse {
  user: { id: string; nickname: string; createdAt: string };
}

type LoginError = 'kakao_failed' | 'kakao_unavailable';

/** 카카오 에러 코드만 로그에 남긴다 (설명 문구 등 외부 입력은 남기지 않음) */
function safeCode(value: unknown): string {
  return typeof value === 'string' && /^[a-z_]{1,40}$/.test(value)
    ? value
    : 'unknown';
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    @Inject(KAKAO_CLIENT) private readonly kakao: KakaoClient,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Get('kakao')
  @ApiOperation({
    summary: '카카오 로그인 시작 (302 → 카카오)',
    description:
      'next: 로그인 후 이동할 앱 내부 경로. reauth=true: 카카오 재로그인 강제(탈퇴 전 재인증).',
  })
  startKakao(
    @Query('next') next: unknown,
    @Query('reauth') reauth: unknown,
    @Res() res: Response,
  ): void {
    const oauth = createOAuthState(next);
    let authorizeUrl: string;
    try {
      authorizeUrl = this.kakao.buildAuthorizeUrl({
        state: oauth.state,
        reauth: reauth === 'true',
      });
    } catch (error) {
      this.logger.error(
        `카카오 로그인 시작 실패: ${error instanceof Error ? error.message : String(error)}`,
      );
      this.redirectToLogin(res, 'kakao_unavailable', oauth.next);
      return;
    }
    setOAuthStateCookie(res, this.env, serializeOAuthState(oauth));
    res.redirect(HttpStatus.FOUND, authorizeUrl);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Get('kakao/callback')
  @ApiOperation({ summary: '카카오 로그인 콜백 (세션 발급 후 302 → 웹)' })
  async kakaoCallback(
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') kakaoError: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const cookies = parseCookies(req.headers.cookie);
    const saved = parseOAuthState(cookies[OAUTH_STATE_COOKIE]);
    clearOAuthStateCookie(res, this.env);

    const fail = (reason: string): void => {
      this.logger.warn(`카카오 로그인 실패: ${reason}`);
      this.redirectToLogin(res, 'kakao_failed', saved?.next ?? '/');
    };

    // state 검증이 가장 먼저다. 우리가 시작하지 않은 콜백은 code·error와 무관하게 거부한다.
    if (!saved || !stateMatches(saved.state, state)) {
      fail('state_mismatch');
      return;
    }
    if (kakaoError !== undefined) {
      fail(`kakao_error:${safeCode(kakaoError)}`);
      return;
    }
    if (typeof code !== 'string' || code.length === 0 || code.length > 512) {
      fail('missing_code');
      return;
    }

    let userId: string;
    try {
      const profile = await this.kakao.fetchProfile(code);
      userId = await this.auth.signInWithKakao(profile);
    } catch (error) {
      fail(error instanceof Error ? error.message : 'unknown');
      return;
    }

    // 이전 세션이 있으면 폐기하고 새로 발급한다 (세션 고정 방지)
    await this.sessions.revoke(cookies[SESSION_COOKIE]);
    const session = await this.sessions.create(userId);
    setSessionCookie(res, this.env, session.token, session.expiresAt);
    res.redirect(HttpStatus.FOUND, this.webUrl(saved.next));
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth()
  @ApiOperation({ summary: '로그아웃 (현재 세션 폐기)' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.sessions.revoke(
      parseCookies(req.headers.cookie)[SESSION_COOKIE],
    );
    clearSessionCookie(res, this.env);
  }

  @Get('me')
  @ApiCookieAuth()
  @ApiOperation({ summary: '현재 사용자' })
  async me(@CurrentAuth() auth: AuthContext): Promise<MeResponse> {
    const user = await this.auth.getUser(auth.userId);
    if (!user) throw new UnauthorizedException();
    return {
      user: {
        id: user.id,
        nickname: user.nickname,
        createdAt: user.createdAt.toISOString(),
      },
    };
  }

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth()
  @ApiOperation({
    summary: '회원 탈퇴',
    description:
      '최근 10분 안에 카카오 로그인을 거쳐야 한다. 아니면 401 REAUTH_REQUIRED → /auth/kakao?reauth=true&next=... 로 재인증.',
  })
  async deleteMe(
    @CurrentAuth() auth: AuthContext,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.deleteAccount(auth);
    clearSessionCookie(res, this.env);
  }

  private webUrl(path: string): string {
    return new URL(path, this.env.WEB_ORIGIN).toString();
  }

  private redirectToLogin(
    res: Response,
    error: LoginError,
    next: string,
  ): void {
    const params = new URLSearchParams({ error });
    if (next !== '/') params.set('next', next);
    res.redirect(HttpStatus.FOUND, this.webUrl(`/login?${params.toString()}`));
  }
}
