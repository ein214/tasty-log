import { LocalDisk, S3Disk, type StorageModuleOptions } from '@nestjs/storage';
import type { Env } from './env.js';

/**
 * 사진 저장소 (D-06). 디스크는 하나, 버킷은 완전 비공개이고 조회는 API가 소유권을 확인한 뒤 스트리밍한다.
 * S3 인증 정보는 S3Disk가 AWS_ACCESS_KEY_ID·AWS_SECRET_ACCESS_KEY에서 읽는다(운영에서 존재 여부는 env.ts가 기동 전에 검사).
 */
export function createStorageOptions(env: Env): StorageModuleOptions {
  const photos =
    env.STORAGE_DRIVER === 's3'
      ? new S3Disk({
          bucket: env.S3_BUCKET!,
          endpoint: env.S3_ENDPOINT,
          region: env.S3_REGION,
          forcePathStyle: env.S3_FORCE_PATH_STYLE,
        })
      : new LocalDisk({ root: env.STORAGE_LOCAL_ROOT });
  return { disks: { photos } };
}
