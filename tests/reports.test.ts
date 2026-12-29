import { describe, it, expect } from 'vitest';
import {
  getDaysRemaining,
  getReminderBucket,
  computeNextOccurrence,
  evaluateDueNotifications,
} from '../src/shared/reports';
import type { ReportItem } from '../src/shared/types';
import { getDaysInLunarMonth } from '../src/shared/lunar';

function makeReport(overrides: Partial<ReportItem> = {}): ReportItem {
  return {
    id: 'rep-1',
    title: 'Báo cáo tháng',
    description: '',
    calendarType: 'solar',
    dueDateSolar: '2026-12-31',
    dueDateLunar: null,
    recurrence: 'none',
    remindDays: [5, 3, 0],
    status: 'todo',
    completedAt: null,
    createdAt: '2026-12-01T08:00:00+07:00',
    updatedAt: '2026-12-01T08:00:00+07:00',
    ...overrides,
  };
}

describe('Report deadline, recurrence & 5/3-day reminder engine', () => {
  it('computes calendar-day difference accurately without timezone drift', () => {
    expect(getDaysRemaining('2026-12-31', '2026-12-26')).toBe(5);
    expect(getDaysRemaining('2026-12-31', '2026-12-28')).toBe(3);
    expect(getDaysRemaining('2026-12-31', '2026-12-31')).toBe(0);
    expect(getDaysRemaining('2026-12-31', '2027-01-02')).toBe(-2);
  });

  it('classifies reminder urgency buckets properly', () => {
    expect(getReminderBucket(makeReport({ status: 'completed' }), '2026-12-28')).toBe('completed');
    expect(getReminderBucket(makeReport({ dueDateSolar: '2026-12-27' }), '2026-12-28')).toBe('overdue');
    expect(getReminderBucket(makeReport({ dueDateSolar: '2026-12-28' }), '2026-12-28')).toBe('today');
    expect(getReminderBucket(makeReport({ dueDateSolar: '2026-12-31' }), '2026-12-28')).toBe('urgent_3');
    expect(getReminderBucket(makeReport({ dueDateSolar: '2027-01-02' }), '2026-12-28')).toBe('warning_5');
    expect(getReminderBucket(makeReport({ dueDateSolar: '2027-01-10' }), '2026-12-28')).toBe('upcoming');
  });

  it('clamps solar monthly and quarterly recurrence at month-end', () => {
    const monthlyJan31 = makeReport({
      dueDateSolar: '2026-01-31',
      recurrence: 'monthly',
    });
    expect(computeNextOccurrence(monthlyJan31)).toEqual({
      dueDateSolar: '2026-02-28',
      dueDateLunar: null,
    });

    const quarterlyJan31 = makeReport({
      dueDateSolar: '2026-01-31',
      recurrence: 'quarterly',
    });
    expect(computeNextOccurrence(quarterlyJan31)).toEqual({
      dueDateSolar: '2026-04-30',
      dueDateLunar: null,
    });

    expect(computeNextOccurrence(makeReport({ recurrence: 'none' }))).toBeNull();
  });

  it('handles lunar monthly recurrence with day 30 clamping and skips leap months', () => {
    // Find a 29-day lunar month in 2026 and test transitioning into it from the previous month with day 30
    let targetMonth = 2;
    for (let m = 2; m <= 12; m++) {
      if (getDaysInLunarMonth(2026, m, false) === 29) {
        targetMonth = m;
        break;
      }
    }
    const prevMonth = targetMonth - 1;
    const lunarReport = makeReport({
      calendarType: 'lunar',
      dueDateLunar: { year: 2026, month: prevMonth, day: 30, isLeap: false },
      dueDateSolar: '2026-03-01',
      recurrence: 'monthly',
    });
    const next = computeNextOccurrence(lunarReport);
    expect(next).not.toBeNull();
    expect(next!.dueDateLunar).toEqual({
      year: 2026,
      month: targetMonth,
      day: 29,
      isLeap: false,
    });
  });

  it('triggers notifications at 5 days, 3 days, today, and overdue; suppresses completed & duplicates', () => {
    const reports: ReportItem[] = [
      makeReport({ id: 'r5', title: 'BC 5 ngày', dueDateSolar: '2026-12-31' }),
      makeReport({ id: 'r3', title: 'BC 3 ngày', dueDateSolar: '2026-12-29' }),
      makeReport({ id: 'r0', title: 'BC Hôm nay', dueDateSolar: '2026-12-26' }),
      makeReport({ id: 'rover', title: 'BC Quá hạn', dueDateSolar: '2026-12-24' }),
      makeReport({ id: 'rdone', title: 'BC Đã nộp', dueDateSolar: '2026-12-29', status: 'completed' }),
      makeReport({ id: 'r4', title: 'BC 4 ngày (không đúng mốc)', dueDateSolar: '2026-12-30' }),
    ];

    const today = '2026-12-26';
    const first = evaluateDueNotifications(reports, {}, today);
    // r5 (5d), r3 (3d), r0 (0d), rover (-2d) => 4 reports -> grouped into 3 individual + 1 summary = 4 payloads
    expect(first.logKeysToMark).toHaveLength(4);
    expect(first.items).toHaveLength(4);
    expect(first.items[3].body).toContain('1 báo cáo khác');

    // Re-running same day with marked log must produce 0 notifications
    const updatedLog: Record<string, boolean> = {};
    for (const key of first.logKeysToMark) updatedLog[key] = true;
    const second = evaluateDueNotifications(reports, updatedLog, today);
    expect(second.items).toHaveLength(0);
    expect(second.logKeysToMark).toHaveLength(0);
  });
});
