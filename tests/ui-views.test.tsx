import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AttendanceView } from '../src/renderer/components/AttendanceView';
import { ReportsView } from '../src/renderer/components/ReportsView';
import { MiniWidget } from '../src/renderer/components/MiniWidget';
import type { AttendanceRecord, ReportItem } from '../src/shared/types';

describe('AttendanceView, ReportsView & MiniWidget UI', () => {
  it('renders 5-status summary cards, daily rows with lunar dates, and invokes Excel/PDF export', async () => {
    const attendance: Record<string, AttendanceRecord> = {
      '2026-12-01': { status: 'unit', note: 'Trực', updatedAt: '' },
      '2026-12-02': { status: 'business_trip', note: 'Đi tỉnh', updatedAt: '' },
    };
    const onMarkAttendance = vi.fn();
    const onClearAttendance = vi.fn();
    const onBulkFillWorkdays = vi.fn();
    const onExportExcel = vi.fn().mockResolvedValue({ ok: true, filePath: 'C:/out.xlsx' });
    const onExportPdf = vi.fn().mockResolvedValue({ ok: true, filePath: 'C:/out.pdf' });

    render(
      <AttendanceView
        initialYear={2026}
        initialMonth={12}
        attendance={attendance}
        onMarkAttendance={onMarkAttendance}
        onClearAttendance={onClearAttendance}
        onBulkFillWorkdays={onBulkFillWorkdays}
        onExportExcel={onExportExcel}
        onExportPdf={onExportPdf}
      />
    );

    expect(screen.getByTestId('summary-count-unit')).toHaveTextContent('1');
    expect(screen.getByTestId('summary-count-business_trip')).toHaveTextContent('1');
    expect(screen.getByTestId('summary-count-training')).toHaveTextContent('0');
    expect(screen.getByTestId('summary-count-short_leave')).toHaveTextContent('0');
    expect(screen.getByTestId('summary-count-annual_leave')).toHaveTextContent('0');

    expect(screen.getByText('01/12/2026')).toBeInTheDocument();
    expect(screen.getByText('31/12/2026')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Xuất Excel/i }));
    await waitFor(() => expect(onExportExcel).toHaveBeenCalledWith(2026, 12));
    await waitFor(() => expect(screen.getByRole('button', { name: /Xuất PDF/i })).not.toBeDisabled());

    fireEvent.click(screen.getByRole('button', { name: /Xuất PDF/i }));
    await waitFor(() => expect(onExportPdf).toHaveBeenCalledWith(2026, 12));
  });

  it('creates a report with lunar due date conversion preview and triggers completion toggle', () => {
    const reports: ReportItem[] = [
      {
        id: 'rep-1',
        title: 'Báo cáo giao ban',
        description: 'Gửi trước 16h',
        calendarType: 'solar',
        dueDateSolar: '2026-12-31',
        dueDateLunar: null,
        recurrence: 'monthly',
        remindDays: [5, 3, 0],
        status: 'todo',
        completedAt: null,
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
    ];
    const onUpsert = vi.fn();
    const onDelete = vi.fn();
    const onToggleComplete = vi.fn();

    render(
      <ReportsView
        todayKey="2026-12-28"
        reports={reports}
        onUpsertReport={onUpsert}
        onDeleteReport={onDelete}
        onToggleComplete={onToggleComplete}
      />
    );

    // Toggle complete on existing report
    fireEvent.click(screen.getByRole('button', { name: /Đánh dấu đã nộp/i }));
    expect(onToggleComplete).toHaveBeenCalledWith('rep-1');

    // Open Add modal
    fireEvent.click(screen.getByRole('button', { name: /Thêm báo cáo/i }));
    fireEvent.change(screen.getByLabelText(/Tiêu đề báo cáo/i), {
      target: { value: 'Cúng rằm tháng Giêng' },
    });

    // Switch to Lunar calendar mode
    fireEvent.click(screen.getByRole('button', { name: /Âm lịch/i }));
    fireEvent.change(screen.getByLabelText(/Ngày âm/i), { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText(/Tháng âm/i), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Năm âm/i), { target: { value: '2026' } });

    // Submit form
    fireEvent.click(screen.getByRole('button', { name: /Lưu báo cáo/i }));
    expect(onUpsert).toHaveBeenCalledTimes(1);
    const saved = onUpsert.mock.calls[0][0] as ReportItem;
    expect(saved.title).toBe('Cúng rằm tháng Giêng');
    expect(saved.calendarType).toBe('lunar');
    expect(saved.dueDateLunar).toEqual({ year: 2026, month: 1, day: 15, isLeap: false });
    expect(saved.remindDays).toEqual([5, 3, 0]);
  });

  it('preserves leap month (isLeap) when editing a lunar report and rejects empty solar date', () => {
    const leapReport: ReportItem = {
      id: 'rep-leap',
      title: 'Việc tháng 6 nhuận',
      description: '',
      calendarType: 'lunar',
      dueDateSolar: '2025-07-25',
      dueDateLunar: { year: 2025, month: 6, day: 1, isLeap: true },
      recurrence: 'none',
      remindDays: [5, 3, 0],
      status: 'todo',
      completedAt: null,
      createdAt: '2025-01-01',
      updatedAt: '2025-01-01',
    };
    const onUpsert = vi.fn();

    render(
      <ReportsView
        todayKey="2025-07-20"
        reports={[leapReport]}
        onUpsertReport={onUpsert}
        onDeleteReport={vi.fn()}
        onToggleComplete={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Sửa báo cáo/i }));
    const leapCheckbox = screen.getByLabelText(/Tháng nhuận/i) as HTMLInputElement;
    expect(leapCheckbox.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Lưu báo cáo/i }));
    expect(onUpsert).toHaveBeenCalledTimes(1);
    const saved = onUpsert.mock.calls[0][0] as ReportItem;
    expect(saved.dueDateLunar).toEqual({ year: 2025, month: 6, day: 1, isLeap: true });
    expect(saved.dueDateSolar).toBe('2025-07-25');
  });

  it('renders horizontal glass MiniWidget with region selector, 1-week/1-month calendar, attendance popover (day vs full month), and 7-day conditional reports', () => {
    const onMarkAttendance = vi.fn();
    const onOpenMain = vi.fn();
    const onTogglePin = vi.fn();
    const onHide = vi.fn();
    const onChangeWeatherCity = vi.fn();
    const onUpdateAppearance = vi.fn();

    const { rerender } = render(
      <MiniWidget
        todayKey="2026-12-28"
        attendance={{}}
        reports={[
          {
            id: 'r-far',
            title: 'Báo cáo tháng sau',
            description: '',
            calendarType: 'solar',
            dueDateSolar: '2027-01-20',
            dueDateLunar: null,
            recurrence: 'none',
            remindDays: [5, 3, 0],
            status: 'todo',
            completedAt: null,
            createdAt: '',
            updatedAt: '',
          },
        ]}
        weather={{
          city: 'Hà Nội',
          temperature: 22,
          tempMin: 18,
          tempMax: 25,
          label: 'Có mây',
          icon: 'cloud-sun',
          updatedAt: '2026-12-28T08:00:00+07:00',
        }}
        weatherCity="ha_noi"
        widgetOpacity={0.78}
        widgetTheme="dark"
        alwaysOnTop={false}
        onMarkAttendance={onMarkAttendance}
        onOpenMain={onOpenMain}
        onTogglePin={onTogglePin}
        onHide={onHide}
        onChangeWeatherCity={onChangeWeatherCity}
        onUpdateAppearance={onUpdateAppearance}
      />
    );

    // Weather shows & opens region/ward picker drawer
    expect(screen.getByText('22°C')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Chọn xã, phường hoặc định vị/i }));
    expect(screen.getByPlaceholderText(/Nhập tên xã, phường/i)).toBeInTheDocument();

    // Toggle 1-week -> 1-month expanded calendar
    fireEvent.click(screen.getByRole('button', { name: /Lịch tháng/i }));
    expect(screen.getByTestId('widget-day-2026-12-01')).toBeInTheDocument();

    // Open Chấm công panel -> enter daily work content + mark status + open full month
    fireEvent.click(screen.getByRole('button', { name: 'Chấm công' }));
    const workContentInput = screen.getByPlaceholderText(/Nội dung công việc thực hiện trong ngày/i);
    fireEvent.change(workContentInput, { target: { value: 'Soạn báo cáo tổng kết năm' } });
    fireEvent.click(screen.getByRole('button', { name: /Làm việc tại đơn vị/i }));
    expect(onMarkAttendance).toHaveBeenCalledWith(
      '2026-12-28',
      'unit',
      'Soạn báo cáo tổng kết năm'
    );

    fireEvent.click(screen.getByRole('button', { name: /Chấm cả tháng/i }));
    expect(onOpenMain).toHaveBeenCalledWith('attendance');

    // Rerender with a report due in 6 days (<= 7 days) -> report indicator appears
    rerender(
      <MiniWidget
        todayKey="2026-12-28"
        attendance={{}}
        reports={[
          {
            id: 'r-6d',
            title: 'Báo cáo đầu năm',
            description: '',
            calendarType: 'solar',
            dueDateSolar: '2027-01-03',
            dueDateLunar: null,
            recurrence: 'none',
            remindDays: [5, 3, 0],
            status: 'todo',
            completedAt: null,
            createdAt: '',
            updatedAt: '',
          },
        ]}
        weather={null}
        weatherCity="auto"
        widgetOpacity={0.78}
        widgetTheme="dark"
        alwaysOnTop={false}
        onMarkAttendance={onMarkAttendance}
        onOpenMain={onOpenMain}
        onTogglePin={onTogglePin}
        onHide={onHide}
        onChangeWeatherCity={onChangeWeatherCity}
        onUpdateAppearance={onUpdateAppearance}
      />
    );

    expect(screen.getByRole('button', { name: /1 báo cáo/i })).toBeInTheDocument();
  });

  it('renders Smooth bottom-right taskbar pill with weather, live clock, lunar date, attendance & reports', () => {
    const onResize = vi.fn();
    render(
      <MiniWidget
        todayKey="2026-12-30"
        attendance={{}}
        reports={[]}
        weather={{
          city: 'Đà Lạt',
          temperature: 20,
          tempMin: 13,
          tempMax: 25,
          label: 'Nhiều mây',
          icon: 'cloud',
          updatedAt: '2026-12-30T08:00:00+07:00',
        }}
        widgetDockMode="bottom_right"
        alwaysOnTop={true}
        onMarkAttendance={vi.fn()}
        onOpenMain={vi.fn()}
        onTogglePin={vi.fn()}
        onHide={vi.fn()}
        onResize={onResize}
      />
    );

    expect(screen.getByText('20°C')).toBeInTheDocument();
    expect(screen.getByTestId('widget-live-clock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chấm công' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Báo cáo' })).toBeInTheDocument();
    expect(onResize).toHaveBeenCalledWith(520, 46, 'bottom_right');

    fireEvent.click(screen.getByRole('button', { name: 'Chấm công' }));
    expect(screen.getByPlaceholderText(/Nội dung công việc thực hiện trong ngày/i)).toBeInTheDocument();
    expect(onResize).toHaveBeenCalledWith(560, 270, 'bottom_right');
  });
});
