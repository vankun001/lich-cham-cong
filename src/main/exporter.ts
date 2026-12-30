import ExcelJS from 'exceljs';
import type { AttendanceRecord } from '../shared/types';
import {
  ATTENDANCE_STATUS_LIST,
  getAttendanceStatusMeta,
  getMonthAttendanceRows,
  summarizeMonthAttendance,
} from '../shared/attendance';
import { buildAttendancePrintHtml } from '../shared/printHtml';

export { buildAttendancePrintHtml };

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
