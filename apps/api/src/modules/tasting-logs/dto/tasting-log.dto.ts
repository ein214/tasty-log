import {
  COUNTRY_CODES,
  MAX_ATTRIBUTES_PER_LOG,
  PRICE_AMOUNT_MAX,
  PURCHASE_PLACE_MAX_LENGTH,
  REVIEW_TEXT_MAX_LENGTH,
} from '@tasty-log/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import {
  IsRating,
  IsZonedDateTime,
} from '../../../common/validation/decorators.js';
import {
  CATEGORY_CODE_MESSAGE,
  CATEGORY_CODE_PATTERN,
  ProductFieldsDto,
} from '../../products/dto/product.dto.js';

/** 문자열은 앞뒤 공백 제거, 비면 null(=미입력·지우기). undefined는 그대로(PATCH의 "변경 없음") */
const TrimToNull = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  });

/** 국가·통화: 대문자화, 빈 문자열은 null */
const UpperCodeOrNull = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim().toUpperCase();
    return trimmed === '' ? null : trimmed;
  });

const RATING_MESSAGE = '평점은 0.5~5.0 사이 0.5 단위여야 해요.';

/** null도 "입력됨"으로 보고 검증한다 (null로 지울 수 없는 필드용) */
const isPresent = (_: object, value: unknown): boolean => value !== undefined;
/** null은 "지우기"라 검증하지 않는다 */
const isFilled = (_: object, value: unknown): boolean =>
  value !== undefined && value !== null;

export class AttributeInputDto {
  @ApiProperty({ example: 'nuttiness' })
  @IsString({ message: '세부 항목 코드를 입력해주세요.' })
  @Matches(/^[a-z][a-z_]{0,29}$/, {
    message: '세부 항목 코드 형식이 올바르지 않아요.',
  })
  code!: string;

  @ApiProperty({ example: 4, minimum: 1, maximum: 5 })
  @IsInt({ message: '세부 평가는 정수여야 해요.' })
  value!: number;
}

/** POST와 PATCH가 공유하는 평가 필드 */
class TastingLogFieldsDto {
  @ApiPropertyOptional({
    example: 'milk',
    description: '새 제품(product) 입력 시 필수',
  })
  @ValidateIf(isPresent)
  @IsString({ message: CATEGORY_CODE_MESSAGE })
  @Matches(CATEGORY_CODE_PATTERN, { message: CATEGORY_CODE_MESSAGE })
  categoryCode?: string;

  @ApiPropertyOptional({
    type: () => ProductFieldsDto,
    description: '새 제품 또는 기존 제품 찾기',
  })
  @ValidateIf(isPresent)
  @IsDefined({ message: '제품 정보를 입력해주세요.' })
  @ValidateNested()
  @Type(() => ProductFieldsDto)
  product?: ProductFieldsDto;

  @ApiPropertyOptional({ format: 'uuid', description: '기존 제품 재평가' })
  @ValidateIf(isPresent)
  @IsUUID('all', { message: '제품 ID 형식이 올바르지 않아요.' })
  productId?: string;

  @ApiPropertyOptional({ maxLength: REVIEW_TEXT_MAX_LENGTH, nullable: true })
  @TrimToNull()
  @ValidateIf(isFilled)
  @IsString({ message: '메모는 문자열이어야 해요.' })
  @MaxLength(REVIEW_TEXT_MAX_LENGTH, {
    message: `메모는 ${REVIEW_TEXT_MAX_LENGTH}자 이하로 입력해주세요.`,
  })
  reviewText?: string | null;

  @ApiPropertyOptional({
    example: '2026-11-24T06:30:00.000Z',
    description: '생략 시 현재 시각',
  })
  @ValidateIf(isPresent)
  @IsZonedDateTime({ message: '평가 시각 형식이 올바르지 않아요.' })
  tastedAt?: string;

  @ApiPropertyOptional({ example: 'JP', nullable: true })
  @UpperCodeOrNull()
  @ValidateIf(isFilled)
  @IsIn(COUNTRY_CODES, { message: '국가 코드가 올바르지 않아요.' })
  purchaseCountryCode?: string | null;

  @ApiPropertyOptional({ maxLength: PURCHASE_PLACE_MAX_LENGTH, nullable: true })
  @TrimToNull()
  @ValidateIf(isFilled)
  @IsString({ message: '구매 장소는 문자열이어야 해요.' })
  @MaxLength(PURCHASE_PLACE_MAX_LENGTH, {
    message: `구매 장소는 ${PURCHASE_PLACE_MAX_LENGTH}자 이하로 입력해주세요.`,
  })
  purchasePlace?: string | null;

  @ApiPropertyOptional({
    example: 238,
    description: '소수 없는 정수 (D-17)',
    nullable: true,
  })
  @ValidateIf(isFilled)
  @IsInt({ message: '가격은 0 이상의 정수로 입력해주세요.' })
  @Min(0, { message: '가격은 0 이상의 정수로 입력해주세요.' })
  @Max(PRICE_AMOUNT_MAX, { message: '가격이 너무 커요.' })
  priceAmount?: number | null;

  @ApiPropertyOptional({ example: 'JPY', nullable: true })
  @UpperCodeOrNull()
  @ValidateIf(isFilled)
  @IsString({ message: '통화 코드가 올바르지 않아요.' })
  @Matches(/^[A-Z]{3}$/, { message: '통화 코드가 올바르지 않아요.' })
  currencyCode?: string | null;

  @ApiPropertyOptional({
    type: [AttributeInputDto],
    description: '생략 = Quick Review',
  })
  @ValidateIf(isPresent)
  @IsArray({ message: '세부 평가 형식이 올바르지 않아요.' })
  @ArrayMaxSize(MAX_ATTRIBUTES_PER_LOG, {
    message: '세부 평가 항목이 너무 많아요.',
  })
  @ValidateNested({ each: true })
  @Type(() => AttributeInputDto)
  attributes?: AttributeInputDto[];
}

export class CreateTastingLogDto extends TastingLogFieldsDto {
  @ApiProperty({
    format: 'uuid',
    description: '폼 1회당 1개. 재전송 시 같은 값 (멱등 키)',
  })
  @IsUUID('all', { message: '요청 ID 형식이 올바르지 않아요.' })
  clientRequestId!: string;

  @ApiProperty({ example: 4.5 })
  @IsRating({ message: RATING_MESSAGE })
  rating!: number;
}

export class UpdateTastingLogDto extends TastingLogFieldsDto {
  @ApiPropertyOptional({ example: 4.5 })
  @ValidateIf(isPresent)
  @IsRating({ message: RATING_MESSAGE })
  rating?: number;
}

export class ListTastingLogsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: 'milk' })
  @IsOptional()
  @IsString({ message: CATEGORY_CODE_MESSAGE })
  @Matches(CATEGORY_CODE_PATTERN, { message: CATEGORY_CODE_MESSAGE })
  categoryCode?: string;

  @ApiPropertyOptional({ format: 'uuid', description: '제품별 이력' })
  @IsOptional()
  @IsUUID('all', { message: '제품 ID 형식이 올바르지 않아요.' })
  productId?: string;
}
