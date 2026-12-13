import {
  calcLevel,
  calcReviewExp,
  countChars,
  getKstDateKey,
  getLevelBadgeStyle,
  getLevelProgress,
  getLevelTier,
  requiredExp,
} from '../level.utils';

describe('level.utils', () => {
  describe('requiredExp / calcLevel', () => {
    it('레벨 곡선 기준값', () => {
      expect(requiredExp(1)).toBe(0);
      expect(requiredExp(2)).toBe(30);
      expect(requiredExp(10)).toBe(650);
      expect(requiredExp(50)).toBe(6972);
      expect(requiredExp(100)).toBe(18664);
    });

    it('경계값에서 정확히 레벨이 바뀐다', () => {
      for (let level = 1; level <= 500; level++) {
        const need = requiredExp(level);
        expect(calcLevel(need)).toBe(level);
        if (need > 0) expect(calcLevel(need - 1)).toBe(level - 1);
      }
    });

    it('0 이하나 비정상 값은 1레벨', () => {
      expect(calcLevel(0)).toBe(1);
      expect(calcLevel(-10)).toBe(1);
      expect(calcLevel(undefined as unknown as number)).toBe(1);
    });

    it('레벨당 필요 XP는 점점 늘어난다 (소수점 버림 오차 1 허용)', () => {
      for (let level = 2; level < 300; level++) {
        const step = requiredExp(level + 1) - requiredExp(level);
        const prevStep = requiredExp(level) - requiredExp(level - 1);
        expect(step).toBeGreaterThanOrEqual(prevStep - 1);
      }
    });
  });

  it('getLevelProgress', () => {
    expect(getLevelProgress(700)).toEqual({
      level: 10,
      exp: 700,
      currentLevelExp: 650,
      nextLevelExp: requiredExp(11),
    });
    expect(getLevelProgress(-5).exp).toBe(0);
  });

  describe('calcReviewExp', () => {
    const text = (n: number) => '가'.repeat(n);

    it('20자 미만은 0XP', () => {
      expect(calcReviewExp(text(19), 3)).toBe(0);
    });

    it('공백은 글자 수에 포함하지 않는다', () => {
      expect(countChars(' 가 나 \n다 ')).toBe(3);
      expect(calcReviewExp(`${text(10)}${' '.repeat(50)}`, 0)).toBe(0);
    });

    it('기본 30, 사진 +10, 100자 +10', () => {
      expect(calcReviewExp(text(20), 0)).toBe(30);
      expect(calcReviewExp(text(20), 1)).toBe(40);
      expect(calcReviewExp(text(100), 0)).toBe(40);
      expect(calcReviewExp(text(100), 2)).toBe(50);
    });
  });

  it('배지 스타일', () => {
    expect(getLevelBadgeStyle(1)).toBe('tint');
    expect(getLevelBadgeStyle(5)).toBe('solid');
    expect(getLevelBadgeStyle(14)).toBe('tint');
    expect(getLevelBadgeStyle(15)).toBe('solid');
    expect(getLevelBadgeStyle(90)).toBe('solid');
    expect(getLevelBadgeStyle(100)).toBe('master');
    expect(getLevelBadgeStyle(250)).toBe('legend');
    expect(getLevelTier(37).minLevel).toBe(30);
    expect(getLevelTier(999).minLevel).toBe(200);
  });

  it('KST 날짜 키', () => {
    // UTC 2026-12-13 15:00 = KST 2026-12-14 00:00
    expect(getKstDateKey(new Date('2026-12-13T14:59:59Z'))).toBe('2026-12-13');
    expect(getKstDateKey(new Date('2026-12-13T15:00:00Z'))).toBe('2026-12-14');
  });
});
