import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** 외부 로그인 수단과 사용자의 연결. MVP는 카카오만 지원한다 (D-03). */
@Entity({ name: 'auth_identities' })
export class AuthIdentity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 20 })
  provider: 'kakao';

  /** 카카오 회원번호 (문자열로 저장) */
  @Column({ name: 'provider_user_id', type: 'varchar', length: 64 })
  providerUserId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'last_login_at', type: 'timestamptz' })
  lastLoginAt: Date;
}
