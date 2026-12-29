import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  ExternalLink,
  FileText,
  Pin,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  NavTab,
  ReportItem,
  WeatherIconKind,
  WeatherInfo,
} from '../../shared/types';
import {
  formatLunarFull,
  formatLunarShort,
  formatSolarDateKey,
  getCanChiDay,
  getCanChiMonth,
  getVietnameseHoliday,
  parseDateKey,
  shiftDateKey,
  solarToLunar,
} from '../../shared/lunar';
import {
  ATTENDANCE_STATUS_LIST,
  getAttendanceStatusMeta,
  getDaysInSolarMonth,
} from '../../shared/attendance';
import { formatCountdownLabel, getDaysRemaining } from '../../shared/reports';

interface MiniWidgetProps {
  todayKey: string;
  attendance: Record<string, AttendanceRecord>;
  reports: ReportItem[];
  weather?: WeatherInfo | null;
  alwaysOnTop: boolean;
  onMarkAttendance: (dateKey: string, status: AttendanceStatus) => void;
  onOpenMain: (tab?: NavTab) => void;
  onTogglePin: () => void;
  onHide: () => void;
  onRefreshWeather?: () => void;
  onResize?: (width: number, height: number) => void;
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function WeatherGlyph({ icon }: { icon: WeatherIconKind }) {
  switch (icon) {
    case 'sun':
      return <Sun className="w-5 h-5 text-amber-500" />;
    case 'cloud-sun':
      return <CloudSun className="w-5 h-5 text-amber-500" />;
    case 'fog':
      return <CloudFog className="w-5 h-5 text-slate-400" />;
    case 'rain':
      return <CloudRain className="w-5 h-5 text-sky-500" />;
    case 'storm':
      return <CloudLightning className="w-5 h-5 text-indigo-600" />;
    default:
      return <Cloud className="w-5 h-5 text-slate-500" />;
  }
}

interface WidgetCell {
  dateKey: string;
  year: number;
  month: number;
  day: number;
  inCurrentMonth: boolean;
}

function buildWeekCells(anchorKey: string): WidgetCell[] {
  const s = parseDateKey(anchorKey);
  const d = new Date(s.year, s.month - 1, s.day);
  const mondayOffset = (d.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const mondayKey = shiftDateKey(anchorKey, -mondayOffset);

  const cells: WidgetCell[] = [];
  for (let i = 0; i < 7; i++) {
    const key = shiftDateKey(mondayKey, i);
    const parsed = parseDateKey(key);
    cells.push({
      dateKey: key,
      year: parsed.year,
      month: parsed.month,
      day: parsed.day,
      inCurrentMonth: parsed.month === s.month,
    });
  }
  return cells;
}

function buildMonthCells(year: number, month: number): WidgetCell[] {
  const firstDay = new Date(year, month - 1, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = getDaysInSolarMonth(year, month);

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const daysInPrev = getDaysInSolarMonth(prevYear, prevMonth);

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;

  const cells: WidgetCell[] = [];
  for (let i = startOffset - 1; i >= 0; i--) {
    const day = daysInPrev - i;
    cells.push({
      dateKey: formatSolarDateKey({ year: prevYear, month: prevMonth, day }),
      year: prevYear,
      month: prevMonth,
      day,
      inCurrentMonth: false,
    });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      dateKey: formatSolarDateKey({ year, month, day }),
      year,
      month,
      day,
      inCurrentMonth: true,
    });
  }
  const remaining = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
  for (let day = 1; day <= remaining; day++) {
    cells.push({
      dateKey: formatSolarDateKey({ year: nextYear, month: nextMonth, day }),
      year: nextYear,
      month: nextMonth,
      day,
      inCurrentMonth: false,
    });
  }
  return cells;
}

export function MiniWidget({
  todayKey,
  attendance,
  reports,
  weather = null,
  alwaysOnTop,
  onMarkAttendance,
  onOpenMain,
  onTogglePin,
  onHide,
  onRefreshWeather,
  onResize,
}: MiniWidgetProps) {
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [expandedMonth, setExpandedMonth] = useState(false);

  const todaySolar = parseDateKey(todayKey);
  const [viewYear, setViewYear] = useState(todaySolar.year);
  const [viewMonth, setViewMonth] = useState(todaySolar.month);

  const yesterdayKey = shiftDateKey(todayKey, -1);
  const tomorrowKey = shiftDateKey(todayKey, 1);

  const targetSolar = parseDateKey(selectedKey);
  const targetLunar = solarToLunar(targetSolar.year, targetSolar.month, targetSolar.day);
  const holiday = getVietnameseHoliday(targetSolar, targetLunar);
  const targetRecord = attendance[selectedKey] ?? null;
  const targetMeta = targetRecord ? getAttendanceStatusMeta(targetRecord.status) : null;

  // Only show reports section when there is at least 1 incomplete report within 7 days (or overdue)
  const upcomingWithin7Days = useMemo(() => {
    return reports
      .filter((r) => r.status !== 'completed')
      .map((r) => ({ report: r, diff: getDaysRemaining(r.dueDateSolar, todayKey) }))
      .filter((i) => i.diff <= 7)
      .sort((a, b) => a.diff - b.diff)
      .slice(0, 5);
  }, [reports, todayKey]);

  const hasUrgentReports = upcomingWithin7Days.length > 0;

  // Resize Electron widget window dynamically based on 1-week vs 1-month and whether 7-day reports exist
  useEffect(() => {
    if (!onResize) return;
    if (expandedMonth) {
      onResize(376, hasUrgentReports ? 695 : 565);
    } else {
      onResize(356, hasUrgentReports ? 545 : 415);
    }
  }, [expandedMonth, hasUrgentReports, onResize]);

  const calendarCells = useMemo(() => {
    return expandedMonth
      ? buildMonthCells(viewYear, viewMonth)
      : buildWeekCells(selectedKey);
  }, [expandedMonth, viewYear, viewMonth, selectedKey]);

  const activeReportDates = useMemo(() => {
    const set = new Set<string>();
    for (const r of reports) {
      if (r.status !== 'completed') set.add(r.dueDateSolar);
    }
    return set;
  }, [reports]);

  const selectDate = (key: string) => {
    setSelectedKey(key);
    const parsed = parseDateKey(key);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  };

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const dayTabs = [
    { key: yesterdayKey, label: 'Hôm qua' },
    { key: todayKey, label: 'Hôm nay' },
    { key: tomorrowKey, label: 'Ngày mai' },
  ];

  return (
    <div className="h-full w-full flex flex-col bg-white border border-slate-200 select-none overflow-hidden">
      {/* Draggable Title Bar */}
      <div className="drag-region bg-indigo-900 text-white px-3 py-2 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-bold tracking-wide">Lịch Âm – Thời Tiết</span>
        <div className="no-drag flex items-center gap-1">
          <button
            type="button"
            title={alwaysOnTop ? 'Bỏ ghim trên cùng' : 'Ghim luôn trên cùng'}
            onClick={onTogglePin}
            className={`p-1 rounded hover:bg-white/15 ${
              alwaysOnTop ? 'text-amber-300' : 'text-indigo-200'
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Mở ứng dụng đầy đủ"
            onClick={() => onOpenMain('calendar')}
            className="p-1 rounded text-indigo-200 hover:bg-white/15"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Thu nhỏ xuống khay hệ thống"
            onClick={onHide}
            className="p-1 rounded text-indigo-200 hover:bg-white/15"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Weather + Selected Date Header */}
      <div className="px-3 py-2.5 bg-gradient-to-b from-indigo-50 to-white border-b border-slate-100 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-lg font-extrabold text-indigo-950 leading-none">
                {String(targetSolar.day).padStart(2, '0')}/
                {String(targetSolar.month).padStart(2, '0')}/{targetSolar.year}
              </span>
              {holiday && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 truncate">
                  {holiday}
                </span>
              )}
            </div>
            <div className="text-[11px] font-medium text-slate-700 mt-1 truncate">
              {formatLunarFull(targetLunar)}
            </div>
            <div className="text-[10px] text-slate-400">
              Ngày {getCanChiDay(targetSolar.year, targetSolar.month, targetSolar.day)} • Tháng{' '}
              {getCanChiMonth(targetLunar.year, targetLunar.month)}
            </div>
          </div>

          {/* Weather Box */}
          <div className="shrink-0 bg-white/90 border border-indigo-100 rounded-lg px-2 py-1.5 text-right min-w-[96px] shadow-xs">
            {weather ? (
              <>
                <div className="flex items-center justify-end gap-1">
                  <WeatherGlyph icon={weather.icon} />
                  <span className="text-base font-extrabold text-slate-900 leading-none">
                    {weather.temperature}°C
                  </span>
                </div>
                <div className="text-[10px] font-semibold text-slate-700 mt-0.5 truncate">
                  {weather.city}
                </div>
                <div className="text-[9px] text-slate-500 flex items-center justify-end gap-1">
                  <span>
                    {weather.label} • {weather.tempMin}°–{weather.tempMax}°
                  </span>
                  {onRefreshWeather && (
                    <button
                      type="button"
                      title="Cập nhật thời tiết"
                      onClick={onRefreshWeather}
                      className="text-slate-400 hover:text-indigo-600"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-end justify-center py-1 text-[10px] text-slate-400">
                <Cloud className="w-4 h-4 mb-0.5" />
                <span>Chưa có thời tiết</span>
                {onRefreshWeather && (
                  <button
                    type="button"
                    onClick={onRefreshWeather}
                    className="text-indigo-600 font-semibold hover:underline mt-0.5"
                  >
                    Tải lại
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 1-Week / Expandable 1-Month Lunar-Solar Calendar */}
      <div className="px-3 py-2 border-b border-slate-100 shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-indigo-600" />
            <span className="text-[11px] font-bold text-slate-800">
              Tháng {viewMonth}/{viewYear}
            </span>
            {expandedMonth && (
              <div className="flex items-center gap-0.5 ml-1">
                <button
                  type="button"
                  aria-label="Tháng trước"
                  onClick={goPrevMonth}
                  className="p-0.5 rounded hover:bg-slate-100 text-slate-500"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Tháng sau"
                  onClick={goNextMonth}
                  className="p-0.5 rounded hover:bg-slate-100 text-slate-500"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setExpandedMonth((prev) => !prev)}
            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[10px] font-bold"
          >
            {expandedMonth ? (
              <>
                Thu gọn tuần
                <ChevronUp className="w-3 h-3" />
              </>
            ) : (
              <>
                Lịch tháng
                <ChevronDown className="w-3 h-3" />
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center mb-0.5">
          {WEEKDAY_HEADERS.map((wd, idx) => (
            <div
              key={wd}
              className={`text-[9px] font-bold ${
                idx >= 5 ? 'text-rose-500' : 'text-slate-400'
              }`}
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5">
          {calendarCells.map((cell) => {
            const lunar = solarToLunar(cell.year, cell.month, cell.day);
            const rec = attendance[cell.dateKey];
            const meta = rec ? getAttendanceStatusMeta(rec.status) : null;
            const hasRep = activeReportDates.has(cell.dateKey);
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedKey;
            const isLunarSpecial = lunar.day === 1 || lunar.day === 15;

            return (
              <button
                key={cell.dateKey}
                type="button"
                data-testid={`widget-day-${cell.dateKey}`}
                onClick={() => selectDate(cell.dateKey)}
                className={`py-1 px-0.5 rounded-md flex flex-col items-center justify-center transition-colors ${
                  isSelected
                    ? 'bg-indigo-600 text-white'
                    : isToday
                    ? 'bg-indigo-100 text-indigo-900 font-bold'
                    : cell.inCurrentMonth
                    ? 'hover:bg-slate-100 text-slate-800'
                    : 'text-slate-300 hover:bg-slate-50'
                }`}
              >
                <span className="text-[11px] font-bold leading-tight">{cell.day}</span>
                <span
                  className={`text-[8px] leading-tight ${
                    isSelected
                      ? 'text-indigo-100'
                      : isLunarSpecial
                      ? 'text-rose-600 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  {formatLunarShort(lunar)}
                </span>
                <div className="flex items-center gap-0.5 h-1.5 mt-0.5">
                  {meta && <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />}
                  {hasRep && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Attendance Controls (Hôm qua / Hôm nay / Ngày mai) */}
      <div className="px-3 py-2.5 border-b border-slate-100 shrink-0">
        <div className="flex items-center gap-1 mb-2">
          {dayTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => selectDate(tab.key)}
              className={`flex-1 py-1 rounded text-[10px] font-bold transition-colors ${
                selectedKey === tab.key
                  ? 'bg-indigo-700 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {targetMeta ? (
          <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
            <span className="flex items-center gap-1 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {targetMeta.label}
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onMarkAttendance(selectedKey, 'unit')}
            className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
          >
            Chấm công: Làm việc tại đơn vị
          </button>
        )}

        <div className="mt-1.5 flex flex-wrap gap-1">
          {ATTENDANCE_STATUS_LIST.map((st) => (
            <button
              key={st.value}
              type="button"
              onClick={() => onMarkAttendance(selectedKey, st.value)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                targetRecord?.status === st.value
                  ? st.badgeClass
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {st.shortLabel}
            </button>
          ))}
        </div>

        {/* Open full app action buttons */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onOpenMain('attendance')}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
          >
            <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />
            Bảng chấm công
          </button>
          <button
            type="button"
            onClick={() => onOpenMain('reports')}
            className="inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
          >
            <FileText className="w-3.5 h-3.5 text-indigo-600" />
            Quản lý báo cáo
          </button>
        </div>
      </div>

      {/* Conditional 7-Day Reports List (hidden when no reports within 7 days) */}
      {hasUrgentReports && (
        <div className="flex-1 p-3 overflow-y-auto bg-slate-50/60">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-bold uppercase text-rose-700">
              Cần báo cáo (≤ 7 ngày)
            </span>
            <button
              type="button"
              onClick={() => onOpenMain('reports')}
              className="text-[10px] font-semibold text-indigo-600 hover:underline"
            >
              Xem tất cả
            </button>
          </div>

          <ul className="space-y-1.5">
            {upcomingWithin7Days.map(({ report, diff }) => (
              <li
                key={report.id}
                onClick={() => onOpenMain('reports')}
                className={`cursor-pointer p-2 rounded-lg border text-xs transition-colors ${
                  diff <= 3
                    ? 'bg-rose-50 border-rose-200 hover:bg-rose-100/70'
                    : diff <= 5
                    ? 'bg-amber-50 border-amber-200 hover:bg-amber-100/70'
                    : 'bg-white border-slate-200 hover:bg-slate-100/70'
                }`}
              >
                <div className="font-semibold text-slate-900 truncate">{report.title}</div>
                <div
                  className={`text-[10px] font-semibold mt-0.5 ${
                    diff <= 3
                      ? 'text-rose-700'
                      : diff <= 5
                      ? 'text-amber-800'
                      : 'text-slate-600'
                  }`}
                >
                  {formatCountdownLabel(report, todayKey)} • {report.dueDateSolar}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
