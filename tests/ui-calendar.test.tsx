import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CalendarView } from '../src/renderer/components/CalendarView';
import { TodaySidebar } from '../src/renderer/components/TodaySidebar';
import type { ReportItem } from '../src/shared/types';

const sampleReports: ReportItem[] = [
  {
    id: 'r-3d',
    title: 'Báo cáo tổng kết quý IV',
    description: 'Gửi phòng kế hoạch',
    calendarType: 'solar',
    dueDateSolar: '2026-12-31',
    dueDateLunar: null,
    recurrence: 'quarterly',
    remindDays: [5, 3, 0],
    status: 'in_progress',
    completedAt: null,
    createdAt: '2026-12-01',
    updatedAt: '2026-12-01',
  },
  {
    id: 'r-5d',
    title: 'Kế hoạch công tác tháng 1',
    description: '',
    calendarType: 'solar',
    dueDateSolar: '2027-01-02',
    dueDateLunar: null,
    recurrence: 'monthly',
    remindDays: [5, 3, 0],
    status: 'todo',
    completedAt: null,
    createdAt: '2026-12-01',
    updatedAt: '2026-12-01',
  },
];

describe('CalendarView & TodaySidebar UI', () => {
  it('renders solar and lunar dates and lets user mark 1 of the 5 attendance statuses on a selected day', () => {
    const onMarkAttendance = vi.fn();
    const onClearAttendance = vi.fn();
    const onQuickAddReport = vi.fn();

    render(
      <CalendarView
        initialYear={2026}
        initialMonth={12}
        todayKey="2026-12-28"
        attendance={{
          '2026-12-28': { status: 'unit', note: 'Trực ban', updatedAt: '' },
        }}
        reports={sampleReports}
        onMarkAttendance={onMarkAttendance}
        onClearAttendance={onClearAttendance}
        onQuickAddReport={onQuickAddReport}
      />
    );

    expect(screen.getByText('Tháng 12 / 2026')).toBeInTheDocument();
    expect(screen.getByText('T2')).toBeInTheDocument();
    expect(screen.getByText('CN')).toBeInTheDocument();

    // Click day 29
    const day29Btn = screen.getByTestId('calendar-day-2026-12-29');
    fireEvent.click(day29Btn);

    // Click "Công tác" status button in the day detail panel
    const tripBtn = screen.getByRole('button', { name: 'Công tác' });
    fireEvent.click(tripBtn);

    expect(onMarkAttendance).toHaveBeenCalledWith('2026-12-29', 'business_trip', '');
  });

  it('shows today lunar date, 1-click attendance, and 3-day / 5-day reminder urgency groups', () => {
    const onMarkAttendance = vi.fn();
    const onOpenReports = vi.fn();

    render(
      <TodaySidebar
        todayKey="2026-12-28"
        attendance={{}}
        reports={sampleReports}
        onMarkAttendance={onMarkAttendance}
        onOpenReports={onOpenReports}
      />
    );

    // Quick check-in button marks "unit" (Làm việc tại đơn vị)
    const quickBtn = screen.getByRole('button', { name: /Chấm công: Làm việc tại đơn vị/i });
    fireEvent.click(quickBtn);
    expect(onMarkAttendance).toHaveBeenCalledWith('2026-12-28', 'unit', '');

    // Both 3-day and 5-day reports appear, and Can Chi month is displayed
    expect(screen.getByText('Báo cáo tổng kết quý IV')).toBeInTheDocument();
    expect(screen.getByText('Kế hoạch công tác tháng 1')).toBeInTheDocument();
    expect(screen.getByText(/Còn 3 ngày/i)).toBeInTheDocument();
    expect(screen.getByText(/Còn 5 ngày/i)).toBeInTheDocument();
    expect(screen.getByText(/• Tháng /i)).toBeInTheDocument();

    // Switch quick check-in target to Hôm qua (2026-12-27) and mark Công tác
    fireEvent.click(screen.getByRole('button', { name: 'Hôm qua' }));
    fireEvent.click(screen.getByRole('button', { name: 'Công tác' }));
    expect(onMarkAttendance).toHaveBeenCalledWith('2026-12-27', 'business_trip', '');

    // Switch quick check-in target to Ngày mai (2026-12-29) and mark Tập huấn
    fireEvent.click(screen.getByRole('button', { name: 'Ngày mai' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tập huấn' }));
    expect(onMarkAttendance).toHaveBeenCalledWith('2026-12-29', 'training', '');
  });
});
