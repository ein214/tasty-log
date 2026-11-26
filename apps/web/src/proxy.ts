import { SESSION_COOKIE_NAME, SESSION_TTL_DAYS } from '@tasty-log/shared';
import { type NextRequest, NextResponse } from 'next/server';

/**
 * 로그인이 필요한 화면 앞단 (docs/04-frontend.md §1).
 * - 세션 쿠키가 없으면 /login?next= 로 보낸다. 실제 유효성은 API가 판단한다.
 * - 있으면 브라우저 쿠키 만료를 30일 뒤로 다시 맞춘다. 서버 컴포넌트의 API 조회는
 *   Set-Cookie를 브라우저에 전달하지 못하므로, 화면을 보는 동안 쿠키가 먼저 만료되지 않게 한다.
 */
export function proxy(request: NextRequest) {
  const session = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!session) {
    const { pathname, search } = request.nextUrl;
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname + search);
    return NextResponse.redirect(login);
  }

  const response = NextResponse.next();
  response.cookies.set(SESSION_COOKIE_NAME, session, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60,
  });
  return response;
}

export const config = {
  // 로그인 화면, API 프록시, Next 내부 경로(정적 파일·HMR), 공개 파일은 제외
  matcher: [
    '/((?!login|api|_next/|favicon\\.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico|txt)$).*)',
  ],
};
