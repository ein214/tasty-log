import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { QueryBoolean } from '../../common/validation/transforms.js';
import { CategoriesService, type CategoryView } from './categories.service.js';

export class ListCategoriesQueryDto {
  @ApiPropertyOptional({
    description: '비활성 카테고리·항목 포함 (기존 기록 표시용)',
  })
  @IsOptional()
  @QueryBoolean()
  @IsBoolean({ message: 'true 또는 false여야 해요.' })
  includeInactive?: boolean;
}

@ApiTags('categories')
@ApiCookieAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: '카테고리와 세부 평가 항목' })
  async list(
    @Query() query: ListCategoriesQueryDto,
  ): Promise<{ items: CategoryView[] }> {
    return {
      items: await this.categories.list({
        includeInactive: query.includeInactive ?? false,
      }),
    };
  }
}
