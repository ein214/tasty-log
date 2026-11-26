import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { StorageDisk, StorageFileNotFoundError } from '@nestjs/storage';
import { InjectDataSource } from '@nestjs/typeorm';
import { MAX_PHOTOS_PER_LOG } from '@tasty-log/shared';
import { DataSource, type EntityManager } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import { processPhoto, UnsupportedImageError } from './image-processing.js';

export interface PhotoView {
  id: string;
  thumbnailUrl: string;
  url: string;
  width: number;
  height: number;
}

export type PhotoSize = 'full' | 'thumb';

/** 응답의 사진 주소. 평가 상세(TastingLogsService)도 같은 형식을 쓴다 */
export function toPhotoView(photo: {
  id: string;
  width: number;
  height: number;
}): PhotoView {
  return {
    id: photo.id,
    thumbnailUrl: `/api/v1/photos/${photo.id}?size=thumb`,
    url: `/api/v1/photos/${photo.id}`,
    width: photo.width,
    height: photo.height,
  };
}

/** 사용자·평가 단위로 지울 수 있게 키에 소유 경로를 담는다 */
const userPrefix = (userId: string) => `users/${userId}/`;
const logPrefix = (userId: string, logId: string) =>
  `${userPrefix(userId)}logs/${logId}/`;

@Injectable()
export class PhotosService {
  private readonly logger = new Logger(PhotosService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly disk: StorageDisk,
  ) {}

  /**
   * 사진 1장 추가 (FR-003). 원본은 저장하지 않고 디코딩·회전 보정·메타데이터 제거한 WebP만 저장한다.
   * 스토리지에 먼저 쓰고 DB에 기록하며, DB 단계가 실패하면 쓴 객체를 지운다(보상 처리, R-05).
   */
  async upload(
    userId: string,
    tastingLogId: string,
    file: Buffer | undefined,
  ): Promise<PhotoView> {
    if (!file) {
      throw AppException.validation([
        { field: 'file', message: '사진 파일을 첨부해주세요.' },
      ]);
    }
    // 무거운 이미지 처리 전에 소유부터 확인한다
    await this.lockOwnedLog(
      userId,
      tastingLogId,
      this.dataSource.manager,
      false,
    );

    let images: Awaited<ReturnType<typeof processPhoto>>;
    try {
      images = await processPhoto(file);
    } catch (error) {
      if (!(error instanceof UnsupportedImageError)) throw error;
      throw new AppException(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        'UNSUPPORTED_MEDIA_TYPE',
        'JPEG, PNG, WebP 사진만 올릴 수 있어요.',
      );
    }

    const id = randomUUID();
    const prefix = `${logPrefix(userId, tastingLogId)}${id}`;
    const keys = { full: `${prefix}-full.webp`, thumb: `${prefix}-thumb.webp` };
    await this.disk.put(keys.full, images.full.data, {
      contentType: 'image/webp',
    });
    await this.disk.put(keys.thumb, images.thumb.data, {
      contentType: 'image/webp',
    });

    try {
      await this.dataSource.transaction(async (manager) => {
        // 평가 행을 잠가 동시 업로드도 5장 한도를 넘지 못하게 한다
        await this.lockOwnedLog(userId, tastingLogId, manager, true);
        const [{ count }] = await manager.query<[{ count: number }]>(
          'SELECT count(*)::int AS count FROM photos WHERE tasting_log_id = $1',
          [tastingLogId],
        );
        if (count >= MAX_PHOTOS_PER_LOG) {
          throw new AppException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'PHOTO_LIMIT_EXCEEDED',
            `사진은 평가당 ${MAX_PHOTOS_PER_LOG}장까지 올릴 수 있어요.`,
          );
        }
        await manager.query(
          `INSERT INTO photos
             (id, tasting_log_id, user_id, storage_key, thumbnail_storage_key,
              mime_type, width, height, byte_size, sort_order)
           VALUES ($1, $2, $3, $4, $5, 'image/webp', $6, $7, $8,
             (SELECT coalesce(max(sort_order) + 1, 0) FROM photos WHERE tasting_log_id = $2))`,
          [
            id,
            tastingLogId,
            userId,
            keys.full,
            keys.thumb,
            images.full.width,
            images.full.height,
            images.full.data.length,
          ],
        );
      });
    } catch (error) {
      await this.deleteObjects([keys.full, keys.thumb]);
      throw error;
    }

