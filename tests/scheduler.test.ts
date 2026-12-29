// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { isPastReminderTime, runReminderCycle } from '../src/main/scheduler';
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
});
