import { HttpException, HttpStatus } from '@nestjs/common';
import type { AppErrorPayload, ErrorDetail } from './error-response.js';

/**
 * 서비스 계층에서 던지는 예외. code는 클라이언트 분기용, message는 사용자 노출용 한국어.
 */
export class AppException extends HttpException {
  constructor(
    status: HttpStatus,
    code: string,
    message: string,
    details?: ErrorDetail[],
  ) {
    const payload: AppErrorPayload = {
      code,
      message,
      ...(details ? { details } : {}),
    };
    super(payload, status);
  }

  /** 입력 오류. details는 필드별 사용자용 메시지 */
  static validation(details: ErrorDetail[]): AppException {
    return new AppException(
      HttpStatus.BAD_REQUEST,
      'VALIDATION_FAILED',
      '입력값을 확인해주세요.',
      details,
    );
  }

  static notFound(message = '요청한 항목을 찾을 수 없어요.'): AppException {
    return new AppException(HttpStatus.NOT_FOUND, 'NOT_FOUND', message);
  }
}
