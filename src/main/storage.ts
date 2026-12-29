import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_APP_DATA,
  DEFAULT_APP_SETTINGS,
  type AppData,
  type AttendanceRecord,
  type AttendanceStatus,
  type ReportItem,
} from '../shared/types';

const VALID_ATTENDANCE_STATUSES = new Set<AttendanceStatus>([
  'unit',
  'business_trip',
  'training',
  'short_leave',
  'annual_leave',
]);

function cloneDefaultData(): AppData {
  return {
    version: DEFAULT_APP_DATA.version,
    attendance: {},
    reports: [],
    settings: { ...DEFAULT_APP_SETTINGS },
    notificationLog: {},
  };
}

export function validateImportedData(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Tệp dữ liệu không hợp lệ: cần định dạng JSON của ứng dụng.');
  }

  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.attendance !== 'object' ||
    obj.attendance === null ||
    Array.isArray(obj.attendance) ||
    !Array.isArray(obj.reports)
  ) {
    throw new Error('Tệp dữ liệu không hợp lệ: thiếu danh sách chấm công hoặc báo cáo.');
  }

  const cleanAttendance: Record<string, AttendanceRecord> = {};
  for (const [dateKey, rec] of Object.entries(obj.attendance as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !rec || typeof rec !== 'object') {
      continue;
    }
    const r = rec as Record<string, unknown>;
    if (typeof r.status === 'string' && VALID_ATTENDANCE_STATUSES.has(r.status as AttendanceStatus)) {
      cleanAttendance[dateKey] = {
        status: r.status as AttendanceStatus,
        note: typeof r.note === 'string' ? r.note : '',
        updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
      };
    }
  }

  const cleanReports: ReportItem[] = [];
  for (const item of obj.reports) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.title !== 'string' || typeof r.dueDateSolar !== 'string') {
      continue;
    }
    cleanReports.push({
      id: r.id,
      title: r.title,
      description: typeof r.description === 'string' ? r.description : '',
      calendarType: r.calendarType === 'lunar' ? 'lunar' : 'solar',
      dueDateSolar: r.dueDateSolar,
      dueDateLunar:
        r.dueDateLunar && typeof r.dueDateLunar === 'object'
          ? (r.dueDateLunar as ReportItem['dueDateLunar'])
          : null,
      recurrence:
        r.recurrence === 'monthly' || r.recurrence === 'quarterly' || r.recurrence === 'yearly'
          ? r.recurrence
          : 'none',
      remindDays: Array.isArray(r.remindDays)
        ? r.remindDays.filter((n): n is number => typeof n === 'number')
        : [5, 3, 0],
      status:
        r.status === 'in_progress' || r.status === 'completed' ? r.status : 'todo',
      completedAt: typeof r.completedAt === 'string' ? r.completedAt : null,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
    });
  }

  const rawSettings =
    obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
      ? (obj.settings as Record<string, unknown>)
      : {};

  const settings = {
    autoLaunch:
      typeof rawSettings.autoLaunch === 'boolean'
        ? rawSettings.autoLaunch
        : DEFAULT_APP_SETTINGS.autoLaunch,
    minimizeToTray:
      typeof rawSettings.minimizeToTray === 'boolean'
        ? rawSettings.minimizeToTray
        : DEFAULT_APP_SETTINGS.minimizeToTray,
    widgetEnabled:
      typeof rawSettings.widgetEnabled === 'boolean'
        ? rawSettings.widgetEnabled
        : DEFAULT_APP_SETTINGS.widgetEnabled,
    widgetAlwaysOnTop:
      typeof rawSettings.widgetAlwaysOnTop === 'boolean'
        ? rawSettings.widgetAlwaysOnTop
        : DEFAULT_APP_SETTINGS.widgetAlwaysOnTop,
    widgetPosition:
      rawSettings.widgetPosition &&
      typeof rawSettings.widgetPosition === 'object' &&
      typeof (rawSettings.widgetPosition as Record<string, unknown>).x === 'number' &&
      typeof (rawSettings.widgetPosition as Record<string, unknown>).y === 'number'
        ? {
            x: (rawSettings.widgetPosition as { x: number; y: number }).x,
            y: (rawSettings.widgetPosition as { x: number; y: number }).y,
          }
        : null,
    reminderTime:
      typeof rawSettings.reminderTime === 'string' && /^\d{2}:\d{2}$/.test(rawSettings.reminderTime)
        ? rawSettings.reminderTime
        : DEFAULT_APP_SETTINGS.reminderTime,
  };

  const notificationLog: Record<string, boolean> = {};
  if (obj.notificationLog && typeof obj.notificationLog === 'object' && !Array.isArray(obj.notificationLog)) {
    for (const [k, v] of Object.entries(obj.notificationLog as Record<string, unknown>)) {
      if (v === true) notificationLog[k] = true;
    }
  }

  return {
    version: 1,
    attendance: cleanAttendance,
    reports: cleanReports,
    settings,
    notificationLog,
  };
}

export function loadAppData(filePath: string): AppData {
  if (!fs.existsSync(filePath)) {
    return cloneDefaultData();
  }
  try {
    const rawText = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(rawText);
    return validateImportedData(parsed);
  } catch {
    try {
      const backupPath = `${filePath}.corrupt-${Date.now()}`;
      fs.renameSync(filePath, backupPath);
    } catch {
      // ignore backup failure if disk is read-only
    }
    return cloneDefaultData();
  }
}

export function saveAppDataAtomic(filePath: string, data: AppData): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}
