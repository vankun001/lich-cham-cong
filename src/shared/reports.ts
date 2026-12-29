import type { LunarDate, ReportItem } from './types';
import {
  formatSolarDateKey,
  getDaysInLunarMonth,
  jdFromDate,
  lunarToSolar,
  parseDateKey,
} from './lunar';
import { getDaysInSolarMonth } from './attendance';

export type ReminderBucket =
  | 'completed'
  | 'overdue'
  | 'today'
  | 'urgent_3'
  | 'warning_5'
  | 'upcoming';

/**
 * Exact calendar-day difference (dueDateSolar - todaySolar) using Julian Day Numbers.
 * Completely immune to DST and UTC timezone offset drift.
 */
export function getDaysRemaining(dueDateSolar: string, todaySolar: string): number {
  const due = parseDateKey(dueDateSolar);
  const today = parseDateKey(todaySolar);
  return jdFromDate(due.day, due.month, due.year) - jdFromDate(today.day, today.month, today.year);
}

export function getReminderBucket(report: ReportItem, todaySolar: string): ReminderBucket {
  if (report.status === 'completed') return 'completed';
  const diff = getDaysRemaining(report.dueDateSolar, todaySolar);
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'today';
  if (diff <= 3) return 'urgent_3';
  if (diff <= 5) return 'warning_5';
  return 'upcoming';
}

export function formatCountdownLabel(report: ReportItem, todaySolar: string): string {
  if (report.status === 'completed') return 'Đã nộp';
  const diff = getDaysRemaining(report.dueDateSolar, todaySolar);
  if (diff < 0) return `Quá hạn ${Math.abs(diff)} ngày`;
  if (diff === 0) return 'Hôm nay đến hạn';
  if (diff === 1) return 'Còn 1 ngày';
  return `Còn ${diff} ngày`;
}

export function computeNextOccurrence(
  report: ReportItem
): { dueDateSolar: string; dueDateLunar: LunarDate | null } | null {
  if (report.recurrence === 'none') return null;

  const monthStep =
    report.recurrence === 'monthly' ? 1 : report.recurrence === 'quarterly' ? 3 : 12;

  if (report.calendarType === 'lunar' && report.dueDateLunar) {
    const base = report.dueDateLunar;
    const totalMonths = base.year * 12 + (base.month - 1) + monthStep;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = (totalMonths % 12) + 1;
    // Skip leap months by default for recurring reminders
    const maxDay = getDaysInLunarMonth(nextYear, nextMonth, false);
    const nextDay = Math.min(base.day, maxDay);
    const solar = lunarToSolar(nextYear, nextMonth, nextDay, false);
    if (!solar) return null;
    return {
      dueDateSolar: formatSolarDateKey(solar),
      dueDateLunar: { year: nextYear, month: nextMonth, day: nextDay, isLeap: false },
    };
  }

  const baseSolar = parseDateKey(report.dueDateSolar);
  const totalMonths = baseSolar.year * 12 + (baseSolar.month - 1) + monthStep;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  const maxDay = getDaysInSolarMonth(nextYear, nextMonth);
  const nextDay = Math.min(baseSolar.day, maxDay);
  return {
    dueDateSolar: formatSolarDateKey({ year: nextYear, month: nextMonth, day: nextDay }),
    dueDateLunar: null,
  };
}

export interface NotificationPayload {
  title: string;
  body: string;
  reportId?: string;
}

const MAX_INDIVIDUAL_NOTIFICATIONS = 3;

export function evaluateDueNotifications(
  reports: ReportItem[],
  notificationLog: Record<string, boolean>,
  todaySolar: string
): { items: NotificationPayload[]; logKeysToMark: string[] } {
  const candidates: Array<{
    urgencyRank: number;
    payload: NotificationPayload;
    logKey: string;
  }> = [];

  for (const report of reports) {
    if (report.status === 'completed') continue;

    const diff = getDaysRemaining(report.dueDateSolar, todaySolar);
    let milestone: string | null = null;
    let title = '';
    let body = '';
    let urgencyRank = 99;

    if (diff < 0) {
      milestone = 'overdue';
      urgencyRank = 0;
      title = `Báo cáo quá hạn ${Math.abs(diff)} ngày`;
      body = `"${report.title}" đã quá hạn (hạn ${report.dueDateSolar}).`;
    } else if (diff === 0 && report.remindDays.includes(0)) {
      milestone = '0';
      urgencyRank = 1;
      title = 'Báo cáo đến hạn hôm nay';
      body = `"${report.title}" cần nộp trong hôm nay (${report.dueDateSolar}).`;
    } else if (diff === 3 && report.remindDays.includes(3)) {
      milestone = '3';
      urgencyRank = 2;
      title = 'Nhắc báo cáo — Còn 3 ngày';
      body = `"${report.title}" đến hạn vào ${report.dueDateSolar}.`;
    } else if (diff === 5 && report.remindDays.includes(5)) {
      milestone = '5';
      urgencyRank = 3;
      title = 'Nhắc báo cáo — Còn 5 ngày';
      body = `"${report.title}" đến hạn vào ${report.dueDateSolar}.`;
    }

    if (!milestone) continue;

    const logKey = `${report.id}:${milestone}:${todaySolar}`;
    if (notificationLog[logKey]) continue;

    candidates.push({
      urgencyRank,
      payload: { title, body, reportId: report.id },
      logKey,
    });
  }

  candidates.sort((a, b) => a.urgencyRank - b.urgencyRank);

  const logKeysToMark = candidates.map((c) => c.logKey);

  if (candidates.length <= MAX_INDIVIDUAL_NOTIFICATIONS) {
    return {
      items: candidates.map((c) => c.payload),
      logKeysToMark,
    };
  }

  const head = candidates.slice(0, MAX_INDIVIDUAL_NOTIFICATIONS).map((c) => c.payload);
  const remaining = candidates.length - MAX_INDIVIDUAL_NOTIFICATIONS;
  head.push({
    title: 'Còn thêm báo cáo cần chú ý',
    body: `Còn ${remaining} báo cáo khác sắp đến hạn hoặc quá hạn. Mở ứng dụng để xem chi tiết.`,
  });

  return {
    items: head,
    logKeysToMark,
  };
}
