import type { DataSourceOptions } from 'typeorm';
import { AuthIdentity } from '../modules/auth/auth-identity.entity.js';
import { Session } from '../modules/auth/session.entity.js';
import { User } from '../modules/auth/user.entity.js';
import { AttributeDefinition } from '../modules/categories/attribute-definition.entity.js';
import { Category } from '../modules/categories/category.entity.js';
import { Photo } from '../modules/photos/photo.entity.js';
import { Product } from '../modules/products/product.entity.js';
import { TastingAttributeValue } from '../modules/tasting-logs/tasting-attribute-value.entity.js';
import { TastingLog } from '../modules/tasting-logs/tasting-log.entity.js';

/**
 * TypeORM 엔티티 목록. 새 엔티티를 추가하면 여기에 등록한다.
 * 업적·블로그 초안 테이블은 스키마만 먼저 만들었고, 엔티티는 해당 모듈(Phase 3·4)과 함께 추가한다.
 */
export const entities: NonNullable<DataSourceOptions['entities']> = [
  User,
  AuthIdentity,
  Session,
  Category,
  AttributeDefinition,
  Product,
  TastingLog,
  TastingAttributeValue,
  Photo,
];
