import type { AttendanceRecord } from './types';
import {
  ATTENDANCE_STATUS_LIST,
  getAttendanceStatusMeta,
  getMonthAttendanceRows,
  summarizeMonthAttendance,
} from './attendance';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildAttendancePrintHtml(
  year: number,
  month: number,
  attendance: Record<string, AttendanceRecord>
): string {
  const mm = String(month).padStart(2, '0');
  const rows = getMonthAttendanceRows(year, month, attendance);
  const summary = summarizeMonthAttendance(year, month, attendance);

  const tableRowsHtml = rows
    .map((r, idx) => {
      const meta = r.record ? getAttendanceStatusMeta(r.record.status) : null;
      const bg = r.isWeekend ? 'background:#f8fafc;' : '';
      return `<tr style="${bg}">
        <td style="text-align:center;">${idx + 1}</td>
        <td style="text-align:center;">${r.solarLabel}</td>
        <td style="text-align:center;">${r.weekdayLabel}</td>
        <td style="text-align:center;">${r.lunarLabel}</td>
        <td style="text-align:center;font-weight:${meta ? '600' : '400'};">${meta ? escapeHtml(meta.label) : ''}</td>
        <td>${escapeHtml(r.record?.note ?? '')}</td>
      </tr>`;
    })
    .join('\n');

  const summaryRowsHtml = ATTENDANCE_STATUS_LIST.map(
    (meta) => `<tr>
      <td>${escapeHtml(meta.label)}</td>
      <td style="text-align:center;font-weight:700;">${summary.counts[meta.value]}</td>
    </tr>`
  ).join('\n');

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Bảng chấm công tháng ${mm}/${year}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; padding: 12px; }
    h1 { text-align: center; font-size: 16px; margin: 0 0 4px 0; color: #1e3a8a; }
    .sub { text-align: center; font-size: 10px; color: #64748b; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 6px; }
    th { background: #1e3a8a; color: #ffffff; font-weight: 600; }
    .summary { width: 55%; }
    .summary th { background: #e2e8f0; color: #0f172a; }
  </style>
</head>
<body>
  <h1>BẢNG CHẤM CÔNG THÁNG ${mm}/${year}</h1>
  <div class="sub">Tổng hợp chấm công cá nhân theo ngày (kèm Lịch Âm Việt Nam)</div>
  <table>
    <thead>
      <tr>
        <th style="width:36px;">STT</th>
        <th style="width:88px;">Ngày dương</th>
        <th style="width:74px;">Thứ</th>
        <th style="width:68px;">Ngày âm</th>
        <th style="width:150px;">Trạng thái</th>
        <th>Nội dung thực hiện / Ghi chú</th>
      </tr>
    </thead>
    <tbody>
      ${tableRowsHtml}
    </tbody>
  </table>
  <table class="summary">
    <thead>
      <tr>
        <th>Tổng hợp trạng thái</th>
        <th style="width:90px;">Số ngày</th>
      </tr>
    </thead>
    <tbody>
      ${summaryRowsHtml}
      <tr>
        <td><strong>Tổng số ngày đã chấm công</strong></td>
        <td style="text-align:center;font-weight:700;color:#1e3a8a;">${summary.totalMarkedDays} / ${summary.totalDaysInMonth}</td>
      </tr>
    </tbody>
  </table>
</body>
</html>`;
}
