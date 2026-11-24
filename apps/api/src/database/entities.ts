import type { DataSourceOptions } from 'typeorm';

/** TypeORM 엔티티 목록. 새 엔티티를 추가하면 여기에 등록한다. */
export const entities: NonNullable<DataSourceOptions['entities']> = [];
