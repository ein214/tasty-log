/** 업로드 전 긴 변 (서버가 다시 2048로 줄인다). 큰 원본·HEIC를 JPEG로 바꿔 전송량과 실패를 줄인다 (R-01, R-10) */
const MAX_EDGE = 2560;

/**
 * 브라우저에서 사진을 줄여 JPEG로 바꾼다. 캔버스로 다시 그려 EXIF도 함께 빠진다.
 * 브라우저가 열 수 없는 형식이면 원본을 그대로 보내 서버가 판단하게 한다.
 */
export async function resizeForUpload(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) =>
    canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.9),
  );
}
