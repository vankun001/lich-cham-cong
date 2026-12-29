import { CheckCircle2, ExternalLink, Pin, X } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, NavTab, ReportItem } from '../../shared/types';
import {
  formatLunarFull,
  getCanChiDay,
  getCanChiMonth,
  getVietnameseHoliday,
  parseDateKey,
  solarToLunar,
} from '../../shared/lunar';
import { getAttendanceStatusMeta } from '../../shared/attendance';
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
  const todaySolar = parseDateKey(todayKey);
  const todayLunar = solarToLunar(todaySolar.year, todaySolar.month, todaySolar.day);
  const holiday = getVietnameseHoliday(todaySolar, todayLunar);
  const todayRecord = attendance[todayKey] ?? null;
  const todayMeta = todayRecord ? getAttendanceStatusMeta(todayRecord.status) : null;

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

      {/* Today Block */}
      <div className="px-3.5 py-3 bg-gradient-to-b from-indigo-50 to-white border-b border-slate-100">
        <div className="flex items-baseline justify-between">
          <span className="text-xl font-extrabold text-indigo-950">
            {String(todaySolar.day).padStart(2, '0')}/{String(todaySolar.month).padStart(2, '0')}/{todaySolar.year}
          </span>
          {holiday && (
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
              {holiday}
            </span>
          )}
        </div>
        <div className="text-[11px] font-medium text-slate-600 mt-0.5">
          {formatLunarFull(todayLunar)}
        </div>
        <div className="text-[11px] text-slate-400">
          Ngày {getCanChiDay(todaySolar.year, todaySolar.month, todaySolar.day)} • Tháng{' '}
          {getCanChiMonth(todayLunar.year, todayLunar.month)}
        </div>

        <div className="mt-2.5">
          {todayMeta ? (
            <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800">
              <span className="flex items-center gap-1 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {todayMeta.label}
              </span>
              <button
                type="button"
                onClick={() => onOpenMain('attendance')}
                className="text-indigo-700 font-semibold hover:underline"
              >
                Đổi
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onMarkAttendance(todayKey, 'unit')}
              className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
            >
              Chấm công: Làm việc tại đơn vị
            </button>
          )}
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
