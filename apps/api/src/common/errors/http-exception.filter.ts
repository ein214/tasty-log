import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { getRequestId } from '../logging/request-id.js';
import type { AppErrorPayload, ErrorResponseBody } from './error-response.js';

const DEFAULT_CODES: Partial<
  Record<number, { code: string; message: string }>
> = {
  [HttpStatus.BAD_REQUEST]: {
    code: 'BAD_REQUEST',
    message: '요청을 처리할 수 없어요.',
  },
  [HttpStatus.UNAUTHORIZED]: {
    code: 'UNAUTHENTICATED',
    message: '로그인이 필요해요.',
  },
  [HttpStatus.FORBIDDEN]: { code: 'FORBIDDEN', message: '접근 권한이 없어요.' },
  [HttpStatus.NOT_FOUND]: {
    code: 'NOT_FOUND',
    message: '요청한 항목을 찾을 수 없어요.',
  },
  [HttpStatus.CONFLICT]: {
    code: 'CONFLICT',
    message: '이미 처리된 요청이에요.',
  },
  [HttpStatus.PAYLOAD_TOO_LARGE]: {
    code: 'FILE_TOO_LARGE',
    message: '파일이 너무 커요. 사진은 10MB까지 올릴 수 있어요.',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: 'RATE_LIMITED',
    message: '요청이 너무 많아요. 잠시 후 다시 시도해주세요.',
  },
};

function isAppErrorPayload(value: unknown): value is AppErrorPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as AppErrorPayload).code === 'string' &&
    typeof (value as AppErrorPayload).message === 'string'
  );
}

/** 모든 예외를 공통 에러 형식으로 변환한다. 5xx의 내부 정보는 응답에 노출하지 않는다. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('HttpExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const requestId = getRequestId(request);

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const body: ErrorResponseBody = {
      error: { code: 'INTERNAL_ERROR', message: '', requestId },
    };

    if (exception instanceof HttpException && status < 500) {
      const payload = exception.getResponse();
      if (isAppErrorPayload(payload)) {
        body.error = { ...payload, requestId };
      } else {
        const fallback = DEFAULT_CODES[status] ?? {
          code: 'ERROR',
          message: '요청을 처리할 수 없어요.',
        };
        body.error = { ...fallback, requestId };
      }
    } else {
      this.logger.error(
        `[${requestId}] ${request.method} ${request.path} 처리 중 오류`,
        exception instanceof Error ? exception.stack : String(exception),
      );
      body.error = {
        code: 'INTERNAL_ERROR',
        message: '일시적인 오류가 발생했어요. 잠시 후 다시 시도해주세요.',
        requestId,
      };
    }

    response.status(status).json(body);
  }
}
