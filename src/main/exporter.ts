import ExcelJS from 'exceljs';
import type { AttendanceRecord } from '../shared/types';
import {
  ATTENDANCE_STATUS_LIST,
  getAttendanceStatusMeta,
  getMonthAttendanceRows,
  summarizeMonthAttendance,
} from '../shared/attendance';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function buildAttendanceWorkbookBuffer(
  year: number,
  month: number,
  attendance: Record<string, AttendanceRecord>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Lịch Chấm Công';
  workbook.created = new Date();

  const mm = String(month).padStart(2, '0');
  const sheet = workbook.addWorksheet(`Tháng ${mm}-${year}`, {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  sheet.columns = [
    { key: 'stt', width: 7 },
    { key: 'solar', width: 15 },
    { key: 'weekday', width: 13 },
    { key: 'lunar', width: 13 },
    { key: 'status', width: 24 },
    { key: 'note', width: 38 },
  ];

  // Row 1: Title
  sheet.mergeCells('A1:F1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = `BẢNG CHẤM CÔNG THÁNG ${mm}/${year}`;
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF1E293B' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 28;

  // Row 2: Subtitle
  sheet.mergeCells('A2:F2');
  const subCell = sheet.getCell('A2');
  subCell.value = `Xuất từ ứng dụng Lịch Chấm Công & Quản Lý Báo Cáo`;
  subCell.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF64748B' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };

  // Row 3: Table headers
  const headerRow = sheet.getRow(3);
  headerRow.values = ['STT', 'Ngày dương', 'Thứ', 'Ngày âm', 'Trạng thái', 'Ghi chú'];
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  const rows = getMonthAttendanceRows(year, month, attendance);
  rows.forEach((r, idx) => {
    const meta = r.record ? getAttendanceStatusMeta(r.record.status) : null;
    const excelRow = sheet.addRow([
      idx + 1,
      r.solarLabel,
      r.weekdayLabel,
      r.lunarLabel,
      meta ? meta.label : '',
      r.record?.note ?? '',
    ]);
    excelRow.height = 20;
    excelRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Arial', size: 10, color: { argb: 'FF0F172A' } };
      cell.alignment = {
        horizontal: colNumber === 6 ? 'left' : 'center',
        vertical: 'middle',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (r.isWeekend) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      if (colNumber === 5 && meta) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: meta.hexBg } };
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: meta.hexText } };
      }
    });
  });

  // Blank separator row + Summary section
  sheet.addRow([]);
  const summaryHeaderRow = sheet.addRow(['TỔNG HỢP CHẤM CÔNG THÁNG', '', '', '', 'Số ngày', '']);
  sheet.mergeCells(`A${summaryHeaderRow.number}:D${summaryHeaderRow.number}`);
  summaryHeaderRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF94A3B8' } },
      bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
      left: { style: 'thin', color: { argb: 'FF94A3B8' } },
      right: { style: 'thin', color: { argb: 'FF94A3B8' } },
    };
  });

  const summary = summarizeMonthAttendance(year, month, attendance);
  for (const statusMeta of ATTENDANCE_STATUS_LIST) {
    const sRow = sheet.addRow([
      statusMeta.label,
      '',
      '',
      '',
      summary.counts[statusMeta.value],
      '',
    ]);
    sheet.mergeCells(`A${sRow.number}:D${sRow.number}`);
    sRow.getCell(1).font = { name: 'Arial', size: 10 };
    sRow.getCell(5).font = { name: 'Arial', size: 10, bold: true };
    sRow.getCell(5).alignment = { horizontal: 'center' };
  }

  const totalRow = sheet.addRow([
    'Tổng số ngày đã chấm công',
    '',
    '',
    '',
    summary.totalMarkedDays,
    `Trên tổng ${summary.totalDaysInMonth} ngày trong tháng`,
  ]);
  sheet.mergeCells(`A${totalRow.number}:D${totalRow.number}`);
  totalRow.getCell(1).font = { name: 'Arial', size: 10, bold: true };
  totalRow.getCell(5).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };
  totalRow.getCell(5).alignment = { horizontal: 'center' };

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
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
    body { font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; font-size: 11px; margin: 0; }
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
        <th>Ghi chú</th>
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
