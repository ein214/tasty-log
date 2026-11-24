import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { numericToNumber } from '../../database/transformers.js';
import { Photo } from '../photos/photo.entity.js';
import { Product } from '../products/product.entity.js';
import { TastingAttributeValue } from './tasting-attribute-value.entity.js';

/** 평가 기록. 같은 제품의 재평가는 행이 추가되며 이력으로 보존된다. */
@Entity({ name: 'tasting_logs' })
export class TastingLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'product_id', type: 'uuid' })
  productId: string;

  /** DB의 FK는 (product_id, user_id) 복합 FK로 소유자 일치를 강제한다 (마이그레이션 참고) */
  @ManyToOne(() => Product, { createForeignKeyConstraints: false })
  @JoinColumn({ name: 'product_id' })
  product: Relation<Product>;

  /** 폼 1회당 1개 — 중복 저장 방지용 멱등 키 */
  @Column({ name: 'client_request_id', type: 'uuid' })
  clientRequestId: string;

  @Column({
    type: 'numeric',
    precision: 2,
    scale: 1,
    transformer: numericToNumber,
  })
  rating: number;

  @Column({ name: 'review_text', type: 'text', nullable: true })
  reviewText: string | null;

  @Column({
    name: 'purchase_country_code',
    type: 'char',
    length: 2,
    nullable: true,
  })
  purchaseCountryCode: string | null;

  @Column({
    name: 'purchase_place',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  purchasePlace: string | null;

  /** 소수 없는 정수 금액 (D-17) */
  @Column({ name: 'price_amount', type: 'integer', nullable: true })
  priceAmount: number | null;

  @Column({ name: 'currency_code', type: 'char', length: 3, nullable: true })
  currencyCode: string | null;

  @Column({ name: 'tasted_at', type: 'timestamptz' })
  tastedAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => TastingAttributeValue, (value) => value.tastingLog)
  attributeValues: Relation<TastingAttributeValue[]>;

  @OneToMany(() => Photo, (photo) => photo.tastingLog)
  photos: Relation<Photo[]>;
}
