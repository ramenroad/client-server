export type EventProgress = 'UPCOMING' | 'ONGOING' | 'ENDED';

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 'YYYY-MM-DD'(KST) → 그날 00:00 KST. 존재하지 않는 날짜면 null */
export function kstStartOfDay(date: string): Date | null {
  const result = new Date(`${date}T00:00:00+09:00`);
  if (isNaN(result.getTime()) || toKstDateString(result) !== date) return null;
  return result;
}

/** 'YYYY-MM-DD'(KST) → 그날 23:59:59.999 KST. 존재하지 않는 날짜면 null */
export function kstEndOfDay(date: string): Date | null {
  const start = kstStartOfDay(date);
  return start ? new Date(start.getTime() + DAY_MS - 1) : null;
}

/** Date → 'YYYY-MM-DD'(KST) */
export function toKstDateString(date: Date): string {
  return new Date(date.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 현재 시각 기준 진행 상태. 종료일이 없으면 시작 후 계속 진행 중으로 본다. */
export function computeEventProgress(
  startDate: Date,
  endDate: Date | undefined,
  now: Date = new Date(),
): EventProgress {
  if (now < startDate) return 'UPCOMING';
  if (endDate && now > endDate) return 'ENDED';
  return 'ONGOING';
}
