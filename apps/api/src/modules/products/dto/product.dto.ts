import {
  COUNTRY_CODES,
  PRODUCT_BRAND_MAX_LENGTH,
  PRODUCT_NAME_MAX_LENGTH,
  SEARCH_QUERY_MAX_LENGTH,
} from '@tasty-log/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import { CharLength } from '../../../common/validation/decorators.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import {
  Trim,
  TrimToNull,
  UpperCodeOrNull,
} from '../../../common/validation/transforms.js';

export const CATEGORY_CODE_PATTERN = /^[a-z][a-z_]{0,29}$/;
export const CATEGORY_CODE_MESSAGE = '카테고리 코드 형식이 올바르지 않아요.';

export class SearchProductsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 'milk' })
  @IsOptional()
  @IsString({ message: CATEGORY_CODE_MESSAGE })
  @Matches(CATEGORY_CODE_PATTERN, { message: CATEGORY_CODE_MESSAGE })
  categoryCode?: string;

  @ApiPropertyOptional({
    description: '제품명·브랜드 부분 일치',
    example: '메이지',
  })
  @IsOptional()
  @TrimToNull()
  @IsString({ message: '검색어는 문자열이어야 해요.' })
  @CharLength(0, SEARCH_QUERY_MAX_LENGTH, {
    message: `검색어는 ${SEARCH_QUERY_MAX_LENGTH}자 이하로 입력해주세요.`,
  })
  q?: string | null;
}

/** 제품 식별·표시 필드. 평가 작성의 `product`에서도 같은 규칙을 쓴다 */
export class ProductFieldsDto {
  @ApiProperty({
    example: '메이지 오이시이 우유',
    maxLength: PRODUCT_NAME_MAX_LENGTH,
  })
  @Trim()
  @IsString({ message: '제품명을 입력해주세요.' })
  @CharLength(1, PRODUCT_NAME_MAX_LENGTH, {
    message: `제품명은 1~${PRODUCT_NAME_MAX_LENGTH}자로 입력해주세요.`,
  })
  name!: string;

  @ApiPropertyOptional({
    example: '메이지',
    maxLength: PRODUCT_BRAND_MAX_LENGTH,
  })
  @IsOptional()
  @TrimToNull()
  @IsString({ message: '브랜드는 문자열이어야 해요.' })
  @CharLength(0, PRODUCT_BRAND_MAX_LENGTH, {
    message: `브랜드는 ${PRODUCT_BRAND_MAX_LENGTH}자 이하로 입력해주세요.`,
  })
  brand?: string | null;

  @ApiPropertyOptional({
    description: '원산지 (ISO 3166-1 alpha-2)',
    example: 'JP',
  })
  @IsOptional()
  @UpperCodeOrNull()
  @IsIn(COUNTRY_CODES, { message: '국가 코드가 올바르지 않아요.' })
  originCountryCode?: string | null;
}

export class CreateProductDto extends ProductFieldsDto {
  @ApiProperty({ example: 'milk' })
  @IsString({ message: CATEGORY_CODE_MESSAGE })
  @Matches(CATEGORY_CODE_PATTERN, { message: CATEGORY_CODE_MESSAGE })
  categoryCode!: string;
}
