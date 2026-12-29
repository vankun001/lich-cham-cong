import { describe, it, expect } from 'vitest';
import {
  ATTENDANCE_STATUS_LIST,
  getAttendanceStatusMeta,
  getMonthAttendanceRows,
  summarizeMonthAttendance,
  fillWorkdaysAsUnit,
} from '../src/shared/attendance';
import type { AttendanceRecord } from '../src/shared/types';

describe('Attendance domain logic (5 exact statuses)', () => {
  it('defines exactly 5 Vietnamese attendance statuses', () => {
    expect(ATTENDANCE_STATUS_LIST.map((s) => s.value)).toEqual([
      'unit',
      'business_trip',
      'training',
      'short_leave',
      'annual_leave',
    ]);
    expect(ATTENDANCE_STATUS_LIST.map((s) => s.label)).toEqual([
      'Làm việc tại đơn vị',
      'Công tác',
      'Tập huấn',
      'Nghỉ tranh thủ',
      'Nghỉ phép',
    ]);
    expect(getAttendanceStatusMeta('business_trip').label).toBe('Công tác');
  });

  it('builds full-month rows with weekday and Vietnamese lunar date', () => {
    const records: Record<string, AttendanceRecord> = {
      '2026-02-17': {
        status: 'annual_leave',
        note: 'Nghỉ Tết',
        updatedAt: '2026-02-17T08:00:00+07:00',
      },
    };
    const rows = getMonthAttendanceRows(2026, 2, records);
    expect(rows).toHaveLength(28);
    expect(rows[0].dateKey).toBe('2026-02-01');
    expect(rows[16].dateKey).toBe('2026-02-17');
    expect(rows[16].lunarLabel).toBe('1/1');
    expect(rows[16].record?.status).toBe('annual_leave');
    expect(rows[16].record?.note).toBe('Nghỉ Tết');
  });

  it('summarizes counts per each of the 5 statuses for a given month', () => {
    const records: Record<string, AttendanceRecord> = {
      '2026-12-01': { status: 'unit', note: '', updatedAt: '' },
      '2026-12-02': { status: 'unit', note: '', updatedAt: '' },
      '2026-12-03': { status: 'business_trip', note: 'Đi tỉnh', updatedAt: '' },
      '2026-12-04': { status: 'training', note: '', updatedAt: '' },
      '2026-12-05': { status: 'short_leave', note: '', updatedAt: '' },
      '2026-12-06': { status: 'annual_leave', note: '', updatedAt: '' },
      '2026-11-30': { status: 'unit', note: 'Previous month ignored', updatedAt: '' },
    };
    const summary = summarizeMonthAttendance(2026, 12, records);
    expect(summary.counts).toEqual({
      unit: 2,
      business_trip: 1,
      training: 1,
      short_leave: 1,
      annual_leave: 1,
    });
    expect(summary.totalMarkedDays).toBe(6);
    expect(summary.totalDaysInMonth).toBe(31);
  });

  it('fills unmarked Mon-Fri workdays as unit without overwriting existing records', () => {
    const records: Record<string, AttendanceRecord> = {
      '2026-12-01': { status: 'business_trip', note: 'Giữ nguyên', updatedAt: 'old' },
    };
    const filled = fillWorkdaysAsUnit(2026, 12, records, '2026-12-29T09:00:00+07:00');
    // 2026-12-01 is Tuesday -> must keep business_trip
    expect(filled['2026-12-01'].status).toBe('business_trip');
    expect(filled['2026-12-01'].note).toBe('Giữ nguyên');
    // 2026-12-02 is Wednesday -> filled as unit
    expect(filled['2026-12-02'].status).toBe('unit');
    // 2026-12-05 is Saturday & 2026-12-06 is Sunday -> left unmarked
    expect(filled['2026-12-05']).toBeUndefined();
    expect(filled['2026-12-06']).toBeUndefined();
  });
});
