import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  type StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  serveFile,
  StorageDisk,
  StorageFileNotFoundError,
} from '@nestjs/storage';
import { MAX_PHOTOS_PER_LOG, PHOTO_MAX_BYTES } from '@tasty-log/shared';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsUUID,
} from 'class-validator';
import type { Request, Response } from 'express';
import { AppException } from '../../common/errors/app.exception.js';
import { UuidParam } from '../../common/http/uuid-param.js';
import { type AuthContext, CurrentAuth } from '../auth/auth.decorators.js';
import {
  type PhotoSize,
  PhotosService,
  type PhotoView,
} from './photos.service.js';

export class ReorderPhotosDto {
  @ApiProperty({ type: [String], format: 'uuid' })
  @IsArray({ message: '사진 순서 형식이 올바르지 않아요.' })
  @ArrayMaxSize(MAX_PHOTOS_PER_LOG, {
    message: '사진 순서 형식이 올바르지 않아요.',
  })
  @IsUUID('all', { each: true, message: '사진 ID 형식이 올바르지 않아요.' })
  photoIds!: string[];
}

export class PhotoQueryDto {
  @ApiPropertyOptional({ enum: ['full', 'thumb'], default: 'full' })
  @IsOptional()
  @IsIn(['full', 'thumb'], { message: 'size는 full 또는 thumb이어야 해요.' })
  size?: PhotoSize;
}

/** 브라우저가 하루 캐시하되 공유 캐시(CDN·프록시)에는 남기지 않는다 */
const PHOTO_CACHE_CONTROL = 'private, max-age=86400';

@ApiTags('photos')
@ApiCookieAuth()
@Controller()
export class PhotosController {
  constructor(
    private readonly photos: PhotosService,
    private readonly disk: StorageDisk,
  ) {}

  @Post('tasting-logs/:id/photos')
  @UseGuards(ThrottlerGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      // 파일 1개 외의 필드는 받지 않는다(메모리 사용 제한)
      limits: { fileSize: PHOTO_MAX_BYTES, files: 1, fields: 0 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({
    summary: '사진 1장 업로드',
    description: `JPEG·PNG·WebP, 10MB, 평가당 ${MAX_PHOTOS_PER_LOG}장. 서버에서 메타데이터 제거·리사이즈 후 WebP로 저장.`,
  })
  upload(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<PhotoView> {
    return this.photos.upload(auth.userId, id, file?.buffer);
  }

  @Patch('tasting-logs/:id/photos/order')
  @ApiOperation({ summary: '사진 순서 변경 (평가의 사진 전체)' })
  async reorder(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Body() body: ReorderPhotosDto,
  ): Promise<{ items: PhotoView[] }> {
    return { items: await this.photos.reorder(auth.userId, id, body.photoIds) };
  }

  @Delete('tasting-logs/:id/photos/:photoId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: '사진 삭제' })
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
    @Param('photoId', UuidParam) photoId: string,
  ): Promise<void> {
    return this.photos.remove(auth.userId, id, photoId);
  }

  @Get('photos/:photoId')
  @ApiOperation({ summary: '사진 스트림 (소유자만)' })
  async stream(
    @CurrentAuth() auth: AuthContext,
    @Param('photoId', UuidParam) photoId: string,
    @Query() query: PhotoQueryDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    const key = await this.photos.findKey(
      auth.userId,
      photoId,
      query.size ?? 'full',
    );
    try {
      return await serveFile(this.disk, key, {
        req,
        res,
        disposition: 'inline',
        cacheControl: PHOTO_CACHE_CONTROL,
      });
    } catch (error) {
      // DB에는 있는데 파일이 없는 경우(정리 중 실패 등)
      if (error instanceof StorageFileNotFoundError)
        throw AppException.notFound();
      throw error;
    }
  }
}
