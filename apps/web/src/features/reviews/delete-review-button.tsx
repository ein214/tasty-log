'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ApiError, apiFetch } from '@/lib/client-api';

export function DeleteReviewButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <Button
        type="button"
        variant="destructive"
        className="h-11 w-full"
        disabled={pending}
        onClick={async () => {
          if (
            !window.confirm('삭제하면 되돌릴 수 없어요. 이 평가를 삭제할까요?')
          )
            return;
          setPending(true);
          try {
            await apiFetch(`/tasting-logs/${id}`, { method: 'DELETE' });
            router.replace('/reviews');
            router.refresh();
          } catch (e) {
            setError(e instanceof ApiError ? e.message : '삭제하지 못했어요.');
            setPending(false);
          }
        }}
      >
        삭제
      </Button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
