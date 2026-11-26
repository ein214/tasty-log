import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { LocalDateTime } from '@/components/common/local-date-time';
import { StarRating } from '@/components/common/star-rating';
import { Button } from '@/components/ui/button';
import type { ProductDetail, TastingLog } from '@/lib/api-types';
import { countryFlag, countryName, formatPrice } from '@/lib/format';
import { serverGet } from '@/lib/server-api';
import { DeleteReviewButton } from '@/features/reviews/delete-review-button';

export const metadata: Metadata = { title: '평가 상세' };

/** Review Detail (Screen 04) 최소판 */
export default function ReviewDetailPage({
  params,
  searchParams,
}: PageProps<'/reviews/[id]'>) {
  return (
    <Suspense
      fallback={<p className="text-sm text-muted-foreground">불러오는 중…</p>}
    >
      <ReviewDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ReviewDetail({
  params,
  searchParams,
}: Pick<PageProps<'/reviews/[id]'>, 'params' | 'searchParams'>) {
  const { id } = await params;
  const { photoFailed } = await searchParams;
  const path = `/reviews/${id}`;
  const log = await serverGet<TastingLog>(
    `/tasting-logs/${encodeURIComponent(id)}`,
    path,
  );
  const history = await serverGet<ProductDetail>(
    `/products/${log.product.id}`,
    path,
  );
  const others = history.tastingLogs.filter((entry) => entry.id !== log.id);
  const rerate = new URLSearchParams({
    name: log.product.name,
    brand: log.product.brand ?? '',
  });

  return (
    <article className="space-y-5">
      {/* 숫자만 표시: 임의 문구를 URL로 넣어 보여주는 것을 막는다 */}
      {typeof photoFailed === 'string' && /^[1-5]$/.test(photoFailed) && (
        <p
          role="status"
          className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          사진 {photoFailed}장을 올리지 못했어요. JPEG·PNG·WebP, 10MB 이하인지
          확인해주세요.
        </p>
      )}

      {log.photos.length > 0 && (
        <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4">
          {log.photos.map((photo, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- 소유자 확인이 필요한 API 이미지
            <img
              key={photo.id}
              src={photo.url}
              alt={`${log.product.name} 사진 ${index + 1}`}
              width={photo.width}
              height={photo.height}
              className="h-64 w-auto shrink-0 snap-center rounded-xl object-cover"
            />
          ))}
        </div>
      )}

      <header>
        <p className="text-sm text-muted-foreground">
          {log.product.category.name}
        </p>
        <h1 className="font-heading text-2xl font-bold">{log.product.name}</h1>
        {log.product.brand && (
          <p className="text-muted-foreground">{log.product.brand}</p>
        )}
        <div className="mt-2">
          <StarRating value={log.rating} size="lg" />
        </div>
        {log.isRepresentative && others.length > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">
            이 제품의 대표 평가(가장 최근)예요.
          </p>
        )}
      </header>

      {log.attributes.length > 0 && (
        <section
          aria-label="세부 평가"
          className="space-y-2 rounded-xl border bg-card p-4"
        >
          {log.attributes.map((attribute) => (
            <div
              key={attribute.code}
              className="flex items-center gap-3 text-sm"
            >
              <span className="w-20 shrink-0">{attribute.label}</span>
              <span
                className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                aria-hidden="true"
              >
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{
                    width: `${(attribute.value / attribute.maxValue) * 100}%`,
                  }}
                />
              </span>
              <span className="w-10 text-right">
                {attribute.value}/{attribute.maxValue}
              </span>
            </div>
          ))}
        </section>
      )}

      {log.reviewText && (
        <p className="whitespace-pre-wrap">{log.reviewText}</p>
      )}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted-foreground">맛본 시각</dt>
        <dd>
          <LocalDateTime iso={log.tastedAt} />
        </dd>
        {log.purchaseCountryCode && (
          <>
            <dt className="text-muted-foreground">구매 국가</dt>
            <dd>
              {countryFlag(log.purchaseCountryCode)}{' '}
              {countryName(log.purchaseCountryCode)}
            </dd>
          </>
        )}
        {log.purchasePlace && (
          <>
            <dt className="text-muted-foreground">구매 장소</dt>
            <dd>{log.purchasePlace}</dd>
          </>
        )}
        {log.priceAmount !== null && log.currencyCode && (
          <>
            <dt className="text-muted-foreground">가격</dt>
            <dd>{formatPrice(log.priceAmount, log.currencyCode)}</dd>
          </>
        )}
      </dl>

      {others.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-medium">이 제품의 다른 평가</h2>
          <ul className="space-y-1 text-sm">
            {others.map((entry) => (
              <li key={entry.id}>
                <Link
                  href={`/reviews/${entry.id}`}
                  className="flex justify-between rounded-lg px-2 py-2 hover:bg-muted"
                >
                  <LocalDateTime iso={entry.tastedAt} />
                  <span>{entry.rating.toFixed(1)}점</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="outline" className="h-11">
          <Link href={`/reviews/new?${rerate}`}>다시 평가하기</Link>
        </Button>
        <DeleteReviewButton id={log.id} />
      </div>
    </article>
  );
}
