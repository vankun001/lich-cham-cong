import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2, Calendar as CalendarIcon } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, ReportItem } from '../../shared/types';
import {
  formatLunarFull,
  formatLunarShort,
  formatSolarDateKey,
  getCanChiDay,
  getCanChiMonth,
  getVietnameseHoliday,
  parseDateKey,
  solarToLunar,
} from '../../shared/lunar';
import {
  ATTENDANCE_STATUS_LIST,
  getAttendanceStatusMeta,
  getDaysInSolarMonth,
} from '../../shared/attendance';
import { formatCountdownLabel, getReminderBucket } from '../../shared/reports';

interface CalendarViewProps {
  initialYear: number;
  initialMonth: number;
  todayKey: string;
  attendance: Record<string, AttendanceRecord>;
  reports: ReportItem[];
  onMarkAttendance: (dateKey: string, status: AttendanceStatus, note?: string) => void;
  onClearAttendance: (dateKey: string) => void;
  onQuickAddReport: (dueDateSolar: string) => void;
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

interface CalendarCell {
  dateKey: string;
  year: number;
  month: number;
  day: number;
  inCurrentMonth: boolean;
}

function buildMonthGrid(year: number, month: number): CalendarCell[] {
  const firstDay = new Date(year, month - 1, 1);
  // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = getDaysInSolarMonth(year, month);

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const daysInPrev = getDaysInSolarMonth(prevYear, prevMonth);

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;

  const cells: CalendarCell[] = [];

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

export function CalendarView({
  initialYear,
  initialMonth,
  todayKey,
  attendance,
  reports,
  onMarkAttendance,
  onClearAttendance,
  onQuickAddReport,
}: CalendarViewProps) {
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [noteDraft, setNoteDraft] = useState(attendance[todayKey]?.note ?? '');

  const cells = useMemo(() => buildMonthGrid(year, month), [year, month]);

  const reportsByDate = useMemo(() => {
    const map: Record<string, ReportItem[]> = {};
    for (const r of reports) {
      if (!map[r.dueDateSolar]) map[r.dueDateSolar] = [];
      map[r.dueDateSolar].push(r);
    }
    return map;
  }, [reports]);

  const handleSelectDay = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    setNoteDraft(attendance[dateKey]?.note ?? '');
  };

  const goPrevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const parsed = parseDateKey(todayKey);
    setYear(parsed.year);
    setMonth(parsed.month);
    handleSelectDay(todayKey);
  };

