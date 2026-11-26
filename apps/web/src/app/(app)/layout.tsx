import Link from 'next/link';
import { LogoutButton } from '@/features/auth/logout-button';

/** 로그인 후 화면 공통: 상단 바 + 모바일 하단 탭 (BottomNav는 Phase 2에서 랭킹·마이 추가) */
export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-md items-center justify-between px-4">
          <Link href="/" className="font-heading text-lg font-bold">
            🥛 Tasty Log
          </Link>
          <LogoutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-24">
        {children}
      </main>
      <nav
        aria-label="주요 메뉴"
        className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-3 text-sm">
          <Link href="/" className="flex items-center justify-center">
            홈
          </Link>
          <Link
            href="/reviews/new"
            className="flex items-center justify-center font-semibold text-primary"
          >
            ＋ 기록하기
          </Link>
          <Link href="/reviews" className="flex items-center justify-center">
            평가 목록
          </Link>
        </div>
      </nav>
    </div>
  );
}
