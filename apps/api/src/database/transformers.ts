import type { ValueTransformer } from 'typeorm';

/**
 * PostgreSQL numeric은 pg 드라이버가 문자열로 돌려준다.
 * 평점(numeric(2,1))처럼 범위가 작고 0.5 단위인 값만 number로 변환한다 — 정밀도 손실 없음.
 */
export const numericToNumber: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};
