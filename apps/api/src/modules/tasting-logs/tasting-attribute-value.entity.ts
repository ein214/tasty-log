import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { AttributeDefinition } from '../categories/attribute-definition.entity.js';
import { TastingLog } from './tasting-log.entity.js';

/** 세부 평가 값 (1~5 정수). 총점에 자동 반영하지 않는다 (FR-003). */
@Entity({ name: 'tasting_attribute_values' })
export class TastingAttributeValue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tasting_log_id', type: 'uuid' })
  tastingLogId: string;

  @ManyToOne(() => TastingLog, (log) => log.attributeValues, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'tasting_log_id' })
  tastingLog: Relation<TastingLog>;

  @Column({ name: 'attribute_definition_id', type: 'uuid' })
  attributeDefinitionId: string;

  @ManyToOne(() => AttributeDefinition)
  @JoinColumn({ name: 'attribute_definition_id' })
  attributeDefinition: Relation<AttributeDefinition>;

  @Column({ type: 'smallint' })
  value: number;
}
