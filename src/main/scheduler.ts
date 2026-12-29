import type { AppData } from '../shared/types';
import { formatLocalDateKey } from '../shared/lunar';
import { evaluateDueNotifications } from '../shared/reports';

export function isPastReminderTime(now: Date, reminderTimeHHMM: string): boolean {
  const parts = reminderTimeHHMM.split(':').map(Number);
  const targetHour = Number.isFinite(parts[0]) ? parts[0] : 8;
  const targetMin = Number.isFinite(parts[1]) ? parts[1] : 30;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const targetMinutes = targetHour * 60 + targetMin;
  return currentMinutes >= targetMinutes;
}

export interface ReminderCycleResult {
  changed: boolean;
  updatedLog: Record<string, boolean>;
  sentCount: number;
}

export function runReminderCycle(
  data: AppData,
  now: Date,
  sendNotification: (title: string, body: string) => void
): ReminderCycleResult {
  if (!isPastReminderTime(now, data.settings.reminderTime)) {
    return { changed: false, updatedLog: data.notificationLog, sentCount: 0 };
  }

  const todaySolar = formatLocalDateKey(now);
  const { items, logKeysToMark } = evaluateDueNotifications(
    data.reports,
    data.notificationLog,
    todaySolar
  );

  if (items.length === 0) {
    return { changed: false, updatedLog: data.notificationLog, sentCount: 0 };
  }

  for (const item of items) {
    sendNotification(item.title, item.body);
  }

  const updatedLog: Record<string, boolean> = { ...data.notificationLog };
  for (const key of logKeysToMark) {
    updatedLog[key] = true;
  }

  return {
    changed: true,
    updatedLog,
    sentCount: items.length,
  };
}

export function runAttendanceReminderCycle(
  data: AppData,
  now: Date,
  sendNotification: (title: string, body: string) => void
): ReminderCycleResult {
  if (!data.settings.attendanceReminderEnabled) {
    return { changed: false, updatedLog: data.notificationLog, sentCount: 0 };
  }

  const todaySolar = formatLocalDateKey(now);
  const alreadyMarkedToday = Boolean(data.attendance[todaySolar]);
  const updatedLog: Record<string, boolean> = { ...data.notificationLog };
  let changed = false;
  let sentCount = 0;

  for (const timeStr of data.settings.attendanceReminderTimes) {
    if (!isPastReminderTime(now, timeStr)) continue;
    const logKey = `attendance:${timeStr}:${todaySolar}`;
    if (updatedLog[logKey]) continue;

    updatedLog[logKey] = true;
    changed = true;

    if (!alreadyMarkedToday) {
      sendNotification(
        `Nhắc chấm công (${timeStr})`,
        `Bạn chưa chấm công ngày ${todaySolar}. Bấm để chấm nhanh cho Hôm qua, Hôm nay hoặc Ngày mai.`
      );
      sentCount += 1;
    }
  }

  return { changed, updatedLog, sentCount };
}
