/** API 응답 중 웹이 쓰는 부분 (docs/03-api.md). 원천은 API의 Swagger */

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface Photo {
  id: string;
  thumbnailUrl: string;
  url: string;
  width: number;
  height: number;
}

export interface TastingLog {
  id: string;
  product: {
    id: string;
    name: string;
    brand: string | null;
    category: { code: string; name: string };
  };
  rating: number;
  reviewText: string | null;
  tastedAt: string;
  purchaseCountryCode: string | null;
  purchasePlace: string | null;
  priceAmount: number | null;
  currencyCode: string | null;
  attributes: {
    code: string;
    label: string;
    value: number;
    minValue: number;
    maxValue: number;
  }[];
  photos: Photo[];
  isRepresentative: boolean;
  createdAt: string;
}

export interface Category {
  code: string;
  name: string;
  icon: string;
  attributes: {
    code: string;
    label: string;
    minValue: number;
    maxValue: number;
  }[];
}

export interface ProductSummary {
  id: string;
  name: string;
  brand: string | null;
}

export interface ProductDetail {
  product: ProductSummary;
  tastingLogs: { id: string; rating: number; tastedAt: string }[];
  representativeTastingLogId: string | null;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: { field?: string; message: string }[];
  };
}
