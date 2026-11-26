'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/client-api';

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      className="text-sm text-muted-foreground hover:text-foreground"
      onClick={async () => {
        setPending(true);
        await apiFetch('/auth/logout', { method: 'POST' }).catch(
          () => undefined,
        );
        // 서버 렌더링된 화면 캐시를 버리도록 전체 이동
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign('/login');
      }}
    >
      로그아웃
    </button>
  );
}
