'use client';

import { useSyncExternalStore } from 'react';
import { formatDateTime } from '@/lib/format';

const subscribe = () => () => {};

/**
 * 브라우저 시간대로 시각을 표시한다(R-12). 서버는 사용자의 시간대를 모르므로
 * 서버 렌더링 중에는 날짜만(UTC) 보여주고, 브라우저에서 로컬 시각으로 바꾼다.
 */
export function LocalDateTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () => formatDateTime(iso),
    () => iso.slice(0, 10),
  );
  return <time dateTime={iso}>{text}</time>;
}
