import { useState } from 'react';
import { CheckCircle2, ExternalLink, Pin, X } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, NavTab, ReportItem } from '../../shared/types';
import {
  formatLunarFull,
  getCanChiDay,
  getCanChiMonth,
  getVietnameseHoliday,
  parseDateKey,
  shiftDateKey,
  solarToLunar,
} from '../../shared/lunar';
import { ATTENDANCE_STATUS_LIST, getAttendanceStatusMeta } from '../../shared/attendance';
import { formatCountdownLabel, getDaysRemaining } from '../../shared/reports';

interface MiniWidgetProps {
  todayKey: string;
  attendance: Record<string, AttendanceRecord>;
  reports: ReportItem[];
  alwaysOnTop: boolean;
  onMarkAttendance: (dateKey: string, status: AttendanceStatus) => void;
  onOpenMain: (tab?: NavTab) => void;
  onTogglePin: () => void;
  onHide: () => void;
}

export function MiniWidget({
  todayKey,
  attendance,
  reports,
  alwaysOnTop,
  onMarkAttendance,
  onOpenMain,
  onTogglePin,
  onHide,
}: MiniWidgetProps) {
  const [dayOffset, setDayOffset] = useState<-1 | 0 | 1>(0);
  const targetKey = dayOffset === 0 ? todayKey : shiftDateKey(todayKey, dayOffset);
  const targetSolar = parseDateKey(targetKey);
  const targetLunar = solarToLunar(targetSolar.year, targetSolar.month, targetSolar.day);
  const holiday = getVietnameseHoliday(targetSolar, targetLunar);
  const targetRecord = attendance[targetKey] ?? null;
  const targetMeta = targetRecord ? getAttendanceStatusMeta(targetRecord.status) : null;

  const dayTabs: Array<{ offset: -1 | 0 | 1; label: string }> = [
    { offset: -1, label: 'Hôm qua' },
    { offset: 0, label: 'Hôm nay' },
    { offset: 1, label: 'Ngày mai' },
  ];

  const upcoming = reports
    .filter((r) => r.status !== 'completed')
    .map((r) => ({ report: r, diff: getDaysRemaining(r.dueDateSolar, todayKey) }))
    .filter((i) => i.diff <= 5)
    .sort((a, b) => a.diff - b.diff)
    .slice(0, 5);

  return (
    <div className="h-full w-full flex flex-col bg-white border border-slate-200 select-none overflow-hidden">
      {/* Draggable Title Bar */}
      <div className="drag-region bg-indigo-900 text-white px-3 py-2 flex items-center justify-between">
        <span className="text-[11px] font-bold tracking-wide">Lịch Âm – Việc Hôm Nay</span>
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
            title="Mở ứng dụng chính"
            onClick={() => onOpenMain('calendar')}
            className="p-1 rounded text-indigo-200 hover:bg-white/15"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Ẩn Mini Widget"
            onClick={onHide}
            className="p-1 rounded text-indigo-200 hover:bg-white/15"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Day Switcher & Today/Yesterday/Tomorrow Block */}
      <div className="px-3.5 py-2.5 bg-gradient-to-b from-indigo-50 to-white border-b border-slate-100">
        <div className="flex items-center gap-1 mb-1.5">
          {dayTabs.map((tab) => (
            <button
              key={tab.offset}
              type="button"
              onClick={() => setDayOffset(tab.offset)}
              className={`flex-1 py-1 rounded text-[10px] font-bold transition-colors ${
                dayOffset === tab.offset
                  ? 'bg-indigo-700 text-white'
                  : 'bg-indigo-100/70 text-indigo-800 hover:bg-indigo-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-baseline justify-between">
          <span className="text-lg font-extrabold text-indigo-950">
            {String(targetSolar.day).padStart(2, '0')}/{String(targetSolar.month).padStart(2, '0')}/{targetSolar.year}
          </span>
          {holiday && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
              {holiday}
            </span>
          )}
        </div>
        <div className="text-[11px] font-medium text-slate-600 mt-0.5">
          {formatLunarFull(targetLunar)}
        </div>
        <div className="text-[11px] text-slate-400">
          Ngày {getCanChiDay(targetSolar.year, targetSolar.month, targetSolar.day)} • Tháng{' '}
          {getCanChiMonth(targetLunar.year, targetLunar.month)}
        </div>

        <div className="mt-2">
          {targetMeta ? (
            <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
              <span className="flex items-center gap-1 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {targetMeta.label}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onMarkAttendance(targetKey, 'unit')}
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
                onClick={() => onMarkAttendance(targetKey, st.value)}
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
        </div>
      </div>

      {/* Upcoming Reports (<= 5 days) */}
      <div className="flex-1 p-3 overflow-y-auto">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold uppercase text-slate-500">
            Báo cáo sắp hạn (≤ 5 ngày)
          </span>
          <button
            type="button"
            onClick={() => onOpenMain('reports')}
            className="text-[11px] font-semibold text-indigo-600 hover:underline"
          >
            Quản lý
          </button>
        </div>

        {upcoming.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-6">
            Không có báo cáo gấp trong 5 ngày tới.
          </div>
        ) : (
          <ul className="space-y-1.5">
            {upcoming.map(({ report, diff }) => (
              <li
                key={report.id}
                onClick={() => onOpenMain('reports')}
                className={`cursor-pointer p-2 rounded-lg border text-xs transition-colors ${
                  diff <= 3
                    ? 'bg-rose-50 border-rose-200 hover:bg-rose-100/70'
                    : 'bg-amber-50 border-amber-200 hover:bg-amber-100/70'
                }`}
              >
                <div className="font-semibold text-slate-900 truncate">{report.title}</div>
                <div
                  className={`text-[10px] font-semibold mt-0.5 ${
                    diff <= 3 ? 'text-rose-700' : 'text-amber-800'
                  }`}
                >
                  {formatCountdownLabel(report, todayKey)} • {report.dueDateSolar}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
