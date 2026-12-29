import { useEffect, useState } from 'react';
import { CalendarDays, ClipboardCheck, FileText, Settings } from 'lucide-react';
import type { NavTab } from '../shared/types';
import { formatLocalDateKey, parseDateKey } from '../shared/lunar';
import { useAppData } from './hooks/useAppData';
import { CalendarView } from './components/CalendarView';
import { TodaySidebar } from './components/TodaySidebar';

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('calendar');
  const { data, loading, markAttendance, clearAttendance } = useAppData();

  const todayKey = formatLocalDateKey(new Date());
  const todaySolar = parseDateKey(todayKey);

  useEffect(() => {
    if (!window.electronAPI) return;
    return window.electronAPI.onNavigate((tab) => setActiveTab(tab));
  }, []);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-slate-500">
        Đang tải dữ liệu...
      </div>
    );
  }

  const navItems: Array<{ id: NavTab; label: string; icon: typeof CalendarDays }> = [
    { id: 'calendar', label: 'Lịch Âm – Dương', icon: CalendarDays },
    { id: 'attendance', label: 'Chấm công & Xuất tháng', icon: ClipboardCheck },
    { id: 'reports', label: 'Báo cáo & Nhắc việc', icon: FileText },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  return (
    <div className="min-h-full flex flex-col bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-700 text-white flex items-center justify-center font-bold text-sm">
            LC
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 leading-tight">
              Lịch Chấm Công & Báo Cáo
            </h1>
            <p className="text-[11px] text-slate-500">Cá nhân • Lịch Âm – Dương Việt Nam</p>
          </div>
        </div>

        <nav className="flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-5">
        {activeTab === 'calendar' && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
            <CalendarView
              initialYear={todaySolar.year}
              initialMonth={todaySolar.month}
              todayKey={todayKey}
              attendance={data.attendance}
              reports={data.reports}
              onMarkAttendance={markAttendance}
              onClearAttendance={clearAttendance}
              onQuickAddReport={() => setActiveTab('reports')}
            />
            <TodaySidebar
              todayKey={todayKey}
              attendance={data.attendance}
              reports={data.reports}
              onMarkAttendance={markAttendance}
              onOpenReports={() => setActiveTab('reports')}
            />
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
