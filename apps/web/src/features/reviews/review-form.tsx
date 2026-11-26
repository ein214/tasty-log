'use client';

import {
  MAX_PHOTOS_PER_LOG,
  PURCHASE_PLACE_MAX_LENGTH,
  REVIEW_TEXT_MAX_LENGTH,
} from '@tasty-log/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import type {
  Category,
  Page,
  ProductSummary,
  TastingLog,
} from '@/lib/api-types';
import { ApiError, apiFetch } from '@/lib/client-api';
import { COUNTRY_OPTIONS, localDateTimeValue } from '@/lib/format';
import { resizeForUpload } from '@/lib/resize-image';
import { buildTastingLogPayload, type ReviewFormState } from './review-payload';

const LAST_COUNTRY_KEY = 'tl:last-country';
const RATINGS = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);
const currencyNames = new Intl.DisplayNames(['ko'], { type: 'currency' });
const CURRENCIES = Intl.supportedValuesOf('currency');

const inputClass =
  'h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

/**
 * 평가 작성 (Screen 03). Quick이 기본, Detailed에서 세부 평가를 더한다.
 * localStorage·현재 시각을 초기값으로 쓰므로 서버 렌더링하지 않는다(review-form-loader).
 */
export function ReviewForm(props: ReviewFormProps) {
  // Next 16(cacheComponents)은 다녀간 화면의 상태를 보존한다. 저장 뒤 다시 들어와도
  // 이전 입력·요청 ID(clientRequestId)가 남지 않도록 저장 성공·채울 값 변경 때 폼을 새로 만든다.
  // 요청 ID가 남으면 새 평가가 이전 평가의 재전송으로 처리되어 저장되지 않는다.
  const [generation, setGeneration] = useState(0);
  return (
    <ReviewFormBody
      key={`${props.initialName ?? ''}|${props.initialBrand ?? ''}|${generation}`}
      {...props}
      onSaved={() => setGeneration((g) => g + 1)}
    />
  );
}

interface ReviewFormProps {
  categories: Category[];
  initialName?: string;
  initialBrand?: string;
}

