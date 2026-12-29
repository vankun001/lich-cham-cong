import { describe, it, expect } from 'vitest';
import {
  formatLocalDateKey,
  parseDateKey,
  solarToLunar,
  lunarToSolar,
  getDaysInLunarMonth,
  getCanChiYear,
  getCanChiMonth,
  getCanChiDay,
  getVietnameseHoliday,
} from '../src/shared/lunar';

describe('Vietnamese Lunar Calendar (UTC+7 Ho Ngoc Duc)', () => {
  it('formats local date keys without UTC drift', () => {
    // 00:15 local time should stay on the same local date
    const earlyMorning = new Date(2026, 11, 29, 0, 15, 0);
    expect(formatLocalDateKey(earlyMorning)).toBe('2026-12-29');
    expect(parseDateKey('2026-12-29')).toEqual({ year: 2026, month: 12, day: 29 });
  });

  it('converts known Tet dates accurately in UTC+7', () => {
    // Tet At Ty 2025: Jan 29, 2025
    expect(solarToLunar(2025, 1, 29)).toEqual({
      day: 1,
      month: 1,
      year: 2025,
      isLeap: false,
    });

    // Tet Binh Ngo 2026: Feb 17, 2026
    expect(solarToLunar(2026, 2, 17)).toEqual({
      day: 1,
      month: 1,
      year: 2026,
      isLeap: false,
    });

    // Tet Dinh Mui 2027: Feb 6, 2027
    expect(solarToLunar(2027, 2, 6)).toEqual({
      day: 1,
      month: 1,
      year: 2027,
      isLeap: false,
    });
  });

  it('handles leap lunar months accurately (2025 leap month 6)', () => {
    // 2025 has a leap 6th lunar month starting July 25, 2025
    expect(solarToLunar(2025, 7, 25)).toEqual({
      day: 1,
      month: 6,
      year: 2025,
      isLeap: true,
    });
    expect(lunarToSolar(2025, 6, 1, true)).toEqual({
      year: 2025,
      month: 7,
      day: 25,
    });
  });

  it('round-trips solar <-> lunar conversions', () => {
    const solar = lunarToSolar(2026, 1, 1, false);
    expect(solar).toEqual({ year: 2026, month: 2, day: 17 });
    const lunar = solarToLunar(solar!.year, solar!.month, solar!.day);
    expect(lunar).toEqual({ year: 2026, month: 1, day: 1, isLeap: false });
  });

  it('computes days in a lunar month (29 or 30)', () => {
    const days = getDaysInLunarMonth(2026, 1, false);
    expect([29, 30]).toContain(days);
    // Day 30 in a 29-day month should return null from lunarToSolar
    if (days === 29) {
      expect(lunarToSolar(2026, 1, 30, false)).toBeNull();
    } else {
      expect(lunarToSolar(2026, 1, 30, false)).not.toBeNull();
    }
  });

  it('computes Can Chi year, month, and day in Vietnamese', () => {
    expect(getCanChiYear(2025)).toBe('Ất Tỵ');
    expect(getCanChiYear(2026)).toBe('Bính Ngọ');
    expect(getCanChiMonth(2026, 1)).toBe('Canh Dần');
    expect(getCanChiDay(2026, 2, 17)).toMatch(/^[A-Za-zÀ-ỹ]+ [A-Za-zÀ-ỹ]+$/);
  });

  it('identifies major Vietnamese solar and lunar holidays', () => {
    expect(
      getVietnameseHoliday(
        { year: 2026, month: 2, day: 17 },
        { year: 2026, month: 1, day: 1, isLeap: false }
      )
    ).toBe('Tết Nguyên Đán');

    expect(
      getVietnameseHoliday(
        { year: 2026, month: 4, day: 26 },
        { year: 2026, month: 3, day: 10, isLeap: false }
      )
    ).toBe('Giỗ Tổ Hùng Vương');

    expect(
      getVietnameseHoliday(
        { year: 2026, month: 9, day: 2 },
        solarToLunar(2026, 9, 2)
      )
    ).toBe('Quốc Khánh 2/9');
  });
});
