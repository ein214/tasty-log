import type { Metadata } from 'next';
import { Suspense } from 'react';
import type { Category } from '@/lib/api-types';
import { serverGet } from '@/lib/server-api';
import { ReviewFormLoader } from '@/features/reviews/review-form-loader';

export const metadata: Metadata = { title: '새 평가' };

/** Review Create (Screen 03). ?name=&brand= 로 재평가할 제품을 채워 연다 */
export default function NewReviewPage({
  searchParams,
}: PageProps<'/reviews/new'>) {
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-xl font-bold">새 평가</h1>
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">불러오는 중…</p>}
      >
        <NewReview searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewReview({
  searchParams,
}: {
  searchParams: PageProps<'/reviews/new'>['searchParams'];
}) {
  const { name, brand } = await searchParams;
  const { items } = await serverGet<{ items: Category[] }>(
    '/categories',
    '/reviews/new',
  );
  return (
    <ReviewFormLoader
      categories={items}
      initialName={typeof name === 'string' ? name : ''}
      initialBrand={typeof brand === 'string' ? brand : ''}
    />
  );
}
