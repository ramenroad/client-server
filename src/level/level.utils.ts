import {
  BOARD_EXP,
  COMMENT_EXP,
  KST_OFFSET_MS,
  LEVEL_CURVE,
  LEVEL_TIERS,
  LevelBadgeStyle,
  REVIEW_EXP,
} from './level.constants';

/** 레벨 L에 도달하는 데 필요한 누적 XP */
export function requiredExp(level: number): number {
  if (level <= 1) return 0;
  return Math.floor(
    LEVEL_CURVE.BASE * Math.pow(level - 1, LEVEL_CURVE.EXPONENT),
  );
}

/** 누적 XP로 레벨 계산 (상한 없음) */
export function calcLevel(exp: number): number {
  if (!exp || exp < LEVEL_CURVE.BASE) return 1;

  // 역함수로 근삿값을 구한 뒤, 부동소수점 오차를 정수 비교로 보정한다.
  let level =
    Math.floor(Math.pow(exp / LEVEL_CURVE.BASE, 1 / LEVEL_CURVE.EXPONENT)) + 1;
  while (level > 1 && requiredExp(level) > exp) level--;
  while (requiredExp(level + 1) <= exp) level++;
  return level;
}

export interface LevelProgress {
  level: number;
  exp: number;
  /** 현재 레벨 시작 XP */
  currentLevelExp: number;
  /** 다음 레벨 시작 XP */
  nextLevelExp: number;
}

export function getLevelProgress(exp: number): LevelProgress {
  const safeExp = Math.max(0, exp || 0);
  const level = calcLevel(safeExp);
  return {
    level,
    exp: safeExp,
    currentLevelExp: requiredExp(level),
    nextLevelExp: requiredExp(level + 1),
  };
}

export function getLevelBadgeStyle(level: number): LevelBadgeStyle {
  if (level >= 200) return 'legend';
  if (level >= 100) return 'master';
  if (level >= 90) return 'solid';
  return level % 10 >= 5 ? 'solid' : 'tint';
}

export function getLevelTier(level: number) {
  let tier = LEVEL_TIERS[0];
  for (const t of LEVEL_TIERS) {
    if (level >= t.minLevel) tier = t;
  }
  return tier;
}

/** 한국시간 기준 날짜 키 (YYYY-MM-DD) */
export function getKstDateKey(date: Date = new Date()): string {
  return new Date(date.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 공백을 제외한 글자 수 (공백 채우기 어뷰징 방지) */
export function countChars(text: string | undefined | null): number {
  return (text ?? '').replace(/\s/g, '').length;
}

/** 리뷰 XP (본문 최소 길이 미만이면 0) */
export function calcReviewExp(reviewText: string, imageCount: number): number {
  const length = countChars(reviewText);
  if (length < REVIEW_EXP.MIN_LENGTH) return 0;

  let amount = REVIEW_EXP.BASE;
  if (imageCount > 0) amount += REVIEW_EXP.PHOTO_BONUS;
  if (length >= REVIEW_EXP.LONG_TEXT_LENGTH)
    amount += REVIEW_EXP.LONG_TEXT_BONUS;
  return amount;
}

export function isBoardEligible(body: string): boolean {
  return countChars(body) >= BOARD_EXP.MIN_LENGTH;
}

export function isCommentEligible(body: string): boolean {
  return countChars(body) >= COMMENT_EXP.MIN_LENGTH;
}
