import Link from 'next/link';
import { LocalDateTime } from '@/components/common/local-date-time';
import { StarRating } from '@/components/common/star-rating';
import type { TastingLog } from '@/lib/api-types';
import { countryFlag, countryName } from '@/lib/format';

export function ReviewCard({ log }: { log: TastingLog }) {
  const thumbnail = log.photos[0];
  return (
    <Link
      href={`/reviews/${log.id}`}
      className="flex gap-3 rounded-xl border bg-card p-3 shadow-sm transition-colors hover:bg-muted/50"
    >
      <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-2xl">
        {thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element -- 소유자 확인이 필요한 API 이미지(최적화 프록시 불가)
          <img
            src={thumbnail.thumbnailUrl}
            alt=""
            className="size-full object-cover"
          />
        ) : (
          <span aria-hidden="true">🥛</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {log.product.name}
          {log.product.brand && (
            <span className="text-sm font-normal text-muted-foreground">
              {' '}
              · {log.product.brand}
            </span>
          )}
        </p>
        <StarRating value={log.rating} />
        <p className="mt-0.5 text-xs text-muted-foreground">
          {log.purchaseCountryCode && (
            <>
              {countryFlag(log.purchaseCountryCode)}{' '}
              {countryName(log.purchaseCountryCode)} ·{' '}
            </>
          )}
          <LocalDateTime iso={log.tastedAt} />
        </p>
        {log.reviewText && (
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {log.reviewText}
          </p>
        )}
      </div>
    </Link>
  );
}
