import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { processPhoto, UnsupportedImageError } from './image-processing.js';

function image(
  width: number,
  height: number,
  format: 'jpeg' | 'png' | 'webp' | 'gif' | 'tiff',
) {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 240, g: 200, b: 160 },
    },
  })
    .toFormat(format)
    .toBuffer();
}

describe('processPhoto', () => {
  it.each(['jpeg', 'png', 'webp'] as const)(
    '%s → WebP 본 이미지(2048)·썸네일(400)',
    async (format) => {
      const { full, thumb } = await processPhoto(
        await image(4000, 3000, format),
      );
      expect([full.width, full.height]).toEqual([2048, 1536]);
      expect([thumb.width, thumb.height]).toEqual([400, 300]);
      expect((await sharp(full.data).metadata()).format).toBe('webp');
      expect((await sharp(thumb.data).metadata()).format).toBe('webp');
    },
  );

  it('작은 이미지는 키우지 않는다', async () => {
    const { full, thumb } = await processPhoto(await image(300, 200, 'png'));
    expect([full.width, full.height]).toEqual([300, 200]);
    expect([thumb.width, thumb.height]).toEqual([300, 200]);
  });

  it('EXIF(위치정보 포함)를 지우고 회전 방향은 반영한다', async () => {
    // orientation 6 = 시계 방향 90° 회전해서 봐야 하는 사진
    const input = await sharp(await image(400, 200, 'jpeg'))
      .withMetadata({ orientation: 6 })
      .withExifMerge({
        IFD0: { Make: 'TestCam' },
        IFD3: { GPSLatitude: '37/1 33/1 0/1' },
      })
      .jpeg()
      .toBuffer();
    const before = await sharp(input).metadata();
    expect(before.orientation).toBe(6);
    expect(before.exif?.toString('latin1')).toContain('TestCam');

    const { full } = await processPhoto(input);
    const meta = await sharp(full.data).metadata();
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    expect([full.width, full.height]).toEqual([200, 400]);
  });

  it.each([
    ['GIF', () => image(10, 10, 'gif')],
    ['TIFF', () => image(10, 10, 'tiff')],
    ['텍스트', async () => Buffer.from('<html>not an image</html>')],
    ['잘린 JPEG', async () => (await image(500, 500, 'jpeg')).subarray(0, 200)],
  ])('%s 는 UnsupportedImageError', async (_, make) => {
    await expect(processPhoto(await make())).rejects.toBeInstanceOf(
      UnsupportedImageError,
    );
  });
});
