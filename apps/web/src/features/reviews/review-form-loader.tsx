'use client';

import dynamic from 'next/dynamic';

/** 작성 폼은 브라우저 전용(초기값에 localStorage·현재 시각 사용) */
export const ReviewFormLoader = dynamic(
  () => import('./review-form').then((m) => m.ReviewForm),
  {
    ssr: false,
    loading: () => (
      <p className="text-sm text-muted-foreground">불러오는 중…</p>
    ),
  },
);
