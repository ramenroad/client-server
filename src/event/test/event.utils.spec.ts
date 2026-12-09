import {
  computeEventProgress,
  kstEndOfDay,
  kstStartOfDay,
  toKstDateString,
} from '../event.utils';

describe('event.utils', () => {
  it('KST 날짜를 하루의 시작과 끝 시각으로 바꾼다', () => {
    expect(kstStartOfDay('2026-12-14').toISOString()).toBe(
      '2026-12-13T15:00:00.000Z',
    );
    expect(kstEndOfDay('2026-12-14').toISOString()).toBe(
      '2026-12-14T14:59:59.999Z',
    );
  });

  it('존재하지 않는 날짜는 null', () => {
    expect(kstStartOfDay('2026-02-30')).toBeNull();
    expect(kstEndOfDay('2026-13-01')).toBeNull();
  });

  it('저장된 시각을 KST 날짜로 되돌린다', () => {
    expect(toKstDateString(kstStartOfDay('2026-12-14'))).toBe('2026-12-14');
    expect(toKstDateString(kstEndOfDay('2026-12-14'))).toBe('2026-12-14');
  });

  it('진행 상태를 계산한다', () => {
    const start = kstStartOfDay('2026-12-14');
    const end = kstEndOfDay('2026-12-16');
    const at = (iso: string) => new Date(iso);

    expect(
      computeEventProgress(start, end, at('2026-12-13T23:59:59+09:00')),
    ).toBe('UPCOMING');
    expect(
      computeEventProgress(start, end, at('2026-12-16T23:59:59+09:00')),
    ).toBe('ONGOING');
    expect(
      computeEventProgress(start, end, at('2026-12-17T00:00:00+09:00')),
    ).toBe('ENDED');
    expect(
      computeEventProgress(start, undefined, at('2027-12-17T00:00:00+09:00')),
    ).toBe('ONGOING');
  });
});
