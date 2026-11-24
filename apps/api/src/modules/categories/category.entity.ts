import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { AttributeDefinition } from './attribute-definition.entity.js';

@Entity({ name: 'categories' })
export class Category {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** 애플리케이션이 의존하는 안정 식별자 (milk, coffee ...) */
  @Column({ type: 'varchar', length: 30 })
  code: string;

  @Column({ type: 'varchar', length: 50 })
  name: string;

  @Column({ type: 'varchar', length: 50 })
  icon: string;

  /** 기능 플래그 — 비활성 카테고리는 신규 입력에서 제외되지만 기존 기록은 유지된다 */
  @Column({ name: 'is_active', type: 'boolean' })
  isActive: boolean;

  @Column({ name: 'display_order', type: 'smallint' })
  displayOrder: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @OneToMany(() => AttributeDefinition, (attribute) => attribute.category)
  attributes: Relation<AttributeDefinition[]>;
}
