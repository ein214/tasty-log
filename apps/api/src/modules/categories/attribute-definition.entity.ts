import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Category } from './category.entity.js';

/** 카테고리별 세부 평가 항목 (Milk: 고소함·진함·단맛·뒷맛 만족도) */
@Entity({ name: 'attribute_definitions' })
export class AttributeDefinition {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => Category, (category) => category.attributes)
  @JoinColumn({ name: 'category_id' })
  category: Relation<Category>;

  @Column({ type: 'varchar', length: 30 })
  code: string;

  @Column({ type: 'varchar', length: 50 })
  label: string;

  @Column({ name: 'min_value', type: 'smallint' })
  minValue: number;

  @Column({ name: 'max_value', type: 'smallint' })
  maxValue: number;

  @Column({ name: 'display_order', type: 'smallint' })
  displayOrder: number;

  @Column({ name: 'is_active', type: 'boolean' })
  isActive: boolean;
}