function ReviewFormBody({
  categories,
  initialName = '',
  initialBrand = '',
  onSaved,
}: ReviewFormProps & { onSaved: () => void }) {
  const router = useRouter();
  // 폼 1회당 1개. 저장 실패 후 다시 눌러도 같은 ID라 중복 저장되지 않는다
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const [state, setState] = useState<ReviewFormState>({
    categoryCode: categories[0]?.code ?? '',
    name: initialName,
    brand: initialBrand,
    rating: null,
    reviewText: '',
    // 기본값: 지금 시각, 마지막으로 쓴 구매 국가 (R-15). 브라우저에서만 렌더링되므로 바로 읽는다
    tastedAtLocal: localDateTimeValue(new Date()),
    purchaseCountryCode: localStorage.getItem(LAST_COUNTRY_KEY) ?? '',
    purchasePlace: '',
    priceAmount: '',
    currencyCode: '',
    detailed: false,
    attributes: {},
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [suggestions, setSuggestions] = useState<ProductSummary[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const category = categories.find((c) => c.code === state.categoryCode);
  const fieldErrors = useMemo(() => {
    const map = new Map<string, string>();
    for (const detail of error?.details ?? []) {
      if (detail.field && !map.has(detail.field))
        map.set(detail.field, detail.message);
    }
    return map;
  }, [error]);
  const previews = useMemo(
    () => photos.map((file) => URL.createObjectURL(file)),
    [photos],
  );
  useEffect(
    () => () => previews.forEach((url) => URL.revokeObjectURL(url)),
    [previews],
  );

  useEffect(() => {
    if (!dirty || status) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, status]);

  // 제품명 자동완성: 이미 기록한 제품을 고르면 같은 제품으로 재평가된다 (R-08)
  useEffect(() => {
    const q = state.name.trim();
    if (!q || !state.categoryCode) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        categoryCode: state.categoryCode,
        q,
        pageSize: '5',
      });
      apiFetch<Page<ProductSummary>>(`/products?${params}`)
        .then((page) =>
          setSuggestions(
            page.items.filter(
              (p) => p.name !== q || (p.brand ?? '') !== state.brand,
            ),
          ),
        )
        .catch(() => setSuggestions([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [state.name, state.brand, state.categoryCode]);

  function update<K extends keyof ReviewFormState>(
    key: K,
    value: ReviewFormState[K],
  ) {
    setDirty(true);
    setState((s) => ({ ...s, [key]: value }));
  }

  function addPhotos(files: FileList | null) {
    if (!files) return;
    // FileList는 입력값을 비우면 같이 비므로 지금 복사해 둔다
    const picked = Array.from(files);
    setDirty(true);
    setPhotos((current) =>
      [...current, ...picked].slice(0, MAX_PHOTOS_PER_LOG),
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (state.rating === null) {
      setError(
        new ApiError(400, 'VALIDATION_FAILED', '평점을 선택해주세요.', [
          { field: 'rating', message: '평점을 선택해주세요.' },
        ]),
      );
      return;
    }
    setError(null);
    setStatus('저장하는 중…');

    let saved: TastingLog;
    try {
      const res = await apiFetch<{ tastingLog: TastingLog }>('/tasting-logs', {
        method: 'POST',
        body: JSON.stringify(buildTastingLogPayload(state, clientRequestId)),
      });
      saved = res.tastingLog;
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e
          : new ApiError(0, 'ERROR', '저장하지 못했어요.'),
      );
      setStatus(null);
      return;
    }
    if (state.purchaseCountryCode)
      localStorage.setItem(LAST_COUNTRY_KEY, state.purchaseCountryCode);

    // 평가 저장 후 사진을 한 장씩 올린다. 실패한 사진은 상세 화면에서 알려준다
    let failed = 0;
    for (const [index, file] of photos.entries()) {
      setStatus(`사진 올리는 중… (${index + 1}/${photos.length})`);
      try {
        const body = new FormData();
        body.append('file', await resizeForUpload(file), 'photo.jpg');
        await apiFetch(`/tasting-logs/${saved.id}/photos`, {
          method: 'POST',
          body,
        });
      } catch {
        failed += 1;
      }
    }
    router.push(
      `/reviews/${saved.id}${failed ? `?photoFailed=${failed}` : ''}`,
    );
    onSaved();
  }

  const submitting = status !== null;

  return (
    <form onSubmit={submit} className="space-y-6 pb-28" noValidate>
      <div
        className="flex rounded-lg bg-muted p-1"
        role="group"
        aria-label="평가 방식"
      >
        {[
          { detailed: false, label: '간단 평가' },
          { detailed: true, label: '정밀 평가' },
        ].map((mode) => (
          <button
            key={mode.label}
            type="button"
            aria-pressed={state.detailed === mode.detailed}
            onClick={() => update('detailed', mode.detailed)}
            className="h-10 flex-1 rounded-md text-sm font-medium aria-pressed:bg-card aria-pressed:shadow-sm"
          >
            {mode.label}
          </button>
        ))}
      </div>

      {categories.length > 1 ? (
        <Field
          id="categoryCode"
          label="카테고리"
          error={fieldErrors.get('categoryCode')}
        >
          <select
            id="categoryCode"
            className={inputClass}
            value={state.categoryCode}
            onChange={(e) => update('categoryCode', e.target.value)}
          >
            {categories.map((c) => (
              <option key={c.code} value={c.code}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <p className="text-sm text-muted-foreground">
          카테고리: {category?.icon} {category?.name}
        </p>
      )}

      <Field
        id="name"
        label="제품명"
        required
        error={fieldErrors.get('product.name')}
      >
        <input
          id="name"
          className={inputClass}
          value={state.name}
          onChange={(e) => update('name', e.target.value)}
          placeholder="예) 메이지 오이시이 우유"
          autoComplete="off"
          required
        />
        {state.name.trim() && suggestions.length > 0 && (
          <ul
            className="mt-1 overflow-hidden rounded-lg border bg-card text-sm"
            aria-label="기록한 제품"
          >
            {suggestions.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="w-full px-3 py-2.5 text-left hover:bg-muted"
                  onClick={() => {
                    update('name', p.name);
                    update('brand', p.brand ?? '');
                    setSuggestions([]);
                  }}
                >
                  {p.name}
                  {p.brand && (
                    <span className="text-muted-foreground"> · {p.brand}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Field>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          평점 <span className="text-primary">*</span>
          <span className="ml-2 font-normal text-muted-foreground">
            {state.rating === null
              ? '선택 안 함'
              : `${state.rating.toFixed(1)}점`}
          </span>
        </legend>
        <div
          className="grid grid-cols-10 gap-1"
          role="radiogroup"
          aria-label="평점 (0.5점 단위)"
        >
          {RATINGS.map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={state.rating === value}
              aria-label={`${value}점`}
              onClick={() => update('rating', value)}
              className={`h-11 rounded-md border text-xs font-medium ${
                state.rating !== null && value <= state.rating
                  ? 'border-transparent bg-accent'
                  : 'bg-card'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
        <FieldError message={fieldErrors.get('rating')} />
      </fieldset>

      {state.detailed && category && (
        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-medium">세부 평가</legend>
          {category.attributes.map((attribute) => (
            <div key={attribute.code}>
              <p className="mb-1 text-sm">{attribute.label}</p>
              <div
                className="grid grid-cols-5 gap-1"
                role="radiogroup"
                aria-label={attribute.label}
              >
                {Array.from(
                  { length: attribute.maxValue - attribute.minValue + 1 },
                  (_, i) => attribute.minValue + i,
                ).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={state.attributes[attribute.code] === value}
                    onClick={() =>
                      update('attributes', {
                        ...state.attributes,
                        [attribute.code]: value,
                      })
                    }
                    className="h-11 rounded-md border bg-card text-sm aria-checked:border-transparent aria-checked:bg-accent"
                  >
                    {value}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <FieldError
            message={
              [...fieldErrors].find(([field]) =>
                field.startsWith('attributes'),
              )?.[1]
            }
          />
        </fieldset>
      )}

      <Field label={`사진 (최대 ${MAX_PHOTOS_PER_LOG}장)`}>
        <div className="flex flex-wrap gap-2">
          {previews.map((url, index) => (
            <div
              key={url}
              className="relative size-20 overflow-hidden rounded-lg border"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- 로컬 미리보기(blob URL) */}
              <img
                src={url}
                alt={`선택한 사진 ${index + 1}`}
                className="size-full object-cover"
              />
              <button
                type="button"
                aria-label={`사진 ${index + 1} 빼기`}
                onClick={() =>
                  setPhotos((p) => p.filter((_, i) => i !== index))
                }
                className="absolute top-0.5 right-0.5 flex size-7 items-center justify-center rounded-full bg-black/60 text-sm text-white"
              >
                ×
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS_PER_LOG && (
            <label className="flex size-20 cursor-pointer items-center justify-center rounded-lg border border-dashed text-2xl text-muted-foreground">
              +
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                aria-label="사진 추가"
                onChange={(e) => {
                  addPhotos(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          )}
        </div>
      </Field>

      <Field
        id="reviewText"
        label={`메모 (${state.reviewText.length}/${REVIEW_TEXT_MAX_LENGTH})`}
        error={fieldErrors.get('reviewText')}
      >
        <textarea
          id="reviewText"
          className={`${inputClass} h-28 py-2`}
          value={state.reviewText}
          maxLength={REVIEW_TEXT_MAX_LENGTH}
          onChange={(e) => update('reviewText', e.target.value)}
          placeholder="어떤 맛이었나요?"
        />
      </Field>

      <Field
        id="tastedAt"
        label="맛본 시각"
        error={fieldErrors.get('tastedAt')}
      >
        <input
          id="tastedAt"
          type="datetime-local"
          className={inputClass}
          value={state.tastedAtLocal}
          onChange={(e) => update('tastedAtLocal', e.target.value)}
        />
      </Field>

      <Field
        id="purchaseCountryCode"
        label="구매 국가"
        error={fieldErrors.get('purchaseCountryCode')}
      >
        <select
          className={inputClass}
          value={state.purchaseCountryCode}
          id="purchaseCountryCode"
          onChange={(e) => update('purchaseCountryCode', e.target.value)}
        >
          <option value="">선택 안 함</option>
          {COUNTRY_OPTIONS.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>

      <details className="rounded-lg border bg-card p-3">
        <summary className="cursor-pointer text-sm font-medium">
          브랜드 · 구매 장소 (선택)
        </summary>
        <div className="mt-3 space-y-4">
          <Field
            id="brand"
            label="브랜드"
            error={fieldErrors.get('product.brand')}
          >
            <input
              className={inputClass}
              value={state.brand}
              id="brand"
              onChange={(e) => update('brand', e.target.value)}
            />
          </Field>
          <Field
            id="purchasePlace"
            label="구매 장소"
            error={fieldErrors.get('purchasePlace')}
          >
            <input
              className={inputClass}
              value={state.purchasePlace}
              id="purchasePlace"
              maxLength={PURCHASE_PLACE_MAX_LENGTH}
              onChange={(e) => update('purchasePlace', e.target.value)}
            />
          </Field>
        </div>
      </details>

      <details className="rounded-lg border bg-card p-3">
        <summary className="cursor-pointer text-sm font-medium">
          가격 (선택)
        </summary>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Field
            id="priceAmount"
            label="금액"
            error={fieldErrors.get('priceAmount')}
          >
            <input
              className={inputClass}
              id="priceAmount"
              inputMode="numeric"
              value={state.priceAmount}
              onChange={(e) =>
                update('priceAmount', e.target.value.replace(/\D/g, ''))
              }
              placeholder="정수만"
            />
          </Field>
          <Field
            id="currencyCode"
            label="통화"
            error={fieldErrors.get('currencyCode')}
          >
            <select
              className={inputClass}
              value={state.currencyCode}
              id="currencyCode"
              onChange={(e) => update('currencyCode', e.target.value)}
            >
              <option value="">선택</option>
              {CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code} · {currencyNames.of(code)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </details>

      <div className="fixed inset-x-0 bottom-16 z-10 border-t bg-background/95 px-4 py-3 backdrop-blur md:bottom-0">
        <div className="mx-auto max-w-md space-y-2">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error.message}
            </p>
          )}
          <Button
            type="submit"
            className="h-12 w-full text-base"
            disabled={submitting}
          >
            {status ?? '저장하기'}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** 라벨·컨트롤·오류. htmlFor로 컨트롤과 연결한다 (id 없는 묶음은 라벨만 표시) */
function Field({
  id,
  label,
  required,
  error,
  children,
}: {
  id?: string;
  label: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label} {required && <span className="text-primary">*</span>}
      </label>
      {children}
      <FieldError message={error} />
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <span className="mt-1 block text-sm text-destructive">{message}</span>
  ) : null;
}
