import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm';
import { Category } from '../categories/category.entity.js';

/**
 * 사용자 소유 제품 (PRD §11, D-05).
 * (user_id, category_id, normalized_name, normalized_brand)가 같으면 같은 제품이다.
 */
@Entity({ name: 'products' })
export class Product {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category)
  @JoinColumn({ name: 'category_id' })
  category: Relation<Category>;

  /** 표시용 원문 (앞뒤 공백만 제거) */
  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'normalized_name', type: 'text' })
  normalizedName: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  brand: string | null;

  /** 브랜드가 없으면 '' — NULL은 유니크 비교에서 서로 다르게 취급되기 때문 */
  @Column({ name: 'normalized_brand', type: 'text' })
  normalizedBrand: string;

  @Column({
    name: 'origin_country_code',
    type: 'char',
    length: 2,
    nullable: true,
  })
  originCountryCode: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
