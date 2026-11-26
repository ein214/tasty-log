import { SESSION_COOKIE_NAME } from '@tasty-log/shared';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

const API_ORIGIN = process.env.API_ORIGIN ?? 'http://localhost:4000';

/**
 * 서버 컴포넌트에서 API를 조회한다. 세션 쿠키만 전달한다.
 * 401 → 로그인(돌아올 경로 포함), 404 → not-found 화면.
 * 런타임 쿠키를 읽으므로 호출하는 컴포넌트는 <Suspense> 안에 있어야 한다.
 */
export async function serverGet<T>(
  path: string,
  currentPath: string,
): Promise<T> {
  const session = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  if (!session) redirect(loginPath(currentPath));

  const res = await fetch(`${API_ORIGIN}/api/v1${path}`, {
    headers: { cookie: `${SESSION_COOKIE_NAME}=${session}` },
  });
  if (res.status === 401) redirect(loginPath(currentPath));
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`API ${res.status} ${path}`);
  return (await res.json()) as T;
}

function loginPath(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}
