/**
 * 레벨/XP 정책 상수
 *
 * - 수치를 바꾼 뒤에는 `scripts/backfill-level.ts`로 전체 유저의 exp/level을 다시 계산해야 한다.
 * - 프론트는 GET /level/policy 로 이 값을 받아서 쓰므로, 앱 배포 없이 정책을 조정할 수 있다.
 */

export enum ExpAction {
  REVIEW_CREATE = 'REVIEW_CREATE',
  BOARD_CREATE = 'BOARD_CREATE',
  COMMENT_CREATE = 'COMMENT_CREATE',
  BOARD_LIKE_RECEIVED = 'BOARD_LIKE_RECEIVED',
}

export enum ExpBlockedReason {
  DAILY_LIMIT = 'DAILY_LIMIT',
  RAMENYA_COOLDOWN = 'RAMENYA_COOLDOWN',
}

/** 레벨 L 달성에 필요한 누적 XP = floor(BASE * (L - 1) ^ EXPONENT) */
export const LEVEL_CURVE = {
  BASE: 30,
  EXPONENT: 1.4,
} as const;

export const REVIEW_EXP = {
  BASE: 30,
  MIN_LENGTH: 20,
  PHOTO_BONUS: 10,
  LONG_TEXT_BONUS: 10,
  LONG_TEXT_LENGTH: 100,
  /** 같은 매장 리뷰는 이 기간 안에 한 번만 XP 지급 */
  SAME_RAMENYA_COOLDOWN_DAYS: 30,
} as const;

export const BOARD_EXP = {
  AMOUNT: 10,
  MIN_LENGTH: 20,
} as const;

export const COMMENT_EXP = {
  AMOUNT: 2,
  MIN_LENGTH: 5,
} as const;

export const BOARD_LIKE_EXP = {
  AMOUNT: 1,
} as const;

/** 하루(KST)에 XP를 받을 수 있는 최대 건수 (null: 제한 없음) */
export const DAILY_LIMIT_COUNT: Record<ExpAction, number | null> = {
  [ExpAction.REVIEW_CREATE]: null,
  [ExpAction.BOARD_CREATE]: 3,
  [ExpAction.COMMENT_CREATE]: 10,
  [ExpAction.BOARD_LIKE_RECEIVED]: 10,
};

export type LevelBadgeStyle = 'tint' | 'solid' | 'master' | 'legend';

export interface LevelTier {
  /** 이 구간이 시작되는 레벨 (포함) */
  minLevel: number;
  /** 배지 기본 색 */
  color: string;
  /** solid 스타일일 때 글자색 */
  solidTextColor: string;
  /** 테두리 색 (master/legend) */
  borderColor?: string;
  /** 아이콘 (master/legend) */
  icon?: 'flame' | 'crown';
}

/**
 * 10레벨마다 색이 바뀌고, 구간의 x0~x4는 tint(연한 배지), x5~x9는 solid(진한 배지).
 * 90~99는 항상 solid, 100 이상은 master, 200 이상은 legend.
 */
export const LEVEL_TIERS: LevelTier[] = [
  { minLevel: 1, color: '#5F6670', solidTextColor: '#FFFFFF' },
  { minLevel: 10, color: '#15803D', solidTextColor: '#FFFFFF' },
  { minLevel: 20, color: '#0F766E', solidTextColor: '#FFFFFF' },
  { minLevel: 30, color: '#1D4ED8', solidTextColor: '#FFFFFF' },
  { minLevel: 40, color: '#6D28D9', solidTextColor: '#FFFFFF' },
  { minLevel: 50, color: '#BE185D', solidTextColor: '#FFFFFF' },
  { minLevel: 60, color: '#B91C1C', solidTextColor: '#FFFFFF' },
  { minLevel: 70, color: '#E85500', solidTextColor: '#FFFFFF' },
  { minLevel: 80, color: '#A16207', solidTextColor: '#FFFFFF' },
  { minLevel: 90, color: '#1F2937', solidTextColor: '#F5C56B' },
  {
    minLevel: 100,
    color: '#111111',
    solidTextColor: '#FFFFFF',
    borderColor: '#FF5E00',
    icon: 'flame',
  },
  {
    minLevel: 200,
    color: '#111111',
    solidTextColor: '#FFD27A',
    borderColor: '#FFD27A',
    icon: 'crown',
  },
];

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
