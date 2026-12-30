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

function isValidSolarDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function isValidReminderTime(val: unknown): val is string {
  if (typeof val !== 'string' || !/^\d{2}:\d{2}$/.test(val)) return false;
  const [h, m] = val.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

function sanitizeLunarDate(raw: unknown): ReportItem['dueDateLunar'] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const l = raw as Record<string, unknown>;
  if (
    typeof l.day === 'number' &&
    Number.isInteger(l.day) &&
    l.day >= 1 &&
    l.day <= 30 &&
    typeof l.month === 'number' &&
    Number.isInteger(l.month) &&
    l.month >= 1 &&
    l.month <= 12 &&
    typeof l.year === 'number' &&
    Number.isInteger(l.year) &&
    l.year >= 1900 &&
    l.year <= 2100 &&
    typeof l.isLeap === 'boolean'
  ) {
    return { day: l.day, month: l.month, year: l.year, isLeap: l.isLeap };
  }
  return null;
}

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
    if (
      typeof r.id !== 'string' ||
      typeof r.title !== 'string' ||
      typeof r.dueDateSolar !== 'string' ||
      !isValidSolarDateKey(r.dueDateSolar)
    ) {
      continue;
    }
    const cleanLunar = sanitizeLunarDate(r.dueDateLunar);
    cleanReports.push({
      id: r.id,
      title: r.title,
      description: typeof r.description === 'string' ? r.description : '',
      calendarType: r.calendarType === 'lunar' && cleanLunar ? 'lunar' : 'solar',
      dueDateSolar: r.dueDateSolar,
      dueDateLunar: cleanLunar,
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
    widgetSize:
      rawSettings.widgetSize &&
      typeof rawSettings.widgetSize === 'object' &&
      typeof (rawSettings.widgetSize as Record<string, unknown>).width === 'number' &&
      typeof (rawSettings.widgetSize as Record<string, unknown>).height === 'number'
        ? {
            width: Math.max(680, Math.round((rawSettings.widgetSize as { width: number }).width)),
            height: Math.max(92, Math.round((rawSettings.widgetSize as { height: number }).height)),
          }
        : null,
    widgetOpacity:
      typeof rawSettings.widgetOpacity === 'number' &&
      Number.isFinite(rawSettings.widgetOpacity) &&
      rawSettings.widgetOpacity >= 0.35 &&
      rawSettings.widgetOpacity <= 1
        ? rawSettings.widgetOpacity
        : DEFAULT_APP_SETTINGS.widgetOpacity,
    widgetTheme:
      rawSettings.widgetTheme === 'light' || rawSettings.widgetTheme === 'dark'
        ? rawSettings.widgetTheme
        : DEFAULT_APP_SETTINGS.widgetTheme,
    widgetDockMode:
      rawSettings.widgetDockMode === 'top_bar' ||
      rawSettings.widgetDockMode === 'bottom_left' ||
      rawSettings.widgetDockMode === 'bottom_right'
        ? rawSettings.widgetDockMode
        : DEFAULT_APP_SETTINGS.widgetDockMode,
    weatherCity:
      typeof rawSettings.weatherCity === 'string' && rawSettings.weatherCity.trim()
        ? rawSettings.weatherCity.trim()
        : DEFAULT_APP_SETTINGS.weatherCity,
    weatherCustomLocation:
      rawSettings.weatherCustomLocation &&
      typeof rawSettings.weatherCustomLocation === 'object' &&
      typeof (rawSettings.weatherCustomLocation as Record<string, unknown>).name === 'string' &&
      typeof (rawSettings.weatherCustomLocation as Record<string, unknown>).latitude === 'number' &&
      typeof (rawSettings.weatherCustomLocation as Record<string, unknown>).longitude === 'number'
        ? {
            name: (rawSettings.weatherCustomLocation as { name: string }).name.trim(),
            latitude: (rawSettings.weatherCustomLocation as { latitude: number }).latitude,
            longitude: (rawSettings.weatherCustomLocation as { longitude: number }).longitude,
          }
        : null,
    reminderTime: isValidReminderTime(rawSettings.reminderTime)
      ? rawSettings.reminderTime
      : DEFAULT_APP_SETTINGS.reminderTime,
    attendanceReminderEnabled:
      typeof rawSettings.attendanceReminderEnabled === 'boolean'
        ? rawSettings.attendanceReminderEnabled
        : DEFAULT_APP_SETTINGS.attendanceReminderEnabled,
    attendanceReminderTimes: Array.isArray(rawSettings.attendanceReminderTimes)
      ? Array.from(
          new Set(rawSettings.attendanceReminderTimes.filter((t): t is string => isValidReminderTime(t)))
        ).sort()
      : [...DEFAULT_APP_SETTINGS.attendanceReminderTimes],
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
