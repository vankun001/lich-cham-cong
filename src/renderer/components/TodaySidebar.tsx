import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, ReportItem } from '../../shared/types';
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
import { formatCountdownLabel, getDaysRemaining, getReminderBucket } from '../../shared/reports';

interface TodaySidebarProps {
  todayKey: string;
  attendance: Record<string, AttendanceRecord>;
  reports: ReportItem[];
  onMarkAttendance: (dateKey: string, status: AttendanceStatus, note?: string) => void;
  onOpenReports: () => void;
}

export function TodaySidebar({
  todayKey,
  attendance,
  reports,
  onMarkAttendance,
  onOpenReports,
}: TodaySidebarProps) {
  const [dayOffset, setDayOffset] = useState<-1 | 0 | 1>(0);
  const targetKey = dayOffset === 0 ? todayKey : shiftDateKey(todayKey, dayOffset);
  const targetSolar = parseDateKey(targetKey);
  const targetLunar = solarToLunar(targetSolar.year, targetSolar.month, targetSolar.day);
  const holiday = getVietnameseHoliday(targetSolar, targetLunar);
  const targetRecord = attendance[targetKey] ?? null;
  const targetMeta = targetRecord ? getAttendanceStatusMeta(targetRecord.status) : null;
  const [noteDraft, setNoteDraft] = useState(targetRecord?.note ?? '');

  useEffect(() => {
    setNoteDraft(attendance[targetKey]?.note ?? '');
  }, [targetKey, attendance]);

  const dayTabs: Array<{ offset: -1 | 0 | 1; label: string }> = [
    { offset: -1, label: 'Hôm qua' },
    { offset: 0, label: 'Hôm nay' },
    { offset: 1, label: 'Ngày mai' },
  ];

  const urgentReports = reports
    .filter((r) => r.status !== 'completed')
    .map((r) => ({
      report: r,
      daysRemaining: getDaysRemaining(r.dueDateSolar, todayKey),
      bucket: getReminderBucket(r, todayKey),
    }))
    .filter((item) => item.daysRemaining <= 5)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const overdueOrToday = urgentReports.filter((i) => i.bucket === 'overdue' || i.bucket === 'today');
  const within3Days = urgentReports.filter((i) => i.bucket === 'urgent_3');
  const within5Days = urgentReports.filter((i) => i.bucket === 'warning_5');

  return (
    <aside className="flex flex-col gap-4">
      {/* Today / Yesterday / Tomorrow Lunar + Solar Card */}
      <div className="bg-gradient-to-br from-indigo-900 via-indigo-800 to-blue-900 text-white rounded-xl p-4 shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-white/10 p-0.5 rounded-lg">
            {dayTabs.map((tab) => (
              <button
                key={tab.offset}
                type="button"
                onClick={() => setDayOffset(tab.offset)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  dayOffset === tab.offset
                    ? 'bg-white text-indigo-900'
                    : 'text-indigo-100 hover:bg-white/15'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="text-2xl font-bold mt-2">
          {String(targetSolar.day).padStart(2, '0')}/{String(targetSolar.month).padStart(2, '0')}/{targetSolar.year}
        </div>
        <div className="text-xs text-indigo-100 mt-1">{formatLunarFull(targetLunar)}</div>
        <div className="text-xs text-indigo-200 mt-0.5">
          Ngày {getCanChiDay(targetSolar.year, targetSolar.month, targetSolar.day)} • Tháng{' '}
          {getCanChiMonth(targetLunar.year, targetLunar.month)}
        </div>
        {holiday && (
          <div className="mt-2 inline-block px-2 py-0.5 rounded-full bg-rose-500/30 border border-rose-300/40 text-xs font-semibold text-rose-100">
            {holiday}
          </div>
        )}

        <div className="mt-4 pt-3 border-t border-white/15">
          {targetMeta ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  Đã chấm: <strong>{targetMeta.label}</strong>
                </span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onMarkAttendance(targetKey, 'unit', '')}
              className="w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors shadow-sm"
            >
              Chấm công: Làm việc tại đơn vị
            </button>
          )}

          {/* Quick 5-status switcher */}
          <div className="mt-2.5 flex flex-wrap gap-1">
            {ATTENDANCE_STATUS_LIST.map((item) => {
              const active = targetRecord?.status === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => onMarkAttendance(targetKey, item.value, noteDraft)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-white text-indigo-900 font-bold'
                      : 'bg-white/10 text-indigo-100 hover:bg-white/20'
                  }`}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Daily work content input */}
          <div className="mt-2.5 flex gap-1.5">
            <input
              type="text"
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
              onBlur={() => {
                if (targetRecord && noteDraft !== targetRecord.note) {
                  onMarkAttendance(targetKey, targetRecord.status, noteDraft);
                }
              }}
              placeholder="Nội dung thực hiện trong ngày..."
              className="flex-1 text-[11px] px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/20 text-white placeholder:text-indigo-200/70 focus:outline-none focus:bg-white/15"
            />
          </div>
        </div>
      </div>

      {/* Urgent Reminders Box */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BellRing className="w-4 h-4 text-rose-600" />
            <h3 className="text-sm font-bold text-slate-900">Nhắc việc sắp đến hạn</h3>
          </div>
          <button
            type="button"
            onClick={onOpenReports}
            className="text-xs font-semibold text-indigo-600 hover:underline"
          >
            Xem tất cả
          </button>
        </div>

        {urgentReports.length === 0 ? (
          <p className="text-xs text-slate-500 py-3 text-center">
            Không có báo cáo nào đến hạn trong 5 ngày tới.
          </p>
        ) : (
          <div className="space-y-3">
            {overdueOrToday.length > 0 && (
              <div>
                <div className="flex items-center gap-1 text-[11px] font-bold uppercase text-rose-700 mb-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Quá hạn & Hôm nay ({overdueOrToday.length})
                </div>
                <ul className="space-y-1.5">
                  {overdueOrToday.map(({ report }) => (
                    <li
                      key={report.id}
                      onClick={onOpenReports}
                      className="cursor-pointer p-2 rounded-lg bg-rose-50 border border-rose-200 hover:bg-rose-100/70"
                    >
                      <div className="text-xs font-semibold text-slate-900">{report.title}</div>
                      <div className="text-[11px] text-rose-700 font-medium mt-0.5">
                        {formatCountdownLabel(report, todayKey)} • {report.dueDateSolar}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {within3Days.length > 0 && (
              <div>
                <div className="flex items-center gap-1 text-[11px] font-bold uppercase text-rose-600 mb-1">
                  <Clock className="w-3.5 h-3.5" />
                  Gấp — Còn 1–3 ngày ({within3Days.length})
                </div>
                <ul className="space-y-1.5">
                  {within3Days.map(({ report }) => (
                    <li
                      key={report.id}
                      onClick={onOpenReports}
                      className="cursor-pointer p-2 rounded-lg bg-rose-50/70 border border-rose-200 hover:bg-rose-100/50"
                    >
                      <div className="text-xs font-semibold text-slate-900">{report.title}</div>
                      <div className="text-[11px] text-rose-600 font-medium mt-0.5">
                        {formatCountdownLabel(report, todayKey)} • {report.dueDateSolar}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {within5Days.length > 0 && (
              <div>
                <div className="flex items-center gap-1 text-[11px] font-bold uppercase text-amber-700 mb-1">
                  <Clock className="w-3.5 h-3.5" />
                  Chuẩn bị — Còn 4–5 ngày ({within5Days.length})
                </div>
                <ul className="space-y-1.5">
                  {within5Days.map(({ report }) => (
                    <li
                      key={report.id}
                      onClick={onOpenReports}
                      className="cursor-pointer p-2 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100/60"
                    >
                      <div className="text-xs font-semibold text-slate-900">{report.title}</div>
                      <div className="text-[11px] text-amber-700 font-medium mt-0.5">
                        {formatCountdownLabel(report, todayKey)} • {report.dueDateSolar}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
