import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { TastingLog } from '../tasting-logs/tasting-log.entity.js';

/** 평가 사진. 바이트는 S3 호환 스토리지에, 메타데이터만 DB에 둔다 (D-06). */
@Entity({ name: 'photos' })
export class Photo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tasting_log_id', type: 'uuid' })
  tastingLogId: string;

  /** DB의 FK는 (tasting_log_id, user_id) 복합 FK로 소유자 일치를 강제한다 */
  @ManyToOne(() => TastingLog, (log) => log.photos, {
    createForeignKeyConstraints: false,
  })
  @JoinColumn({ name: 'tasting_log_id' })
  tastingLog: Relation<TastingLog>;

  /** 사진 스트리밍 시 조인 없이 소유권을 확인하기 위한 중복 컬럼 */
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'storage_key', type: 'varchar', length: 255 })
  storageKey: string;

  @Column({ name: 'thumbnail_storage_key', type: 'varchar', length: 255 })
  thumbnailStorageKey: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 50 })
  mimeType: string;

  @Column({ type: 'integer' })
  width: number;

  @Column({ type: 'integer' })
  height: number;

  @Column({ name: 'byte_size', type: 'integer' })
  byteSize: number;

  @Column({ name: 'sort_order', type: 'smallint' })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
