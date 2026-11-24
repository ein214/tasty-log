import { EnableExtensions1764000000000 } from './1764000000000-EnableExtensions.js';

/**
 * 실행 순서대로 등록한다. 파일 glob 대신 명시적 목록을 쓰는 이유:
 * Vitest·TypeORM CLI·빌드 산출물 어디서 실행해도 .ts/.js 확장자 해석 문제 없이 동일하게 동작한다.
 */
export const migrations = [EnableExtensions1764000000000];
