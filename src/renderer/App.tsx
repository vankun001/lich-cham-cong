import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, ClipboardCheck, FileText, Settings, LayoutPanelTop } from 'lucide-react';
import type { ActionResult, NavTab, WeatherInfo } from '../shared/types';
import { formatLocalDateKey, parseDateKey } from '../shared/lunar';
import { fillWorkdaysAsUnit } from '../shared/attendance';
import { useAppData } from './hooks/useAppData';
import { CalendarView } from './components/CalendarView';
import { TodaySidebar } from './components/TodaySidebar';
import { AttendanceView } from './components/AttendanceView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { MiniWidget } from './components/MiniWidget';

function isWidgetHash(): boolean {
  return window.location.hash.startsWith('#/widget');
}

export function App() {
  const [widgetMode, setWidgetMode] = useState(isWidgetHash);
  const [activeTab, setActiveTab] = useState<NavTab>('calendar');
  const [quickAddDate, setQuickAddDate] = useState<string | null>(null);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);

  const {
    data,
    loading,
    markAttendance,
    clearAttendance,
    replaceAttendance,
    upsertReport,
    deleteReport,
    toggleReportComplete,
    updateSettings,
    replaceAllData,
  } = useAppData();

  const [todayKey, setTodayKey] = useState(() => formatLocalDateKey(new Date()));
  const todaySolar = parseDateKey(todayKey);

  useEffect(() => {
    const refreshToday = () => {
      const next = formatLocalDateKey(new Date());
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const timer = setInterval(refreshToday, 60 * 1000);
    window.addEventListener('focus', refreshToday);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refreshToday);
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => setWidgetMode(isWidgetHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!window.electronAPI) return;
    return window.electronAPI.onNavigate((tab) => setActiveTab(tab));
  }, []);

  const refreshWeather = useCallback(
    async (
      force = false,
      overrideCity?: string,
      overrideCustom?: typeof data.settings.weatherCustomLocation
    ) => {
      if (!window.electronAPI?.getWeather) return;
      const city = overrideCity ?? data.settings.weatherCity ?? 'ha_noi';
      const customLoc =
        overrideCustom !== undefined ? overrideCustom : data.settings.weatherCustomLocation;
      const info = await window.electronAPI.getWeather(city, customLoc, force);
      if (info) setWeather(info);
    },
    [data.settings.weatherCity, data.settings.weatherCustomLocation]
  );

  useEffect(() => {
    if (!widgetMode || loading) return;
    refreshWeather(false);
    const timer = setInterval(() => refreshWeather(false), 30 * 60 * 1000);
    return () => clearInterval(timer);
  }, [widgetMode, loading, refreshWeather]);

  const handleResizeWidget = useCallback(
    (width: number, height: number, dockMode?: typeof data.settings.widgetDockMode) => {
      window.electronAPI?.resizeWidget(width, height, dockMode);
    },
    []
  );

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-slate-500">
        Đang tải dữ liệu...
      </div>
    );
  }

  if (widgetMode) {
    return (
      <MiniWidget
        todayKey={todayKey}
        attendance={data.attendance}
        reports={data.reports}
        weather={weather}
        weatherCity={data.settings.weatherCity}
        weatherCustomLocation={data.settings.weatherCustomLocation}
        widgetOpacity={data.settings.widgetOpacity}
        widgetTheme={data.settings.widgetTheme}
        widgetDockMode={data.settings.widgetDockMode}
        alwaysOnTop={data.settings.widgetAlwaysOnTop}
        onMarkAttendance={(dateKey, status, note) => markAttendance(dateKey, status, note)}
        onOpenMain={(tab) => window.electronAPI?.openMainWindow(tab)}
        onTogglePin={() =>
          window.electronAPI?.setWidgetAlwaysOnTop(!data.settings.widgetAlwaysOnTop)
        }
        onHide={() => window.electronAPI?.toggleWidget(false)}
        onRefreshWeather={() => refreshWeather(true)}
        onChangeWeatherCity={(cityId) => {
          updateSettings({ weatherCity: cityId, weatherCustomLocation: null });
          refreshWeather(true, cityId, null);
        }}
        onSelectCustomLocation={(loc) => {
          updateSettings({ weatherCity: 'custom', weatherCustomLocation: loc });
          refreshWeather(true, 'custom', loc);
        }}
        onSearchLocations={async (q) => {
          if (!window.electronAPI?.searchLocations) return [];
          return window.electronAPI.searchLocations(q);
        }}
        onUpdateAppearance={(patch) => updateSettings(patch)}
        onResize={handleResizeWidget}
      />
    );
  }

  const handleBulkFillWorkdays = (year: number, month: number) => {
    const next = fillWorkdaysAsUnit(year, month, data.attendance, new Date().toISOString());
    replaceAttendance(next);
  };

  const handleExportExcel = async (year: number, month: number): Promise<ActionResult> => {
    if (!window.electronAPI) {
      return { ok: false, error: 'Chức năng xuất Excel cần chạy trên ứng dụng Desktop.' };
    }
    return window.electronAPI.exportExcel(year, month);
  };

  const handleExportPdf = async (year: number, month: number): Promise<ActionResult> => {
    if (!window.electronAPI) {
      return { ok: false, error: 'Chức năng xuất PDF cần chạy trên ứng dụng Desktop.' };
    }
    return window.electronAPI.exportPdf(year, month);
  };

  const navItems: Array<{ id: NavTab; label: string; icon: typeof CalendarDays }> = [
    { id: 'calendar', label: 'Lịch Âm – Dương', icon: CalendarDays },
    { id: 'attendance', label: 'Chấm công & Xuất tháng', icon: ClipboardCheck },
    { id: 'reports', label: 'Báo cáo & Nhắc việc', icon: FileText },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
  ];

  return (
    <div className="min-h-full flex flex-col bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10">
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

        <nav className="flex flex-wrap items-center gap-1">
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

          {window.electronAPI && (
            <button
              type="button"
              onClick={() => window.electronAPI?.toggleWidget()}
              title="Bật / Tắt Mini Widget trên màn hình"
              className="ml-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <LayoutPanelTop className="w-4 h-4 text-indigo-600" />
              Widget
            </button>
          )}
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
              onQuickAddReport={(dateKey) => {
                setQuickAddDate(dateKey);
                setActiveTab('reports');
              }}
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

        {activeTab === 'attendance' && (
          <AttendanceView
            initialYear={todaySolar.year}
            initialMonth={todaySolar.month}
            attendance={data.attendance}
            onMarkAttendance={markAttendance}
            onClearAttendance={clearAttendance}
            onBulkFillWorkdays={handleBulkFillWorkdays}
            onExportExcel={handleExportExcel}
            onExportPdf={handleExportPdf}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            todayKey={todayKey}
            reports={data.reports}
            initialAddDate={quickAddDate}
            onClearInitialAddDate={() => setQuickAddDate(null)}
            onUpsertReport={upsertReport}
            onDeleteReport={deleteReport}
            onToggleComplete={toggleReportComplete}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={data.settings}
            onUpdateSettings={updateSettings}
            onReplaceAllData={replaceAllData}
          />
        )}
      </main>
    </div>
  );
}

export default App;
