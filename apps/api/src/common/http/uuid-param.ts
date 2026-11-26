import { ParseUUIDPipe } from '@nestjs/common';
import { AppException } from '../errors/app.exception.js';

/** 경로의 ID 검증. 형식이 틀린 ID도 "없음"(404)으로 응답해 존재 여부를 드러내지 않는다 */
export const UuidParam = new ParseUUIDPipe({
  exceptionFactory: () => AppException.notFound(),
});
