import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, MoreThan } from 'typeorm';
import { SESSION_TOUCH_INTERVAL_MS, SESSION_TTL_MS } from './auth.constants.js';
import { Session } from './session.entity.js';
import {
  generateSessionToken,
  hashSessionToken,
  isWellFormedSessionToken,
} from './session-token.js';

export interface ActiveSession {
  id: string;
  userId: string;
  authenticatedAt: Date;
  expiresAt: Date;
  /** 이번 조회로 만료가 연장되었으면 true → 쿠키도 갱신한다 */
  extended: boolean;
}

@Injectable()
export class SessionsService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  private get repo() {
    return this.dataSource.getRepository(Session);
  }

  /** 카카오 로그인 직후 새 세션을 만든다. 반환한 토큰 원문은 쿠키에만 담는다. */
  async create(
    userId: string,
    now = new Date(),
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = generateSessionToken();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    await this.repo.insert({
      userId,
      tokenHash: hashSessionToken(token),
      authenticatedAt: now,
      expiresAt,
      lastUsedAt: now,
    });
    return { token, expiresAt };
  }

  /**
   * 유효한 세션을 찾는다. 만료된 세션은 없는 것으로 본다.
   * 마지막 기록 후 SESSION_TOUCH_INTERVAL_MS가 지났으면 만료를 30일 뒤로 미룬다(슬라이딩).
   * authenticated_at은 바꾸지 않는다.
   */
  async findActive(
    token: unknown,
    now = new Date(),
  ): Promise<ActiveSession | null> {
    if (!isWellFormedSessionToken(token)) return null;
    const session = await this.repo.findOne({
      where: { tokenHash: hashSessionToken(token), expiresAt: MoreThan(now) },
    });
    if (!session) return null;

    const active: ActiveSession = {
      id: session.id,
      userId: session.userId,
      authenticatedAt: session.authenticatedAt,
      expiresAt: session.expiresAt,
      extended: false,
    };

    if (
      now.getTime() - session.lastUsedAt.getTime() >=
      SESSION_TOUCH_INTERVAL_MS
    ) {
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
      await this.repo.update(
        { id: session.id },
        { lastUsedAt: now, expiresAt },
      );
      active.expiresAt = expiresAt;
      active.extended = true;
    }
    return active;
  }

  /** 토큰에 해당하는 세션을 폐기한다. 없거나 형식이 틀려도 오류 없이 끝낸다. */
  async revoke(token: unknown): Promise<void> {
    if (!isWellFormedSessionToken(token)) return;
    await this.repo.delete({ tokenHash: hashSessionToken(token) });
  }
}
