import type { Metadata } from 'next';
import { Suspense } from 'react';
import { KakaoLoginButton } from '@/components/auth/kakao-login-button';
import { kakaoLoginHref, loginErrorMessage } from '@/lib/auth';

export const metadata: Metadata = {
  title: '시작하기',
};

/** 가입·로그인 통합 화면. 카카오 로그인만 제공한다 (D-03, docs/04-frontend.md) */
export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-24 pb-12">
      <div className="flex flex-1 flex-col items-center text-center">
        <p className="text-6xl" aria-hidden="true">
          🥛
        </p>
        <h1 className="mt-6 font-heading text-3xl font-bold tracking-tight">
          Tasty Log
        </h1>
        <p className="mt-2 text-muted-foreground">
          나만의 입맛으로 세상을 평가하다.
        </p>
      </div>

      <div className="space-y-4">
        <Suspense fallback={<KakaoLoginButton />}>
          <LoginActions searchParams={searchParams} />
        </Suspense>
        <p className="text-center text-xs leading-relaxed text-muted-foreground">
          처음이면 자동으로 가입돼요. 비밀번호는 만들지 않아요.
          <br />
          카카오에서는 회원번호와 닉네임(선택)만 받아요.
        </p>
      </div>
    </main>
  );
}

async function LoginActions({
  searchParams,
}: {
  searchParams: PageProps<'/login'>['searchParams'];
}) {
  const { error, next } = await searchParams;
  const message = loginErrorMessage(error);

  return (
    <>
      {message ? (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 px-4 py-3 text-center text-sm text-destructive"
        >
          {message}
        </p>
      ) : null}
      <KakaoLoginButton href={kakaoLoginHref(next)} />
    </>
  );
}
