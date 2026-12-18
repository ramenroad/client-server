import { currentThumbnailUrls } from '../ramenya.utils';

describe('currentThumbnailUrls', () => {
  it('thumbnailUrls가 있으면 그대로 돌려준다', () => {
    expect(
      currentThumbnailUrls({ thumbnailUrl: 'a', thumbnailUrls: ['a', 'b'] }),
    ).toEqual(['a', 'b']);
  });

  it('구버전 매장은 thumbnailUrl 한 장을 목록으로 본다', () => {
    expect(
      currentThumbnailUrls({ thumbnailUrl: 'a', thumbnailUrls: [] }),
    ).toEqual(['a']);
    expect(currentThumbnailUrls({ thumbnailUrl: 'a' })).toEqual(['a']);
  });

  it('대표 사진이 없으면 빈 배열', () => {
    expect(currentThumbnailUrls({})).toEqual([]);
    expect(currentThumbnailUrls({ thumbnailUrls: [] })).toEqual([]);
  });
});
