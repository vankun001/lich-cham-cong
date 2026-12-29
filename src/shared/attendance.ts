import type { AttendanceRecord, AttendanceStatus, LunarDate } from './types';
import { formatLunarShort, formatSolarDateKey, solarToLunar } from './lunar';

export interface AttendanceStatusMeta {
  value: AttendanceStatus;
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
  hexBg: string;
  hexText: string;
}

export const ATTENDANCE_STATUS_LIST: ReadonlyArray<AttendanceStatusMeta> = [
  {
    value: 'unit',
    label: 'Làm việc tại đơn vị',
    shortLabel: 'Đơn vị',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
    hexBg: 'FFE6F4EA',
    hexText: 'FF137333',
  },
  {
    value: 'business_trip',
    label: 'Công tác',
    shortLabel: 'Công tác',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    dotClass: 'bg-sky-500',
    hexBg: 'FFE8F0FE',
    hexText: 'FF1967D2',
  },
  {
    value: 'training',
    label: 'Tập huấn',
    shortLabel: 'Tập huấn',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-200',
    dotClass: 'bg-violet-500',
    hexBg: 'FFF3E8FD',
    hexText: 'FF7627BB',
  },
  {
    value: 'short_leave',
    label: 'Nghỉ tranh thủ',
    shortLabel: 'Tranh thủ',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    hexBg: 'FFFEF7E0',
    hexText: 'FFB06000',
  },
  {
    value: 'annual_leave',
    label: 'Nghỉ phép',
    shortLabel: 'Nghỉ phép',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-500',
    hexBg: 'FFFCE8E6',
    hexText: 'FFC5221F',
  },
] as const;

const STATUS_MAP: Record<AttendanceStatus, AttendanceStatusMeta> = Object.fromEntries(
  ATTENDANCE_STATUS_LIST.map((item) => [item.value, item])
) as Record<AttendanceStatus, AttendanceStatusMeta>;

export function getAttendanceStatusMeta(status: AttendanceStatus): AttendanceStatusMeta {
  return STATUS_MAP[status];
}

const WEEKDAY_VI = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'] as const;

export interface AttendanceMonthRow {
  day: number;
  dateKey: string;
  solarLabel: string;
  weekdayIndex: number; // 0 = Sunday .. 6 = Saturday
  weekdayLabel: string;
  isWeekend: boolean;
  lunar: LunarDate;
  lunarLabel: string;
  record: AttendanceRecord | null;
}

export function getDaysInSolarMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function getMonthAttendanceRows(
  year: number,
  month: number,
  attendance: Record<string, AttendanceRecord>
): AttendanceMonthRow[] {
  const daysCount = getDaysInSolarMonth(year, month);
  const rows: AttendanceMonthRow[] = [];

  for (let day = 1; day <= daysCount; day++) {
    const dateKey = formatSolarDateKey({ year, month, day });
    const d = new Date(year, month - 1, day);
    const weekdayIndex = d.getDay();
    const lunar = solarToLunar(year, month, day);
    rows.push({
      day,
      dateKey,
      solarLabel: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`,
      weekdayIndex,
      weekdayLabel: WEEKDAY_VI[weekdayIndex],
      isWeekend: weekdayIndex === 0 || weekdayIndex === 6,
      lunar,
      lunarLabel: formatLunarShort(lunar),
      record: attendance[dateKey] ?? null,
    });
  }

  return rows;
}

export interface AttendanceSummary {
  counts: Record<AttendanceStatus, number>;
  totalMarkedDays: number;
  totalDaysInMonth: number;
}

export function summarizeMonthAttendance(
  year: number,
  month: number,
  attendance: Record<string, AttendanceRecord>
): AttendanceSummary {
  const counts: Record<AttendanceStatus, number> = {
    unit: 0,
    business_trip: 0,
    training: 0,
    short_leave: 0,
    annual_leave: 0,
  };
  const rows = getMonthAttendanceRows(year, month, attendance);
  let totalMarkedDays = 0;

  for (const row of rows) {
    if (row.record && row.record.status in counts) {
      counts[row.record.status] += 1;
      totalMarkedDays += 1;
    }
  }

  return {
    counts,
    totalMarkedDays,
    totalDaysInMonth: rows.length,
  };
}

export function fillWorkdaysAsUnit(
  year: number,
  month: number,
  attendance: Record<string, AttendanceRecord>,
  nowIso: string
): Record<string, AttendanceRecord> {
  const next: Record<string, AttendanceRecord> = { ...attendance };
  const rows = getMonthAttendanceRows(year, month, attendance);

  for (const row of rows) {
    if (!row.isWeekend && !next[row.dateKey]) {
      next[row.dateKey] = {
        status: 'unit',
        note: '',
        updatedAt: nowIso,
      };
    }
  }

  return next;
}
