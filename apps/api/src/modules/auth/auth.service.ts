import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, QueryFailedError } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import { REAUTH_WINDOW_MS } from './auth.constants.js';
import { AuthIdentity } from './auth-identity.entity.js';
import {
  KAKAO_CLIENT,
  type KakaoClient,
  type KakaoProfile,
} from './kakao/kakao.client.js';
import { PhotosService } from '../photos/photos.service.js';
import { initialNickname } from './nickname.js';
import { User } from './user.entity.js';

const UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code ===
      UNIQUE_VIOLATION
  );
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(KAKAO_CLIENT) private readonly kakao: KakaoClient,
    private readonly photos: PhotosService,
  ) {}

  /**
   * 카카오 회원번호로 사용자를 찾고, 없으면 가입시킨다 (가입·로그인 통합).
   * 같은 카카오 계정의 첫 로그인이 동시에 들어오면 한쪽이 유니크 제약에 걸리므로
   * 한 번 더 조회해 이미 만들어진 사용자를 쓴다.
   */
  async signInWithKakao(
    profile: KakaoProfile,
    now = new Date(),
  ): Promise<string> {
    try {
      return await this.findOrCreateUser(profile, now);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      return this.findOrCreateUser(profile, now);
    }
  }

  private findOrCreateUser(profile: KakaoProfile, now: Date): Promise<string> {
    return this.dataSource.transaction(async (manager) => {
      const identity = await manager.findOne(AuthIdentity, {
        where: { provider: 'kakao', providerUserId: profile.id },
      });
      if (identity) {
        await manager.update(
          AuthIdentity,
          { id: identity.id },
          { lastLoginAt: now },
        );
        return identity.userId;
      }

      const user = await manager.save(
        manager.create(User, { nickname: initialNickname(profile.nickname) }),
      );
      await manager.insert(AuthIdentity, {
        userId: user.id,
        provider: 'kakao',
        providerUserId: profile.id,
        lastLoginAt: now,
      });
      return user.id;
    });
  }

  async getUser(userId: string): Promise<User | null> {
    return this.dataSource.getRepository(User).findOneBy({ id: userId });
  }

  /**
   * 회원 탈퇴 (D-04). 최근 카카오 로그인이 없으면 REAUTH_REQUIRED.
   * 사용자 행 삭제로 모든 데이터가 CASCADE 삭제된 뒤, 카카오 앱 연결을 끊는다.
   * 연결 끊기 실패는 탈퇴를 되돌리지 않고 기록만 한다(데이터는 이미 지워졌고 재가입은 새 사용자).
   */
  async deleteAccount(
    session: { userId: string; authenticatedAt: Date },
    now = new Date(),
  ): Promise<void> {
    if (now.getTime() - session.authenticatedAt.getTime() > REAUTH_WINDOW_MS) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        'REAUTH_REQUIRED',
        '안전한 탈퇴를 위해 카카오로 다시 로그인해주세요.',
      );
    }

    const kakaoUserId = await this.dataSource.transaction(async (manager) => {
      const identity = await manager.findOne(AuthIdentity, {
        where: { userId: session.userId, provider: 'kakao' },
      });
      await manager.delete(User, { id: session.userId });
      return identity?.providerUserId ?? null;
    });

    // 사진 파일은 커밋 뒤 지운다 (실패는 로그만, docs/02-database.md §6)
    await this.photos.deleteUserFiles(session.userId);

    if (!kakaoUserId) return;
    try {
      await this.kakao.unlink(kakaoUserId);
    } catch (error) {
      this.logger.warn(
        `카카오 연결 끊기 실패 (사용자 데이터는 삭제됨): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
