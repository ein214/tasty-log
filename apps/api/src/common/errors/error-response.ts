/** API 공통 에러 응답 형식 — docs/03-api.md §1 */
export interface ErrorDetail {
  field?: string;
  message: string;
}

export interface ErrorResponseBody {
  error: {
    code: string;
    message: string;
    details?: ErrorDetail[];
    requestId?: string;
  };
}

/** 도메인 코드와 사용자용 한국어 메시지를 담는 HTTP 예외 payload */
export interface AppErrorPayload {
  code: string;
  message: string;
  details?: ErrorDetail[];
}
