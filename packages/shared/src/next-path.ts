const MAX_LENGTH = 512;

/**
 * 로그인 후 이동할 경로를 앱 내부 경로로 제한한다 (오픈 리다이렉트 방지, R-19).
 * `/`로 시작하고 `//`·`/\` 로 시작하지 않으며 제어문자·백슬래시가 없는 경로만 허용한다.
 * 그 외는 모두 `/`.
 */
export function sanitizeNextPath(input: unknown): string {
  if (typeof input !== 'string') return '/';
  if (input.length === 0 || input.length > MAX_LENGTH) return '/';
  if (!input.startsWith('/')) return '/';
  if (input.startsWith('//')) return '/';
  // 브라우저는 백슬래시를 슬래시로 바꿔 해석한다 (`/\evil.com` → `//evil.com`)
  if (input.includes('\\')) return '/';
  // 탭·개행 등은 URL 파싱 시 제거되어 `//`가 만들어질 수 있다
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return '/';
  }
  return input;
}
