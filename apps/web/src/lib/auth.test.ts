import { describe, expect, it } from 'vitest';
import { kakaoLoginHref, loginErrorMessage } from './auth';

describe('kakaoLoginHref', () => {
  it('next가 없으면 기본 주소', () => {
    expect(kakaoLoginHref(undefined)).toBe('/api/v1/auth/kakao');
    expect(kakaoLoginHref('/')).toBe('/api/v1/auth/kakao');
  });

  it('내부 경로 next를 인코딩해 붙인다', () => {
    expect(kakaoLoginHref('/reviews/new?step=2')).toBe(
      '/api/v1/auth/kakao?next=%2Freviews%2Fnew%3Fstep%3D2',
    );
  });

  it('외부·배열 next는 버린다', () => {
    expect(kakaoLoginHref('https://evil.com')).toBe('/api/v1/auth/kakao');
    expect(kakaoLoginHref(['/a', '/b'])).toBe('/api/v1/auth/kakao');
  });

  it('재인증 요청', () => {
    expect(kakaoLoginHref('/my/settings', { reauth: true })).toBe(
      '/api/v1/auth/kakao?next=%2Fmy%2Fsettings&reauth=true',
    );
  });
});

describe('loginErrorMessage', () => {
  it('알려진 코드는 한국어 안내', () => {
    expect(loginErrorMessage('kakao_failed')).toContain('다시 시도');
    expect(loginErrorMessage('kakao_unavailable')).toContain(
      '사용할 수 없어요',
    );
  });

  it.each([undefined, '', 'toString', '__proto__', ['kakao_failed']])(
    '모르는 값 %j 는 null',
    (code) => {
      expect(loginErrorMessage(code)).toBeNull();
    },
  );
});