  const selectedSolar = parseDateKey(selectedDateKey);
  const selectedLunar = solarToLunar(selectedSolar.year, selectedSolar.month, selectedSolar.day);
  const selectedHoliday = getVietnameseHoliday(selectedSolar, selectedLunar);
  const selectedRecord = attendance[selectedDateKey] ?? null;
  const selectedReports = reportsByDate[selectedDateKey] ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* Month header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-5 h-5 text-indigo-600" />
          <h2 className="text-lg font-bold text-slate-900">
            Tháng {month} / {year}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goToday}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            Hôm nay
          </button>
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Tháng trước"
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Tháng sau"
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {WEEKDAY_HEADERS.map((wd, idx) => (
            <div
              key={wd}
              className={`py-2 text-center text-xs font-semibold ${
                idx >= 5 ? 'text-rose-600' : 'text-slate-600'
              }`}
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {cells.map((cell) => {
            const lunar = solarToLunar(cell.year, cell.month, cell.day);
            const holiday = getVietnameseHoliday(
              { year: cell.year, month: cell.month, day: cell.day },
              lunar
            );
            const rec = attendance[cell.dateKey];
            const meta = rec ? getAttendanceStatusMeta(rec.status) : null;
            const dayReports = reportsByDate[cell.dateKey] ?? [];
            const activeReports = dayReports.filter((r) => r.status !== 'completed');
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedDateKey;
            const isLunarSpecial = lunar.day === 1 || lunar.day === 15;

            return (
              <button
                key={cell.dateKey}
                type="button"
                data-testid={`calendar-day-${cell.dateKey}`}
                onClick={() => handleSelectDay(cell.dateKey)}
                className={`min-h-[88px] p-2 border-b border-r border-slate-100 text-left flex flex-col justify-between transition-colors ${
                  !cell.inCurrentMonth ? 'bg-slate-50/60 text-slate-400' : 'bg-white hover:bg-indigo-50/40'
                } ${isSelected ? 'ring-2 ring-inset ring-indigo-500 bg-indigo-50/40' : ''}`}
              >
                <div className="flex items-start justify-between w-full">
                  <span
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-sm font-semibold ${
                      isToday
                        ? 'bg-indigo-600 text-white'
                        : cell.inCurrentMonth
                        ? 'text-slate-900'
                        : 'text-slate-400'
                    }`}
                  >
                    {cell.day}
                  </span>
                  <span
                    className={`text-[11px] font-medium ${
                      isLunarSpecial || holiday ? 'text-rose-600 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {formatLunarShort(lunar)}
                  </span>
                </div>

                {holiday && (
                  <div className="text-[10px] text-rose-600 font-medium truncate" title={holiday}>
                    {holiday}
                  </div>
                )}

                <div className="flex flex-col gap-1 mt-1">
                  {meta && (
                    <span
                      className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded border truncate ${meta.badgeClass}`}
                    >
                      {meta.shortLabel}
                    </span>
                  )}
                  {activeReports.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded truncate">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" />
                      {activeReports.length} báo cáo
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Detail Drawer */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="text-sm font-bold text-slate-900">
              Ngày {String(selectedSolar.day).padStart(2, '0')}/{String(selectedSolar.month).padStart(2, '0')}/{selectedSolar.year}
              {selectedHoliday && (
                <span className="ml-2 text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                  {selectedHoliday}
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Âm lịch: {formatLunarFull(selectedLunar)} • Ngày{' '}
              {getCanChiDay(selectedSolar.year, selectedSolar.month, selectedSolar.day)} • Tháng{' '}
              {getCanChiMonth(selectedLunar.year, selectedLunar.month)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onQuickAddReport(selectedDateKey)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm báo cáo ngày này
          </button>
        </div>

        {/* 5 Attendance Status Buttons */}
        <div className="mt-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-700">Chấm công ngày này:</span>
            {selectedRecord && (
              <button
                type="button"
                onClick={() => {
                  onClearAttendance(selectedDateKey);
                  setNoteDraft('');
                }}
                className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
              >
                <Trash2 className="w-3 h-3" />
                Xóa chấm công
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {ATTENDANCE_STATUS_LIST.map((item) => {
              const active = selectedRecord?.status === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => onMarkAttendance(selectedDateKey, item.value, noteDraft)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    active
                      ? `${item.badgeClass} ring-2 ring-offset-1 ring-indigo-500`
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex gap-2">
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={() => {
                if (selectedRecord && noteDraft !== selectedRecord.note) {
                  onMarkAttendance(selectedDateKey, selectedRecord.status, noteDraft);
                }
              }}
              placeholder="Ghi chú công việc trong ngày (tùy chọn)..."
              className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {selectedReports.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-700 mb-1.5">Báo cáo đến hạn ngày này:</div>
            <ul className="space-y-1">
              {selectedReports.map((r) => {
                const bucket = getReminderBucket(r, todayKey);
                return (
                  <li
                    key={r.id}
                    className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100"
                  >
                    <span className={r.status === 'completed' ? 'line-through text-slate-400' : 'font-medium text-slate-800'}>
                      {r.title}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        bucket === 'overdue' || bucket === 'urgent_3' || bucket === 'today'
                          ? 'text-rose-600'
                          : bucket === 'warning_5'
                          ? 'text-amber-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {formatCountdownLabel(r, todayKey)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
