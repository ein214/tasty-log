import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import type { Page, TastingLog } from '@/lib/api-types';
import { serverGet } from '@/lib/server-api';
import { ReviewCard } from '@/features/reviews/review-card';

export const metadata: Metadata = { title: '평가 목록' };

const PAGE_SIZE = 20;

/** Review List (Screen 02) 기본판: 최신순 + 페이지. 필터·검색·정렬은 Phase 2.1 */
export default function ReviewsPage({ searchParams }: PageProps<'/reviews'>) {
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-xl font-bold">평가 목록</h1>
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">불러오는 중…</p>}
      >
        <ReviewList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ReviewList({
  searchParams,
}: {
  searchParams: PageProps<'/reviews'>['searchParams'];
}) {
  const raw = (await searchParams).page;
  const page = Math.max(
    1,
    Number.parseInt(typeof raw === 'string' ? raw : '1', 10) || 1,
  );
  const data = await serverGet<Page<TastingLog>>(
    `/tasting-logs?page=${page}&pageSize=${PAGE_SIZE}`,
    `/reviews?page=${page}`,
  );
  const lastPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

  if (data.total === 0) {
    return (
      <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
        아직 평가가 없어요.{' '}
        <Link href="/reviews/new" className="text-primary">
          첫 평가 쓰기
        </Link>
      </p>
    );
  }
  return (
    <>
      <p className="text-sm text-muted-foreground">총 {data.total}개</p>
      <ul className="space-y-2">
        {data.items.map((log) => (
          <li key={log.id}>
            <ReviewCard log={log} />
          </li>
        ))}
      </ul>
      {lastPage > 1 && (
        <nav
          aria-label="페이지"
          className="flex items-center justify-between text-sm"
        >
          {page > 1 ? (
            <Link href={`/reviews?page=${page - 1}`}>← 이전</Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            {page} / {lastPage}
          </span>
          {page < lastPage ? (
            <Link href={`/reviews?page=${page + 1}`}>다음 →</Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  );
}
