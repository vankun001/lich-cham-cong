// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import {
  isPastReminderTime,
  runReminderCycle,
  runAttendanceReminderCycle,
} from '../src/main/scheduler';
import { DEFAULT_APP_DATA, type AppData } from '../src/shared/types';

describe('Windows Reminder Scheduler', () => {
  it('checks whether current local time has reached configured reminderTime', () => {
    expect(isPastReminderTime(new Date(2026, 11, 29, 8, 15), '08:30')).toBe(false);
    expect(isPastReminderTime(new Date(2026, 11, 29, 8, 30), '08:30')).toBe(true);
    expect(isPastReminderTime(new Date(2026, 11, 29, 10, 0), '08:30')).toBe(true);
  });

  it('skips notifications before reminderTime, fires once at/after reminderTime, and suppresses repeats', () => {
    const data: AppData = {
      ...DEFAULT_APP_DATA,
      settings: { ...DEFAULT_APP_DATA.settings, reminderTime: '08:30' },
      reports: [
        {
          id: 'rep-3d',
          title: 'Báo cáo tuần',
          description: '',
          calendarType: 'solar',
          dueDateSolar: '2026-12-31',
          dueDateLunar: null,
          recurrence: 'none',
          remindDays: [5, 3, 0],
          status: 'todo',
          completedAt: null,
          createdAt: '2026-12-01',
          updatedAt: '2026-12-01',
        },
      ],
      notificationLog: {},
    };

    const sendSpy = vi.fn();

    // 08:00 on 2026-12-28 (3 days before 2026-12-31) -> before 08:30 -> skip
    const early = runReminderCycle(data, new Date(2026, 11, 28, 8, 0), sendSpy);
    expect(early.sentCount).toBe(0);
    expect(early.changed).toBe(false);
    expect(sendSpy).not.toHaveBeenCalled();

    // 08:35 on 2026-12-28 -> fires once
    const onTime = runReminderCycle(data, new Date(2026, 11, 28, 8, 35), sendSpy);
    expect(onTime.sentCount).toBe(1);
    expect(onTime.changed).toBe(true);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy.mock.calls[0][0]).toContain('3 ngày');

    // Second run same day with updatedLog -> 0 notifications
    const afterUpdate: AppData = { ...data, notificationLog: onTime.updatedLog };
    const repeat = runReminderCycle(afterUpdate, new Date(2026, 11, 28, 9, 30), sendSpy);
    expect(repeat.sentCount).toBe(0);
    expect(repeat.changed).toBe(false);
    expect(sendSpy).toHaveBeenCalledTimes(1);
  });

  it('fires attendance reminder at 08:00, 16:00, and custom times only if today is unmarked', () => {
    const base: AppData = {
      ...DEFAULT_APP_DATA,
      settings: {
        ...DEFAULT_APP_DATA.settings,
        attendanceReminderEnabled: true,
        attendanceReminderTimes: ['08:00', '16:00', '20:15'],
      },
      attendance: {},
      notificationLog: {},
    };

    const sendSpy = vi.fn();

    // 07:45 -> too early
    const early = runAttendanceReminderCycle(base, new Date(2026, 11, 29, 7, 45), sendSpy);
    expect(early.sentCount).toBe(0);
    expect(sendSpy).not.toHaveBeenCalled();

    // 08:00 -> triggers 08:00 reminder once
    const at8 = runAttendanceReminderCycle(base, new Date(2026, 11, 29, 8, 0), sendSpy);
    expect(at8.sentCount).toBe(1);
    expect(at8.changed).toBe(true);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy.mock.calls[0][0]).toContain('08:00');

    // 16:00 with 08:00 already logged and still unmarked -> triggers 16:00 reminder
    const after8: AppData = { ...base, notificationLog: at8.updatedLog };
    const at16 = runAttendanceReminderCycle(after8, new Date(2026, 11, 29, 16, 0), sendSpy);
    expect(at16.sentCount).toBe(1);
    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(sendSpy.mock.calls[1][0]).toContain('16:00');

    // 20:15 after user has marked today -> does NOT notify
    const markedToday: AppData = {
      ...after8,
      notificationLog: at16.updatedLog,
      attendance: {
        '2026-12-29': { status: 'unit', note: '', updatedAt: '' },
      },
    };
    const at20 = runAttendanceReminderCycle(markedToday, new Date(2026, 11, 29, 20, 15), sendSpy);
    expect(at20.sentCount).toBe(0);
    expect(sendSpy).toHaveBeenCalledTimes(2);
  });
});
