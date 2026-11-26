import sharp from 'sharp';

/** 본 이미지·썸네일 긴 변 (docs/03-api.md §2.7) */
const FULL_SIZE = 2048;
const THUMB_SIZE = 400;
/** 압축 폭탄 방지: 디코딩할 최대 픽셀 수 (약 8000×5000) */
const MAX_INPUT_PIXELS = 40_000_000;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);

export class UnsupportedImageError extends Error {}

export interface RenderedImage {
  data: Buffer;
  width: number;
  height: number;
}

/**
 * 업로드 원본을 실제로 디코딩해 형식을 확인하고(확장자·Content-Type은 믿지 않음),
 * 회전 보정 후 메타데이터(EXIF 위치정보 등)를 버린 WebP 본 이미지·썸네일을 만든다.
 * sharp는 출력에 메타데이터를 넣지 않는 것이 기본이다.
 */
export async function processPhoto(
  input: Buffer,
): Promise<{ full: RenderedImage; thumb: RenderedImage }> {
  const options = { limitInputPixels: MAX_INPUT_PIXELS };
  try {
    const { format } = await sharp(input, options).metadata();
    if (!format || !ALLOWED_FORMATS.has(format))
      throw new UnsupportedImageError();

    const render = async (size: number): Promise<RenderedImage> => {
      const { data, info } = await sharp(input, options)
        .rotate()
        .resize({
          width: size,
          height: size,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .toBuffer({ resolveWithObject: true });
      return { data, width: info.width, height: info.height };
    };
    const [full, thumb] = await Promise.all([
      render(FULL_SIZE),
      render(THUMB_SIZE),
    ]);
    return { full, thumb };
  } catch (error) {
    // 깨진 파일·지원하지 않는 형식·픽셀 한도 초과는 모두 "읽을 수 없는 사진"
    if (error instanceof UnsupportedImageError) throw error;
    throw new UnsupportedImageError();
  }
}
