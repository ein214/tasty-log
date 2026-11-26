import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@tasty-log/shared';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/** 공통 페이지네이션 쿼리 (docs/03-api.md §1) */
export class PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '페이지는 1 이상의 정수여야 해요.' })
  @Min(1, { message: '페이지는 1 이상의 정수여야 해요.' })
  page: number = 1;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
    default: DEFAULT_PAGE_SIZE,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: `페이지 크기는 1~${MAX_PAGE_SIZE} 사이 정수여야 해요.` })
  @Min(1, { message: `페이지 크기는 1~${MAX_PAGE_SIZE} 사이 정수여야 해요.` })
  @Max(MAX_PAGE_SIZE, {
    message: `페이지 크기는 1~${MAX_PAGE_SIZE} 사이 정수여야 해요.`,
  })
  pageSize: number = DEFAULT_PAGE_SIZE;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export function pageOffset(
  query: Pick<PaginationQueryDto, 'page' | 'pageSize'>,
): number {
  return (query.page - 1) * query.pageSize;
}
