import type { ApiErrorBody } from './api-types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: { field?: string; message: string }[] = [],
  ) {
    super(message);
  }
}

/**
 * 브라우저에서 같은 출처의 /api/v1 을 호출한다(Next가 API로 프록시).
 * 401이면 로그인으로 보내고, 실패는 API의 한국어 메시지를 담은 ApiError로 던진다.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const isJson = typeof init.body === 'string';
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      ...init,
      headers: isJson
        ? { 'Content-Type': 'application/json', ...init.headers }
        : init.headers,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '인터넷 연결을 확인해주세요.');
  }

  if (res.status === 401) {
    // 전체 새로고침으로 화면 상태를 버리고 로그인으로 간다
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요해요.');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    throw new ApiError(
      res.status,
      body?.error.code ?? 'ERROR',
      body?.error.message ??
        '일시적인 오류가 발생했어요. 잠시 후 다시 시도해주세요.',
      body?.error.details,
    );
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
