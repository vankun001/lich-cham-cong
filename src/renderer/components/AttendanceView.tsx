import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Wand2 } from 'lucide-react';
import type { ActionResult, AttendanceRecord, AttendanceStatus } from '../../shared/types';
import {
  ATTENDANCE_STATUS_LIST,
  getMonthAttendanceRows,
  summarizeMonthAttendance,
} from '../../shared/attendance';

interface AttendanceViewProps {
  initialYear: number;
  initialMonth: number;
  attendance: Record<string, AttendanceRecord>;
  onMarkAttendance: (dateKey: string, status: AttendanceStatus, note?: string) => void;
  onClearAttendance: (dateKey: string) => void;
  onBulkFillWorkdays: (year: number, month: number) => void;
  onExportExcel: (year: number, month: number) => Promise<ActionResult>;
  onExportPdf: (year: number, month: number) => Promise<ActionResult>;
}

export function AttendanceView({
  initialYear,
  initialMonth,
  attendance,
  onMarkAttendance,
  onClearAttendance,
  onBulkFillWorkdays,
  onExportExcel,
  onExportPdf,
}: AttendanceViewProps) {
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(initialMonth);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);

  const rows = useMemo(
    () => getMonthAttendanceRows(year, month, attendance),
    [year, month, attendance]
  );
  const summary = useMemo(
    () => summarizeMonthAttendance(year, month, attendance),
    [year, month, attendance]
  );

  const handleExport = async (type: 'excel' | 'pdf') => {
    setExporting(type);
    setFeedback(null);
    try {
      const res =
        type === 'excel'
          ? await onExportExcel(year, month)
          : await onExportPdf(year, month);
      if (res.ok && res.filePath) {
        setFeedback(`Đã xuất file thành công: ${res.filePath}`);
      } else if (!res.canceled && res.error) {
        setFeedback(`Lỗi xuất file: ${res.error}`);
      }
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Controls & Export Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600" htmlFor="att-month">
            Tháng:
          </label>
          <select
            id="att-month"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
          </select>

          <label className="text-xs font-semibold text-slate-600 ml-2" htmlFor="att-year">
            Năm:
          </label>
          <input
            id="att-year"
            type="number"
            min={1900}
            max={2100}
            value={year}
            onChange={(e) => setYear(Number(e.target.value) || initialYear)}
            className="w-20 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onBulkFillWorkdays(year, month)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            <Wand2 className="w-3.5 h-3.5 text-indigo-600" />
            Điền ngày hành chính chưa chấm
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('excel')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {exporting === 'excel' ? 'Đang xuất...' : 'Xuất Excel (.xlsx)'}
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => handleExport('pdf')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <FileText className="w-3.5 h-3.5" />
            {exporting === 'pdf' ? 'Đang xuất...' : 'Xuất PDF'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
          <Download className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* 5 Status Summary Cards + Total */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {ATTENDANCE_STATUS_LIST.map((item) => (
          <div
            key={item.value}
            className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm flex flex-col justify-between"
          >
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${item.dotClass}`} />
              <span className="text-[11px] font-semibold text-slate-600">{item.label}</span>
            </div>
            <div
              data-testid={`summary-count-${item.value}`}
              className="text-2xl font-bold text-slate-900 mt-2"
            >
              {summary.counts[item.value]}
            </div>
            <div className="text-[10px] text-slate-400">ngày trong tháng</div>
          </div>
        ))}

        <div className="bg-indigo-900 text-white rounded-xl p-3 shadow-sm flex flex-col justify-between">
          <span className="text-[11px] font-semibold text-indigo-200">Tổng đã chấm</span>
          <div className="text-2xl font-bold mt-2">
            {summary.totalMarkedDays}
            <span className="text-sm font-normal text-indigo-300">/{summary.totalDaysInMonth}</span>
          </div>
          <div className="text-[10px] text-indigo-200">ngày</div>
        </div>
      </div>

      {/* Daily Attendance Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="py-2.5 px-3 text-center w-12">STT</th>
                <th className="py-2.5 px-3 text-center w-28">Ngày dương</th>
                <th className="py-2.5 px-3 text-center w-24">Thứ</th>
                <th className="py-2.5 px-3 text-center w-24">Ngày âm</th>
                <th className="py-2.5 px-3 text-left w-56">Trạng thái chấm công</th>
                <th className="py-2.5 px-3 text-left">Nội dung thực hiện / Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, index) => (
                <tr
                  key={row.dateKey}
                  className={row.isWeekend ? 'bg-slate-50/70' : 'hover:bg-indigo-50/20'}
                >
                  <td className="py-2 px-3 text-center text-slate-500">{index + 1}</td>
                  <td className="py-2 px-3 text-center font-semibold text-slate-800">
                    {row.solarLabel}
                  </td>
                  <td
                    className={`py-2 px-3 text-center ${
                      row.isWeekend ? 'text-rose-600 font-semibold' : 'text-slate-600'
                    }`}
                  >
                    {row.weekdayLabel}
                  </td>
                  <td className="py-2 px-3 text-center text-slate-500">{row.lunarLabel}</td>
                  <td className="py-2 px-3">
                    <select
                      aria-label={`Trạng thái ngày ${row.solarLabel}`}
                      value={row.record?.status ?? ''}
                      onChange={(e) => {
                        const val = e.target.value as AttendanceStatus | '';
                        if (!val) {
                          onClearAttendance(row.dateKey);
                        } else {
                          onMarkAttendance(row.dateKey, val, row.record?.note ?? '');
                        }
                      }}
                      className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="">-- Chưa chấm --</option>
                      {ATTENDANCE_STATUS_LIST.map((st) => (
                        <option key={st.value} value={st.value}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="text"
                      value={row.record?.note ?? ''}
                      disabled={!row.record}
                      onChange={(e) => {
                        if (row.record) {
                          onMarkAttendance(row.dateKey, row.record.status, e.target.value);
                        }
                      }}
                      placeholder={row.record ? 'Nhập ghi chú...' : 'Chọn trạng thái trước'}
                      className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
