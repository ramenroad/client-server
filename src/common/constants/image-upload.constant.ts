import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

// 업로드 정책 상한 (초과 시 CommonService에서 400과 안내 메시지 반환)
export const MAX_IMAGE_SIZE = 5_000_000; // 5MB

// 리뷰 이미지 최대 장수 (게시글과 동일)
export const MAX_REVIEW_IMAGE_COUNT = 10;

// 변환 결과 이미지의 긴 변 최대 길이(px). 더 크면 비율 유지하며 축소
export const MAX_IMAGE_DIMENSION = 2048;

// 디코딩 허용 최대 픽셀 수. 작은 용량으로 거대한 해상도를 만드는 이미지가 메모리를 과도하게 쓰지 않도록 제한
export const MAX_INPUT_PIXELS = 8192 * 8192;

// multer 단계의 메모리 보호용 상한.
// 정책 상한(5MB, 게시글 10장)보다 약간 여유를 두어 기존 400 응답과 메시지가 그대로 나가게 하고,
// 그보다 훨씬 큰 요청만 업로드를 끝까지 받기 전에 끊는다.
export const IMAGE_UPLOAD_OPTIONS: MulterOptions = {
  limits: {
    fileSize: 6_000_000,
    files: 15,
  },
};
