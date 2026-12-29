// @vitest-environment node
import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import {
  buildAttendanceWorkbookBuffer,
  buildAttendancePrintHtml,
} from '../src/main/exporter';
import type { AttendanceRecord } from '../src/shared/types';

const sampleAttendance: Record<string, AttendanceRecord> = {
  '2026-12-01': { status: 'unit', note: 'Trực ban', updatedAt: '' },
  '2026-12-02': { status: 'business_trip', note: 'Công tác tỉnh', updatedAt: '' },
  '2026-12-03': { status: 'training', note: 'Tập huấn nghiệp vụ', updatedAt: '' },
  '2026-12-04': { status: 'short_leave', note: 'Việc gia đình', updatedAt: '' },
  '2026-12-05': { status: 'annual_leave', note: 'Nghỉ phép năm', updatedAt: '' },
};

describe('Monthly attendance Excel (.xlsx) and PDF HTML exporters', () => {
  it('builds a valid .xlsx workbook with all days, lunar dates, and 5-status summary', async () => {
    const buffer = await buildAttendanceWorkbookBuffer(2026, 12, sampleAttendance);
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBeGreaterThan(1000);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(new Uint8Array(buffer).buffer);
    const sheet = wb.worksheets[0];
    expect(sheet).toBeDefined();

    // Title row
    expect(String(sheet.getCell('A1').value)).toContain('BẢNG CHẤM CÔNG THÁNG 12/2026');

    // Header row (row 3)
    const headers = [1, 2, 3, 4, 5, 6].map((c) => String(sheet.getRow(3).getCell(c).value));
    expect(headers).toEqual(['STT', 'Ngày dương', 'Thứ', 'Ngày âm', 'Trạng thái', 'Ghi chú']);

    // Day 1..31 rows (rows 4..34)
    expect(sheet.getRow(4).getCell(2).value).toBe('01/12/2026');
    expect(sheet.getRow(4).getCell(5).value).toBe('Làm việc tại đơn vị');
    expect(sheet.getRow(5).getCell(5).value).toBe('Công tác');
    expect(sheet.getRow(6).getCell(5).value).toBe('Tập huấn');
    expect(sheet.getRow(7).getCell(5).value).toBe('Nghỉ tranh thủ');
    expect(sheet.getRow(8).getCell(5).value).toBe('Nghỉ phép');
    expect(sheet.getRow(34).getCell(2).value).toBe('31/12/2026');

    // Summary rows contain all 5 statuses and counts
    const allText: string[] = [];
    sheet.eachRow((row) => {
      allText.push(row.values ? String(row.values) : '');
    });
    const joined = allText.join('\n');
    expect(joined).toContain('TỔNG HỢP CHẤM CÔNG');
    expect(joined).toContain('Làm việc tại đơn vị');
    expect(joined).toContain('Nghỉ tranh thủ');
  });

  it('builds clean A4 print HTML containing all days and summary table', () => {
    const html = buildAttendancePrintHtml(2026, 12, sampleAttendance);
    expect(html).toContain('BẢNG CHẤM CÔNG THÁNG 12/2026');
    expect(html).toContain('01/12/2026');
    expect(html).toContain('31/12/2026');
    expect(html).toContain('Làm việc tại đơn vị');
    expect(html).toContain('Nghỉ tranh thủ');
    expect(html).toContain('Tập huấn nghiệp vụ');
  });
});
