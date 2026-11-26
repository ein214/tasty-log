import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AppException } from '../../common/errors/app.exception.js';
import type { Page } from '../../common/pagination/pagination.js';
import { type AuthContext, CurrentAuth } from '../auth/auth.decorators.js';
import { CreateProductDto, SearchProductsQueryDto } from './dto/product.dto.js';
import {
  type ProductDetail,
  ProductsService,
  type ProductSummary,
} from './products.service.js';

/** 형식이 틀린 ID도 "없음"으로 응답해 존재 여부를 드러내지 않는다 */
export const UuidParam = new ParseUUIDPipe({
  exceptionFactory: () => AppException.notFound(),
});

@ApiTags('products')
@ApiCookieAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: '내 제품 검색 (평가 작성 자동완성)' })
  search(
    @CurrentAuth() auth: AuthContext,
    @Query() query: SearchProductsQueryDto,
  ): Promise<Page<ProductSummary>> {
    return this.products.search(auth.userId, query);
  }

  @Post()
  @ApiOperation({
    summary: '제품 등록',
    description:
      '정규화 키가 같은 제품이 있으면 새로 만들지 않고 기존 제품을 200으로 돌려준다.',
  })
  async create(
    @CurrentAuth() auth: AuthContext,
    @Body() body: CreateProductDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ product: ProductSummary }> {
    const { id, created } = await this.products.findOrCreate(auth.userId, body);
    const product = await this.products.findSummary(auth.userId, id);
    if (!product) throw AppException.notFound();
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return { product };
  }

  @Get(':id')
  @ApiOperation({ summary: '제품 상세 + 평가 이력(최신순) + 대표 평가 ID' })
  detail(
    @CurrentAuth() auth: AuthContext,
    @Param('id', UuidParam) id: string,
  ): Promise<ProductDetail> {
    return this.products.getDetail(auth.userId, id);
  }
}