    return toPhotoView({
      id,
      width: images.full.width,
      height: images.full.height,
    });
  }

  async remove(
    userId: string,
    tastingLogId: string,
    photoId: string,
  ): Promise<void> {
    const [rows] = await this.dataSource.query<
      [{ storage_key: string; thumbnail_storage_key: string }[], number]
    >(
      `DELETE FROM photos WHERE id = $1 AND tasting_log_id = $2 AND user_id = $3
       RETURNING storage_key, thumbnail_storage_key`,
      [photoId, tastingLogId, userId],
    );
    const row = rows[0];
    if (!row) throw AppException.notFound();
    await this.deleteObjects([row.storage_key, row.thumbnail_storage_key]);
  }

  /** 사진 순서 변경. 평가의 사진 전체를 빠짐없이 한 번씩 보내야 한다. */
  async reorder(
    userId: string,
    tastingLogId: string,
    photoIds: string[],
  ): Promise<PhotoView[]> {
    return this.dataSource.transaction(async (manager) => {
      await this.lockOwnedLog(userId, tastingLogId, manager, true);
      const current = await manager.query<{ id: string }[]>(
        'SELECT id FROM photos WHERE tasting_log_id = $1',
        [tastingLogId],
      );
      const currentIds = new Set(current.map((photo) => photo.id));
      if (
        photoIds.length !== currentIds.size ||
        new Set(photoIds).size !== photoIds.length ||
        !photoIds.every((id) => currentIds.has(id))
      ) {
        throw AppException.validation([
          {
            field: 'photoIds',
            message: '이 평가의 사진을 모두 한 번씩 보내주세요.',
          },
        ]);
      }
      await manager.query(
        `UPDATE photos SET sort_order = t.position - 1
         FROM unnest($2::uuid[]) WITH ORDINALITY AS t(id, position)
         WHERE photos.id = t.id AND photos.tasting_log_id = $1`,
        [tastingLogId, photoIds],
      );
      const rows = await manager.query<
        { id: string; width: number; height: number }[]
      >(
        `SELECT id, width, height FROM photos
         WHERE tasting_log_id = $1 ORDER BY sort_order, created_at, id`,
        [tastingLogId],
      );
      return rows.map(toPhotoView);
    });
  }

  /** 스트리밍할 객체 키. 내 사진이 아니면 404 */
  async findKey(
    userId: string,
    photoId: string,
    size: PhotoSize,
  ): Promise<string> {
    const [row] = await this.dataSource.query<
      { storage_key: string; thumbnail_storage_key: string }[]
    >(
      'SELECT storage_key, thumbnail_storage_key FROM photos WHERE id = $1 AND user_id = $2',
      [photoId, userId],
    );
    if (!row) throw AppException.notFound();
    return size === 'thumb' ? row.thumbnail_storage_key : row.storage_key;
  }

  /** 평가 삭제 후(커밋 뒤) 그 평가의 사진 파일을 지운다. 실패는 로그만 남긴다 */
  deleteLogFiles(userId: string, tastingLogId: string): Promise<void> {
    return this.deletePrefix(logPrefix(userId, tastingLogId));
  }

  /** 회원 탈퇴 후 그 사용자의 사진 파일을 모두 지운다. 실패는 로그만 남긴다 */
  deleteUserFiles(userId: string): Promise<void> {
    return this.deletePrefix(userPrefix(userId));
  }

  private async lockOwnedLog(
    userId: string,
    tastingLogId: string,
    manager: EntityManager,
    lock: boolean,
  ): Promise<void> {
    const rows = await manager.query<unknown[]>(
      `SELECT 1 FROM tasting_logs WHERE id = $1 AND user_id = $2${lock ? ' FOR UPDATE' : ''}`,
      [tastingLogId, userId],
    );
    if (rows.length === 0) throw AppException.notFound();
  }

  private async deletePrefix(prefix: string): Promise<void> {
    try {
      const keys: string[] = [];
      for await (const entry of this.disk.listAll({ prefix }))
        keys.push(entry.key);
      if (keys.length) await this.disk.delete(keys);
    } catch (error) {
      this.logger.warn(`사진 파일 정리 실패 (${prefix}): ${String(error)}`);
    }
  }

  private async deleteObjects(keys: string[]): Promise<void> {
    try {
      await this.disk.delete(keys);
    } catch (error) {
      if (error instanceof StorageFileNotFoundError) return;
      this.logger.warn(`사진 파일 삭제 실패: ${String(error)}`);
    }
  }
}
