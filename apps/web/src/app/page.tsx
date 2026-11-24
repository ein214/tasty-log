import { Button } from '@/components/ui/button';

/**
 * Phase 1 초기화용 임시 첫 화면.
 * Home 대시보드(Screen 01)는 Phase 2에서 구현한다 — docs/04-frontend.md
 */
export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <p className="text-5xl" aria-hidden="true">
        🥛
      </p>
      <div className="space-y-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight">
          Tasty Log
        </h1>
        <p className="text-muted-foreground">
          나만의 입맛으로 세상을 평가하다.
        </p>
      </div>
      <div className="w-full rounded-lg border bg-card p-5 text-left shadow-sm">
        <p className="font-medium">아직 평가한 음식이 없어요.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          첫 번째 맛을 기록해볼까요?
        </p>
        <Button className="mt-4 h-11 w-full" disabled>
          새 평가 쓰기 (준비 중)
        </Button>
      </div>
    </main>
  );
}
