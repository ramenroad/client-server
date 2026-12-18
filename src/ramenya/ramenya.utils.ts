/**
 * 매장의 대표 사진 목록을 돌려준다.
 * thumbnailUrls가 생기기 전에 등록된 매장은 thumbnailUrl 한 장을 목록으로 본다.
 */
export function currentThumbnailUrls(ramenya: {
  thumbnailUrl?: string;
  thumbnailUrls?: string[];
}): string[] {
  if (ramenya.thumbnailUrls && ramenya.thumbnailUrls.length > 0) {
    return ramenya.thumbnailUrls;
  }
  return ramenya.thumbnailUrl ? [ramenya.thumbnailUrl] : [];
}
