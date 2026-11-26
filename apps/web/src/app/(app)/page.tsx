import Link from 'next/link';
import { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import type { Page, TastingLog } from '@/lib/api-types';
import { serverGet } from '@/lib/server-api';
import { ReviewCard } from '@/features/reviews/review-card';

/** Home (Screen 01) 최소판: 최근 평가 3개. 통계·레벨·업적은 Phase 2·3 */
export default function HomePage() {
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-xl font-bold">최근 평가</h1>
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">불러오는 중…</p>}
      >
        <RecentReviews />
      </Suspense>
    </div>
  );
}

async function RecentReviews() {
  const { items, total } = await serverGet<Page<TastingLog>>(
    '/tasting-logs?pageSize=3',
    '/',
  );
  if (total === 0) {
    return (
      <div className="rounded-xl border bg-card p-6 text-center">
        <p className="text-4xl" aria-hidden="true">
          🥛
        </p>
        <p className="mt-3 font-medium">아직 평가한 음식이 없어요.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          첫 번째 맛을 기록해볼까요?
        </p>
        <Button asChild className="mt-4 h-11 w-full">
          <Link href="/reviews/new">첫 평가 쓰기</Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      <ul className="space-y-2">
        {items.map((log) => (
          <li key={log.id}>
            <ReviewCard log={log} />
          </li>
        ))}
      </ul>
      {total > items.length && (
        <Link
          href="/reviews"
          className="block text-center text-sm text-primary"
        >
          전체 {total}개 보기
        </Link>
      )}
    </>
  );
}
