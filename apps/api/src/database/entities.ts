import type { DataSourceOptions } from 'typeorm';
import { AuthIdentity } from '../modules/auth/auth-identity.entity.js';
import { Session } from '../modules/auth/session.entity.js';
import { User } from '../modules/auth/user.entity.js';
import { AttributeDefinition } from '../modules/categories/attribute-definition.entity.js';
import { Category } from '../modules/categories/category.entity.js';

/**
 * TypeORM 엔티티 목록. 리포지토리 API로 다루는 테이블만 둔다.
 * 제품·평가·사진은 SQL로 직접 다루므로 엔티티가 없다 (스키마의 원천은 마이그레이션).
 */
export const entities: NonNullable<DataSourceOptions['entities']> = [
  User,
  AuthIdentity,
  Session,
  Category,
  AttributeDefinition,
];
