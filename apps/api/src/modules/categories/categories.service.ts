import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import { AppException } from '../../common/errors/app.exception.js';
import { Category } from './category.entity.js';

export interface AttributeView {
  id: string;
  code: string;
  label: string;
  minValue: number;
  maxValue: number;
  displayOrder: number;
  isActive: boolean;
}

export interface CategoryView {
  id: string;
  code: string;
  name: string;
  icon: string;
  isActive: boolean;
  attributes: AttributeView[];
}

@Injectable()
export class CategoriesService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * 카테고리와 세부 평가 항목 (FR-002). 기본은 활성만.
   * includeInactive는 기존 기록 표시용으로 비활성 카테고리·항목까지 돌려준다.
   */
  async list(options: { includeInactive: boolean }): Promise<CategoryView[]> {
    const categories = await this.dataSource.getRepository(Category).find({
      where: options.includeInactive ? {} : { isActive: true },
      relations: { attributes: true },
      order: { displayOrder: 'ASC', attributes: { displayOrder: 'ASC' } },
    });
    return categories.map((category) => ({
      id: category.id,
      code: category.code,
      name: category.name,
      icon: category.icon,
      isActive: category.isActive,
      attributes: category.attributes
        .filter((attribute) => options.includeInactive || attribute.isActive)
        .map((attribute) => ({
          id: attribute.id,
          code: attribute.code,
          label: attribute.label,
          minValue: attribute.minValue,
          maxValue: attribute.maxValue,
          displayOrder: attribute.displayOrder,
          isActive: attribute.isActive,
        })),
    }));
  }

  /** 코드로 카테고리를 찾는다. 없으면 null */
  findByCode(code: string, manager?: EntityManager): Promise<Category | null> {
    return (manager ?? this.dataSource.manager).findOne(Category, {
      where: { code },
    });
  }

  /**
   * 새 입력에 쓸 카테고리. 없으면 VALIDATION_FAILED, 비활성이면 CATEGORY_INACTIVE (FR-002).
   */
  async requireActiveByCode(
    code: string,
    manager?: EntityManager,
  ): Promise<Category> {
    const category = await this.findByCode(code, manager);
    if (!category) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_FAILED',
        '입력값을 확인해주세요.',
        [{ field: 'categoryCode', message: '없는 카테고리예요.' }],
      );
    }
    if (!category.isActive) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        'CATEGORY_INACTIVE',
        '아직 기록할 수 없는 카테고리예요.',
      );
    }
    return category;
  }
}
