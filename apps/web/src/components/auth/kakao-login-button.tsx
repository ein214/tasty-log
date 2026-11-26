import { cn } from 'cn';

/**
 * 카카오 로그인 버튼. 카카오 디자인 가이드의 컨테이너 색(#FEE500)·라벨 색(85% 검정)을 따른다.
 * API 리다이렉트로 이어지므로 next/link가 아닌 일반 <a>를 쓴다(프리페치·클라이언트 라우팅 방지).
 */
export function KakaoLoginButton({
  href,
  className,
}: {
  /** 없으면 같은 모양의 비활성 자리표시(검색 파라미터를 읽기 전 next 유실 방지) */
  href?: string;
  className?: string;
}) {
  const classes = cn(
    'flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FEE500] text-[15px] font-semibold text-black/85 transition-colors outline-none hover:bg-[#F5DC00] focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-px',
    className,
  );
  const content = (
    <>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-[18px] fill-black"
      >
        <path d="M12 3.5c-5.25 0-9.5 3.33-9.5 7.44 0 2.62 1.73 4.92 4.35 6.25l-.98 3.6c-.09.32.27.57.55.39l4.3-2.85c.42.04.84.06 1.28.06 5.25 0 9.5-3.33 9.5-7.45S17.25 3.5 12 3.5Z" />
      </svg>
      카카오로 시작하기
    </>
  );

  if (!href) {
    return (
      <span aria-disabled="true" className={cn(classes, 'opacity-70')}>
        {content}
      </span>
    );
  }
  return (
    <a href={href} className={classes}>
      {content}
    </a>
  );
}
