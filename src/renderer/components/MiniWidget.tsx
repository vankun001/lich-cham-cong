import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  ExternalLink,
  LocateFixed,
  MapPin,
  Moon,
  Pin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  NavTab,
  ReportItem,
  WeatherCustomLocation,
  WeatherIconKind,
  WeatherInfo,
  WeatherLocationCandidate,
  WidgetDockMode,
  WidgetTheme,
} from '../../shared/types';
import {
  formatLunarFull,
  formatLunarShort,
  formatSolarDateKey,
  getCanChiDay,
  getCanChiMonth,
  getVietnameseHoliday,
  parseDateKey,
  shiftDateKey,
  solarToLunar,
} from '../../shared/lunar';
import {
  ATTENDANCE_STATUS_LIST,
  getAttendanceStatusMeta,
  getDaysInSolarMonth,
} from '../../shared/attendance';
import { formatCountdownLabel, getDaysRemaining } from '../../shared/reports';
import { VIETNAM_WEATHER_CITIES } from '../../shared/weatherCities';

interface MiniWidgetProps {
  todayKey: string;
  attendance: Record<string, AttendanceRecord>;
  reports: ReportItem[];
  weather?: WeatherInfo | null;
  weatherCity?: string;
  weatherCustomLocation?: WeatherCustomLocation | null;
  widgetOpacity?: number;
  widgetTheme?: WidgetTheme;
  widgetDockMode?: WidgetDockMode;
  alwaysOnTop: boolean;
  onMarkAttendance: (dateKey: string, status: AttendanceStatus, note?: string) => void;
  onOpenMain: (tab?: NavTab) => void;
  onTogglePin: () => void;
  onHide: () => void;
  onRefreshWeather?: () => void;
  onChangeWeatherCity?: (cityId: string) => void;
  onSelectCustomLocation?: (loc: WeatherCustomLocation) => void;
  onSearchLocations?: (query: string) => Promise<WeatherLocationCandidate[]>;
  onUpdateAppearance?: (patch: {
    widgetOpacity?: number;
    widgetTheme?: WidgetTheme;
    widgetDockMode?: WidgetDockMode;
  }) => void;
  onResize?: (width: number, height: number, dockMode?: WidgetDockMode) => void;
}

type ExpandedPanel = null | 'month' | 'attendance' | 'reports' | 'appearance' | 'location';

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function WeatherGlyph({ icon, isDark }: { icon: WeatherIconKind; isDark: boolean }) {
  switch (icon) {
    case 'sun':
      return <Sun className="w-5 h-5 text-amber-400" />;
    case 'cloud-sun':
      return <CloudSun className="w-5 h-5 text-amber-400" />;
    case 'fog':
      return <CloudFog className={`w-5 h-5 ${isDark ? 'text-slate-300' : 'text-slate-500'}`} />;
    case 'rain':
      return <CloudRain className="w-5 h-5 text-sky-400" />;
    case 'storm':
      return <CloudLightning className="w-5 h-5 text-violet-400" />;
    default:
      return <Cloud className={`w-5 h-5 ${isDark ? 'text-slate-300' : 'text-slate-500'}`} />;
  }
}

interface WidgetCell {
  dateKey: string;
  year: number;
  month: number;
  day: number;
  inCurrentMonth: boolean;
}

function buildWeekCells(anchorKey: string): WidgetCell[] {
  const s = parseDateKey(anchorKey);
  const d = new Date(s.year, s.month - 1, s.day);
  const mondayOffset = (d.getDay() + 6) % 7;
  const mondayKey = shiftDateKey(anchorKey, -mondayOffset);

  const cells: WidgetCell[] = [];
  for (let i = 0; i < 7; i++) {
    const key = shiftDateKey(mondayKey, i);
    const parsed = parseDateKey(key);
    cells.push({
      dateKey: key,
      year: parsed.year,
      month: parsed.month,
      day: parsed.day,
      inCurrentMonth: parsed.month === s.month,
    });
  }
  return cells;
}

function buildMonthCells(year: number, month: number): WidgetCell[] {
  const firstDay = new Date(year, month - 1, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = getDaysInSolarMonth(year, month);

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const daysInPrev = getDaysInSolarMonth(prevYear, prevMonth);

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;

  const cells: WidgetCell[] = [];
  for (let i = startOffset - 1; i >= 0; i--) {
    const day = daysInPrev - i;
    cells.push({
      dateKey: formatSolarDateKey({ year: prevYear, month: prevMonth, day }),
      year: prevYear,
      month: prevMonth,
      day,
      inCurrentMonth: false,
    });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({
      dateKey: formatSolarDateKey({ year, month, day }),
      year,
      month,
      day,
      inCurrentMonth: true,
    });
  }
  const remaining = cells.length % 7 === 0 ? 0 : 7 - (cells.length % 7);
  for (let day = 1; day <= remaining; day++) {
    cells.push({
      dateKey: formatSolarDateKey({ year: nextYear, month: nextMonth, day }),
      year: nextYear,
      month: nextMonth,
      day,
      inCurrentMonth: false,
    });
  }
  return cells;
}

export function MiniWidget({
  todayKey,
  attendance,
  reports,
  weather = null,
  weatherCity = 'ha_noi',
  weatherCustomLocation = null,
  widgetOpacity = 0.78,
  widgetTheme = 'dark',
  widgetDockMode = 'top_bar',
  alwaysOnTop,
  onMarkAttendance,
  onOpenMain,
  onTogglePin,
  onHide,
  onRefreshWeather,
  onChangeWeatherCity,
  onSelectCustomLocation,
  onSearchLocations,
  onUpdateAppearance,
  onResize,
}: MiniWidgetProps) {
  const [selectedKey, setSelectedKey] = useState(todayKey);
  const [panel, setPanel] = useState<ExpandedPanel>(null);
  const [workNoteDraft, setWorkNoteDraft] = useState(attendance[todayKey]?.note ?? '');
  const [clockText, setClockText] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setClockText(
        `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      );
    };
    const timer = setInterval(tick, 10000);
    return () => clearInterval(timer);
  }, []);

  // Location search state (xã, phường, huyện, tỉnh)
  const [locQuery, setLocQuery] = useState('');
  const [locResults, setLocResults] = useState<WeatherLocationCandidate[]>([]);
  const [locSearching, setLocSearching] = useState(false);
  const [locSearchedOnce, setLocSearchedOnce] = useState(false);

  const todaySolar = parseDateKey(todayKey);
  const [viewYear, setViewYear] = useState(todaySolar.year);
  const [viewMonth, setViewMonth] = useState(todaySolar.month);

  const yesterdayKey = shiftDateKey(todayKey, -1);
  const tomorrowKey = shiftDateKey(todayKey, 1);

  const targetSolar = parseDateKey(selectedKey);
  const targetLunar = solarToLunar(targetSolar.year, targetSolar.month, targetSolar.day);
  const holiday = getVietnameseHoliday(targetSolar, targetLunar);
  const targetRecord = attendance[selectedKey] ?? null;
  const targetMeta = targetRecord ? getAttendanceStatusMeta(targetRecord.status) : null;

  useEffect(() => {
    setWorkNoteDraft(attendance[selectedKey]?.note ?? '');
  }, [selectedKey, attendance]);

  const upcomingWithin7Days = useMemo(() => {
    return reports
      .filter((r) => r.status !== 'completed')
      .map((r) => ({ report: r, diff: getDaysRemaining(r.dueDateSolar, todayKey) }))
      .filter((i) => i.diff <= 7)
      .sort((a, b) => a.diff - b.diff)
      .slice(0, 6);
  }, [reports, todayKey]);

  const hasUrgentReports = upcomingWithin7Days.length > 0;

  const isPillDock = widgetDockMode === 'bottom_right' || widgetDockMode === 'bottom_left';

  useEffect(() => {
    if (!onResize) return;
    if (isPillDock) {
      if (panel === null) {
        onResize(520, 46, widgetDockMode);
      } else if (panel === 'month') {
        onResize(560, 420, widgetDockMode);
      } else if (panel === 'location') {
        onResize(560, 310, widgetDockMode);
      } else if (panel === 'reports') {
        onResize(560, 300, widgetDockMode);
      } else if (panel === 'attendance') {
        onResize(560, 270, widgetDockMode);
      } else if (panel === 'appearance') {
        onResize(560, 200, widgetDockMode);
      }
      return;
    }

    if (panel === 'month') {
      onResize(0, 410, 'top_bar');
    } else if (panel === 'location') {
      onResize(0, 310, 'top_bar');
    } else if (panel === 'reports') {
      onResize(0, 290, 'top_bar');
    } else if (panel === 'attendance') {
      onResize(0, 295, 'top_bar');
    } else if (panel === 'appearance') {
      onResize(0, 220, 'top_bar');
    } else {
      onResize(0, 112, 'top_bar');
    }
  }, [isPillDock, widgetDockMode, panel, onResize]);

  const handleSearchLocation = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = locQuery.trim();
    if (q.length < 2 || !onSearchLocations) return;
    setLocSearching(true);
    setLocSearchedOnce(true);
    try {
      const results = await onSearchLocations(q);
      setLocResults(results);
    } finally {
      setLocSearching(false);
    }
  };

  const currentLocationLabel =
    weather?.city ||
    (weatherCity === 'custom' && weatherCustomLocation?.name) ||
    (weatherCity === 'auto'
      ? 'Định vị tự động'
      : VIETNAM_WEATHER_CITIES.find((c) => c.id === weatherCity)?.city ?? 'Hà Nội');

  const weekCells = useMemo(() => buildWeekCells(selectedKey), [selectedKey]);
  const monthCells = useMemo(() => buildMonthCells(viewYear, viewMonth), [viewYear, viewMonth]);

  const activeReportDates = useMemo(() => {
    const set = new Set<string>();
    for (const r of reports) {
      if (r.status !== 'completed') set.add(r.dueDateSolar);
    }
    return set;
  }, [reports]);

  const selectDate = (key: string) => {
    setSelectedKey(key);
    const parsed = parseDateKey(key);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
  };

  const togglePanel = (target: ExpandedPanel) => {
    setPanel((prev) => (prev === target ? null : target));
  };

  const goPrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isDark = widgetTheme === 'dark';
  const clampedOpacity = Math.min(0.98, Math.max(0.35, widgetOpacity));
  const glassBg = isDark
    ? `rgba(15, 23, 42, ${clampedOpacity})`
    : `rgba(255, 255, 255, ${clampedOpacity})`;
  const subGlassBg = isDark ? 'rgba(30, 41, 59, 0.55)' : 'rgba(241, 245, 249, 0.72)';

  const textPrimary = isDark ? 'text-white' : 'text-slate-900';
  const textSecondary = isDark ? 'text-slate-300' : 'text-slate-600';
  const textMuted = isDark ? 'text-slate-400' : 'text-slate-500';
  const borderGlass = isDark ? 'border-white/20' : 'border-slate-300/80';
  const dividerGlass = isDark ? 'border-white/15' : 'border-slate-200/90';

  const dayTabs = [
    { key: yesterdayKey, label: 'Hôm qua' },
    { key: todayKey, label: 'Hôm nay' },
    { key: tomorrowKey, label: 'Ngày mai' },
  ];

  const todayRecord = attendance[todayKey] ?? null;
  const todayLunar = solarToLunar(todaySolar.year, todaySolar.month, todaySolar.day);

  // Smooth 0.7.1 style: Compact glass island pill docked on Taskbar (bottom-right or bottom-left)
  // Popover rises UPWARD above the pill when clicking Weather, Calendar, Attendance, Reports, or Settings
  if (isPillDock) {
    return (
      <div className="h-full w-full p-0.5 select-none bg-transparent flex flex-col justify-end gap-1.5">
        {/* UPWARD POPOVER CARD */}
        {panel !== null && (
          <div
            style={{ backgroundColor: glassBg }}
            className={`flex-1 min-h-0 w-full rounded-2xl border ${borderGlass} backdrop-blur-md shadow-2xl flex flex-col overflow-hidden ${textPrimary}`}
          >
            <div className={`px-3.5 py-2 border-b ${dividerGlass} flex items-center justify-between shrink-0`}>
              <span className="text-xs font-bold">
                {panel === 'location' && `Thời tiết • ${currentLocationLabel}`}
                {panel === 'month' && `Lịch Âm – Dương • Tháng ${viewMonth}/${viewYear}`}
                {panel === 'attendance' &&
                  `Chấm công ngày ${String(targetSolar.day).padStart(2, '0')}/${String(targetSolar.month).padStart(2, '0')}/${targetSolar.year}`}
                {panel === 'reports' && 'Báo cáo & Nhắc việc (≤ 7 ngày)'}
                {panel === 'appearance' && 'Tùy chỉnh giao diện kính mờ'}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Mở ứng dụng đầy đủ"
                  onClick={() => onOpenMain('calendar')}
                  className={`p-1 rounded-md hover:bg-white/15 ${textSecondary}`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Đóng bảng"
                  onClick={() => setPanel(null)}
                  className={`p-1 rounded-md hover:bg-white/15 ${textSecondary}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {panel === 'attendance' && (
              <div className="flex-1 p-3.5 flex flex-col justify-between gap-2.5 overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {dayTabs.map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => selectDate(tab.key)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                          selectedKey === tab.key
                            ? 'bg-indigo-500 text-white'
                            : isDark
                            ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                            : 'bg-slate-200/80 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenMain('attendance')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-[11px] font-bold"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    Chấm cả tháng
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {ATTENDANCE_STATUS_LIST.map((st) => {
                    const active = targetRecord?.status === st.value;
                    return (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => onMarkAttendance(selectedKey, st.value, workNoteDraft)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                          active
                            ? `${st.badgeClass} ring-2 ring-indigo-400`
                            : isDark
                            ? 'bg-slate-800/80 border-white/15 text-slate-100 hover:bg-slate-700'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {active && <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />}
                        {st.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={workNoteDraft}
                    onChange={(e) => setWorkNoteDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        onMarkAttendance(selectedKey, targetRecord?.status ?? 'unit', workNoteDraft);
                      }
                    }}
                    placeholder="Nội dung công việc thực hiện trong ngày..."
                    className={`flex-1 text-xs px-2.5 py-1.5 rounded-lg border outline-none ${
                      isDark
                        ? 'bg-slate-900/75 border-white/20 text-white placeholder:text-slate-400'
                        : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onMarkAttendance(selectedKey, targetRecord?.status ?? 'unit', workNoteDraft)
                    }
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shrink-0"
                  >
                    Lưu
                  </button>
                </div>
              </div>
            )}

            {panel === 'month' && (
              <div className="flex-1 p-3 overflow-y-auto">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Tháng trước"
                      onClick={goPrevMonth}
                      className="p-1 rounded hover:bg-white/15"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-bold">
                      Tháng {viewMonth} / {viewYear}
                    </span>
                    <button
                      type="button"
                      aria-label="Tháng sau"
                      onClick={goNextMonth}
                      className="p-1 rounded hover:bg-white/15"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className={`text-[10px] ${textSecondary}`}>
                    {formatLunarFull(targetLunar)} ({getCanChiDay(targetSolar.year, targetSolar.month, targetSolar.day)})
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center mb-1">
                  {WEEKDAY_HEADERS.map((wd, idx) => (
                    <div key={wd} className={`text-[10px] font-bold ${idx >= 5 ? 'text-rose-400' : textMuted}`}>
                      {wd}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {monthCells.map((cell) => {
                    const lunar = solarToLunar(cell.year, cell.month, cell.day);
                    const rec = attendance[cell.dateKey];
                    const meta = rec ? getAttendanceStatusMeta(rec.status) : null;
                    const hasRep = activeReportDates.has(cell.dateKey);
                    const isToday = cell.dateKey === todayKey;
                    const isSelected = cell.dateKey === selectedKey;
                    const isLunarSpecial = lunar.day === 1 || lunar.day === 15;
                    return (
                      <button
                        key={cell.dateKey}
                        type="button"
                        data-testid={`widget-day-${cell.dateKey}`}
                        onClick={() => selectDate(cell.dateKey)}
                        className={`py-1 rounded-lg flex flex-col items-center justify-center transition-colors ${
                          isSelected
                            ? 'bg-indigo-500 text-white'
                            : isToday
                            ? isDark
                              ? 'bg-indigo-500/30 text-white ring-1 ring-indigo-400'
                              : 'bg-indigo-100 text-indigo-900'
                            : cell.inCurrentMonth
                            ? isDark
                              ? 'hover:bg-white/10 text-slate-100'
                              : 'hover:bg-slate-100 text-slate-800'
                            : isDark
                            ? 'text-slate-600'
                            : 'text-slate-400'
                        }`}
                      >
                        <span className="text-[11px] font-bold leading-tight">{cell.day}</span>
                        <span
                          className={`text-[8px] leading-tight ${
                            isSelected ? 'text-indigo-100' : isLunarSpecial ? 'text-rose-400 font-bold' : textMuted
                          }`}
                        >
                          {formatLunarShort(lunar)}
                        </span>
                        <div className="flex items-center gap-0.5 h-1.5 mt-0.5">
                          {meta && <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />}
                          {hasRep && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {panel === 'location' && (
              <div className="flex-1 p-3.5 flex flex-col gap-2.5 overflow-y-auto">
                <div className="flex items-center gap-1.5">
                  <form onSubmit={handleSearchLocation} className="flex-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={locQuery}
                      onChange={(e) => setLocQuery(e.target.value)}
                      placeholder="Nhập tên xã, phường, huyện, tỉnh..."
                      className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs border outline-none ${
                        isDark
                          ? 'bg-slate-900/80 border-white/20 text-white placeholder:text-slate-400'
                          : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={locSearching}
                      className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold"
                    >
                      {locSearching ? '...' : 'Tìm'}
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => {
                      onChangeWeatherCity?.('auto');
                      setPanel(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    Định vị
                  </button>
                </div>

                {locResults.length > 0 && (
                  <div className="grid grid-cols-1 gap-1">
                    {locResults.map((cand) => (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => {
                          onSelectCustomLocation?.({
                            name: cand.displayName,
                            latitude: cand.latitude,
                            longitude: cand.longitude,
                          });
                          setPanel(null);
                        }}
                        className={`text-left px-2.5 py-1.5 rounded-lg border text-xs ${
                          isDark
                            ? 'bg-slate-800/80 border-white/15 hover:bg-indigo-500/30'
                            : 'bg-white border-slate-200 hover:bg-indigo-50'
                        }`}
                      >
                        <div className="font-bold truncate">{cand.name}</div>
                        <div className={`text-[10px] truncate ${textMuted}`}>{cand.displayName}</div>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-1">
                  {VIETNAM_WEATHER_CITIES.slice(0, 10).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onChangeWeatherCity?.(c.id);
                        setPanel(null);
                      }}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                        weatherCity === c.id
                          ? 'bg-indigo-500 border-indigo-400 text-white'
                          : isDark
                          ? 'bg-white/10 border-white/10 text-slate-200 hover:bg-white/20'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {c.city}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {panel === 'reports' && (
              <div className="flex-1 p-3.5 flex flex-col gap-2 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-semibold ${textSecondary}`}>
                    {hasUrgentReports
                      ? `Có ${upcomingWithin7Days.length} báo cáo cần nộp trong 7 ngày tới`
                      : 'Không có báo cáo gấp trong 7 ngày tới.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenMain('reports')}
                    className="px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-[11px] font-bold"
                  >
                    Quản lý báo cáo
                  </button>
                </div>

                {hasUrgentReports && (
                  <div className="space-y-1.5">
                    {upcomingWithin7Days.map(({ report, diff }) => (
                      <button
                        key={report.id}
                        type="button"
                        onClick={() => onOpenMain('reports')}
                        className={`w-full text-left p-2 rounded-lg border text-xs ${
                          diff <= 3
                            ? 'bg-rose-500/20 border-rose-400/50'
                            : diff <= 5
                            ? 'bg-amber-500/20 border-amber-400/50'
                            : isDark
                            ? 'bg-white/5 border-white/15'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="font-bold truncate">{report.title}</div>
                        <div className={`text-[10px] mt-0.5 ${textSecondary}`}>
                          {formatCountdownLabel(report, todayKey)} • {report.dueDateSolar}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {panel === 'appearance' && (
              <div className="flex-1 p-3.5 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold whitespace-nowrap">
                    Độ trong suốt ({Math.round(clampedOpacity * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={35}
                    max={98}
                    value={Math.round(clampedOpacity * 100)}
                    onChange={(e) =>
                      onUpdateAppearance?.({ widgetOpacity: Number(e.target.value) / 100 })
                    }
                    className="flex-1 accent-indigo-500"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateAppearance?.({ widgetTheme: 'dark' })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      isDark ? 'bg-indigo-500 border-indigo-400 text-white' : 'bg-white border-slate-300 text-slate-700'
                    }`}
                  >
                    Kính tối
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateAppearance?.({ widgetTheme: 'light' })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      !isDark ? 'bg-indigo-500 border-indigo-400 text-white' : 'bg-white/10 border-white/15 text-slate-200'
                    }`}
                  >
                    Kính sáng
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateAppearance?.({ widgetDockMode: 'bottom_right' })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      widgetDockMode === 'bottom_right'
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'bg-white/10 border-white/15'
                    }`}
                  >
                    Phải Taskbar
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateAppearance?.({ widgetDockMode: 'bottom_left' })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                      widgetDockMode === 'bottom_left'
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'bg-white/10 border-white/15'
                    }`}
                  >
                    Trái Taskbar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateAppearance?.({ widgetDockMode: 'top_bar' });
                      setPanel(null);
                    }}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold border bg-white/10 border-white/15"
                  >
                    Thanh trên cùng
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* COMPACT SMOOTH GLASS PILL BAR (always anchored at bottom) */}
        <div
          style={{ backgroundColor: glassBg }}
          className={`h-[42px] shrink-0 w-full px-2.5 rounded-xl border ${borderGlass} backdrop-blur-md shadow-xl flex items-center justify-between gap-1.5 ${textPrimary}`}
        >
          {/* 1. Weather + Temp */}
          <button
            type="button"
            aria-label="Thời tiết & chọn vùng"
            onClick={() => togglePanel('location')}
            className={`px-2 py-1 rounded-lg flex items-center gap-1.5 transition-colors ${
              panel === 'location' ? 'bg-indigo-500 text-white' : 'hover:bg-white/15'
            }`}
          >
            <WeatherGlyph icon={weather?.icon ?? 'cloud'} isDark={isDark} />
            <span className="text-xs font-extrabold leading-none">
              {weather ? `${weather.temperature}°C` : '--°'}
            </span>
          </button>

          <div className={`h-4 w-px ${isDark ? 'bg-white/15' : 'bg-slate-300'}`} />

          {/* 2. Live Time */}
          <span
            data-testid="widget-live-clock"
            className="text-xs font-extrabold tracking-tight px-1 shrink-0"
          >
            {clockText}
          </span>

          <div className={`h-4 w-px ${isDark ? 'bg-white/15' : 'bg-slate-300'}`} />

          {/* 3. Solar + Lunar Date */}
          <button
            type="button"
            aria-label="Lịch Âm – Dương"
            onClick={() => togglePanel('month')}
            className={`px-2 py-1 rounded-lg flex items-center gap-1.5 transition-colors ${
              panel === 'month' ? 'bg-indigo-500 text-white' : 'hover:bg-white/15'
            }`}
          >
            <span className="text-xs font-bold">
              {String(todaySolar.day).padStart(2, '0')}/{String(todaySolar.month).padStart(2, '0')}
            </span>
            <span className={`text-[10px] font-semibold ${panel === 'month' ? 'text-indigo-100' : isDark ? 'text-amber-300' : 'text-rose-600'}`}>
              {formatLunarShort(todayLunar)} ÂL
            </span>
          </button>

          <div className={`h-4 w-px ${isDark ? 'bg-white/15' : 'bg-slate-300'}`} />

          {/* 4. Chấm công */}
          <button
            type="button"
            onClick={() => togglePanel('attendance')}
            className={`px-2 py-1 rounded-lg inline-flex items-center gap-1 text-[11px] font-bold transition-colors ${
              panel === 'attendance'
                ? 'bg-emerald-500 text-slate-950'
                : 'hover:bg-white/15'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                todayRecord ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            Chấm công
          </button>

          {/* 5. Báo cáo */}
          <button
            type="button"
            onClick={() => togglePanel('reports')}
            className={`px-2 py-1 rounded-lg inline-flex items-center gap-1 text-[11px] font-bold transition-colors ${
              panel === 'reports'
                ? 'bg-rose-500 text-white'
                : hasUrgentReports
                ? 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/35'
                : 'hover:bg-white/15'
            }`}
          >
            <span>Báo cáo</span>
            {hasUrgentReports && (
              <span className="px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold leading-tight">
                {upcomingWithin7Days.length}
              </span>
            )}
          </button>

          {/* 6. Appearance / Dock switch */}
          <button
            type="button"
            title="Tùy chỉnh trong suốt & vị trí"
            onClick={() => togglePanel('appearance')}
            className={`p-1 rounded-lg hover:bg-white/15 ${
              panel === 'appearance' ? 'text-indigo-400 bg-white/10' : textSecondary
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full p-1.5 select-none bg-transparent flex flex-col justify-end">
      <div
        style={{ backgroundColor: glassBg }}
        className={`h-full w-full rounded-2xl border ${borderGlass} backdrop-blur-md shadow-xl flex flex-col overflow-hidden ${textPrimary}`}
      >
        {/* TOP HORIZONTAL BAR (draggable in both Electron & Tauri) */}
        <div
          data-tauri-drag-region
          className="drag-region px-3.5 py-2 flex items-center gap-3 shrink-0 min-h-[92px]"
        >
          {/* 1. Weather + Region Selector */}
          <div className={`no-drag shrink-0 pr-3 border-r ${dividerGlass} min-w-[164px]`}>
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                <WeatherGlyph icon={weather?.icon ?? 'cloud'} isDark={isDark} />
                <span className="text-xl font-extrabold leading-none">
                  {weather ? `${weather.temperature}°C` : '--°C'}
                </span>
              </div>
              {onRefreshWeather && (
                <button
                  type="button"
                  title="Cập nhật thời tiết"
                  onClick={onRefreshWeather}
                  className={`p-1 rounded-md hover:bg-white/15 ${textMuted}`}
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className={`text-[10px] mt-0.5 truncate ${textSecondary}`}>
              {weather
                ? `${weather.label} • ${weather.tempMin}°–${weather.tempMax}°`
                : 'Đang tải thời tiết...'}
            </div>

            <button
              type="button"
              aria-label="Chọn xã, phường hoặc định vị"
              onClick={() => togglePanel('location')}
              className={`mt-1 w-full flex items-center justify-between gap-1 text-[10px] font-semibold rounded-md px-2 py-0.5 border transition-colors ${
                panel === 'location'
                  ? 'bg-indigo-500 border-indigo-400 text-white'
                  : isDark
                  ? 'bg-slate-800/80 border-white/15 text-slate-100 hover:bg-slate-700/80'
                  : 'bg-white/90 border-slate-300 text-slate-800 hover:bg-white'
              }`}
            >
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-2.5 h-2.5 shrink-0 text-rose-400" />
                <span className="truncate">{currentLocationLabel}</span>
              </span>
              <ChevronDown className="w-3 h-3 shrink-0 opacity-75" />
            </button>
          </div>

          {/* 2. 1-Week Lunar-Solar Calendar Strip */}
          <div className="no-drag flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold truncate">
                  {String(targetSolar.day).padStart(2, '0')}/
                  {String(targetSolar.month).padStart(2, '0')}/{targetSolar.year}
                </span>
                <span className={`text-[10px] truncate ${textSecondary}`}>
                  • {formatLunarFull(targetLunar)} ({getCanChiDay(targetSolar.year, targetSolar.month, targetSolar.day)} / {getCanChiMonth(targetLunar.year, targetLunar.month)})
                </span>
                {holiday && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 shrink-0">
                    {holiday}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => togglePanel('month')}
                className={`shrink-0 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                  panel === 'month'
                    ? 'bg-indigo-500 text-white'
                    : isDark
                    ? 'bg-white/10 text-indigo-200 hover:bg-white/20'
                    : 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200'
                }`}
              >
                <Calendar className="w-3 h-3" />
                {panel === 'month' ? 'Thu gọn' : 'Lịch tháng'}
                {panel === 'month' ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1">
              {weekCells.map((cell, idx) => {
                const lunar = solarToLunar(cell.year, cell.month, cell.day);
                const rec = attendance[cell.dateKey];
                const meta = rec ? getAttendanceStatusMeta(rec.status) : null;
                const hasRep = activeReportDates.has(cell.dateKey);
                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedKey;
                const isLunarSpecial = lunar.day === 1 || lunar.day === 15;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    data-testid={`widget-week-${cell.dateKey}`}
                    onClick={() => selectDate(cell.dateKey)}
                    className={`py-1 px-1 rounded-lg flex flex-col items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-indigo-500 text-white shadow-sm'
                        : isToday
                        ? isDark
                          ? 'bg-indigo-500/30 text-white ring-1 ring-indigo-400/60'
                          : 'bg-indigo-100 text-indigo-900 ring-1 ring-indigo-300'
                        : isDark
                        ? 'hover:bg-white/10 text-slate-100'
                        : 'hover:bg-slate-200/70 text-slate-800'
                    }`}
                  >
                    <span
                      className={`text-[9px] font-bold leading-none ${
                        isSelected
                          ? 'text-indigo-100'
                          : idx >= 5
                          ? 'text-rose-400'
                          : textMuted
                      }`}
                    >
                      {WEEKDAY_HEADERS[idx]}
                    </span>
                    <span className="text-xs font-extrabold leading-tight mt-0.5">{cell.day}</span>
                    <span
                      className={`text-[8px] leading-none ${
                        isSelected
                          ? 'text-indigo-100'
                          : isLunarSpecial
                          ? 'text-rose-400 font-bold'
                          : textMuted
                      }`}
                    >
                      {formatLunarShort(lunar)}
                    </span>
                    <div className="flex items-center gap-0.5 h-1.5 mt-0.5">
                      {meta && <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />}
                      {hasRep && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Attendance Button + Conditional 7-Day Reports + Controls */}
          <div className={`no-drag shrink-0 pl-3 border-l ${dividerGlass} flex flex-col gap-1.5 min-w-[168px]`}>
            <div className="flex items-center justify-between gap-1">
              <button
                type="button"
                onClick={() => togglePanel('attendance')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm ${
                  panel === 'attendance'
                    ? 'bg-emerald-500 text-slate-950'
                    : targetMeta
                    ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/35'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                }`}
              >
                {targetMeta ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">Chấm công</span>
              </button>
            </div>

            <div className="flex items-center justify-between gap-1">
              {hasUrgentReports ? (
                <button
                  type="button"
                  onClick={() => togglePanel('reports')}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md bg-rose-500/90 hover:bg-rose-500 text-white text-[10px] font-bold"
                >
                  <BellRing className="w-3 h-3 shrink-0" />
                  <span>{upcomingWithin7Days.length} báo cáo</span>
                </button>
              ) : (
                <span className={`text-[10px] ${textMuted}`}>Kéo viền đổi cỡ</span>
              )}

              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  title="Tùy chỉnh trong suốt & giao diện"
                  onClick={() => togglePanel('appearance')}
                  className={`p-1 rounded-md hover:bg-white/15 ${
                    panel === 'appearance' ? 'text-indigo-400 bg-white/10' : textSecondary
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title={alwaysOnTop ? 'Bỏ ghim trên cùng' : 'Ghim luôn trên cùng'}
                  onClick={onTogglePin}
                  className={`p-1 rounded-md hover:bg-white/15 ${
                    alwaysOnTop ? 'text-amber-400' : textSecondary
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Mở ứng dụng đầy đủ"
                  onClick={() => onOpenMain('calendar')}
                  className={`p-1 rounded-md hover:bg-white/15 ${textSecondary}`}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Thu nhỏ xuống khay hệ thống"
                  onClick={onHide}
                  className={`p-1 rounded-md hover:bg-white/15 ${textSecondary}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* EXPANDABLE DRAWERS BELOW THE HORIZONTAL BAR */}
        {panel === 'attendance' && (
          <div
            style={{ backgroundColor: subGlassBg }}
            className={`no-drag flex-1 px-4 py-3 border-t ${dividerGlass} flex flex-col justify-between gap-2.5 overflow-y-auto`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <span className={`text-[11px] font-bold mr-1 ${textSecondary}`}>Chấm trong ngày:</span>
                {dayTabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => selectDate(tab.key)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                      selectedKey === tab.key
                        ? 'bg-indigo-500 text-white'
                        : isDark
                        ? 'bg-white/10 text-slate-200 hover:bg-white/20'
                        : 'bg-white/80 text-slate-700 hover:bg-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onOpenMain('attendance')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold shadow-sm"
              >
                <Calendar className="w-3.5 h-3.5" />
                Chấm cả tháng (Bảng tháng)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {ATTENDANCE_STATUS_LIST.map((st) => {
                const active = targetRecord?.status === st.value;
                return (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => onMarkAttendance(selectedKey, st.value, workNoteDraft)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                      active
                        ? `${st.badgeClass} ring-2 ring-indigo-400`
                        : isDark
                        ? 'bg-slate-800/80 border-white/15 text-slate-100 hover:bg-slate-700'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {active && <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />}
                    {st.label}
                  </button>
                );
              })}
            </div>

            {/* Daily work content input */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={workNoteDraft}
                onChange={(e) => setWorkNoteDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onMarkAttendance(selectedKey, targetRecord?.status ?? 'unit', workNoteDraft);
                  }
                }}
                onBlur={() => {
                  if (targetRecord && workNoteDraft !== targetRecord.note) {
                    onMarkAttendance(selectedKey, targetRecord.status, workNoteDraft);
                  }
                }}
                placeholder="Nội dung công việc thực hiện trong ngày (ví dụ: Soạn báo cáo, họp giao ban...)"
                className={`flex-1 text-xs px-3 py-1.5 rounded-lg border outline-none ${
                  isDark
                    ? 'bg-slate-900/75 border-white/20 text-white placeholder:text-slate-400 focus:border-indigo-400'
                    : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                }`}
              />
              <button
                type="button"
                onClick={() =>
                  onMarkAttendance(selectedKey, targetRecord?.status ?? 'unit', workNoteDraft)
                }
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shrink-0"
              >
                Lưu nội dung
              </button>
            </div>
          </div>
        )}

        {panel === 'location' && (
          <div
            style={{ backgroundColor: subGlassBg }}
            className={`no-drag flex-1 px-4 py-3 border-t ${dividerGlass} flex flex-col gap-2.5 overflow-y-auto`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <form onSubmit={handleSearchLocation} className="flex-1 flex items-center gap-1.5 min-w-[240px]">
                <div className="relative flex-1">
                  <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${textMuted}`} />
                  <input
                    type="text"
                    value={locQuery}
                    onChange={(e) => setLocQuery(e.target.value)}
                    placeholder="Nhập tên xã, phường, huyện, tỉnh (VD: Phường Xuân Hương, Xã Đông Anh...)"
                    className={`w-full pl-8 pr-3 py-1.5 rounded-lg text-xs border outline-none ${
                      isDark
                        ? 'bg-slate-900/80 border-white/20 text-white placeholder:text-slate-400 focus:border-indigo-400'
                        : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
                    }`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={locSearching}
                  className="px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-bold disabled:opacity-60 shrink-0"
                >
                  {locSearching ? 'Đang tìm...' : 'Tìm'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  onChangeWeatherCity?.('auto');
                  setPanel(null);
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border shrink-0 ${
                  weatherCity === 'auto'
                    ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                    : isDark
                    ? 'bg-white/10 border-white/15 text-slate-100 hover:bg-white/20'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                Định vị tự động
              </button>
            </div>

            {locResults.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {locResults.map((cand) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() => {
                      onSelectCustomLocation?.({
                        name: cand.displayName,
                        latitude: cand.latitude,
                        longitude: cand.longitude,
                      });
                      setPanel(null);
                    }}
                    className={`text-left px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                      isDark
                        ? 'bg-slate-800/80 border-white/15 hover:bg-indigo-500/30 text-slate-100'
                        : 'bg-white border-slate-200 hover:bg-indigo-50 text-slate-800'
                    }`}
                  >
                    <div className="font-bold truncate">{cand.name}</div>
                    <div className={`text-[10px] truncate ${textMuted}`}>{cand.displayName}</div>
                  </button>
                ))}
              </div>
            )}

            {locSearchedOnce && !locSearching && locResults.length === 0 && (
              <div className={`text-[11px] ${textMuted}`}>
                Không tìm thấy địa danh phù hợp. Hãy thử gõ rõ hơn kèm tên huyện/tỉnh (ví dụ: &quot;Xã Tân Lập, Đan Phượng&quot;).
              </div>
            )}

            <div>
              <div className={`text-[10px] font-bold uppercase mb-1 ${textMuted}`}>Chọn nhanh thành phố:</div>
              <div className="flex flex-wrap gap-1">
                {VIETNAM_WEATHER_CITIES.slice(0, 12).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onChangeWeatherCity?.(c.id);
                      setPanel(null);
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                      weatherCity === c.id
                        ? 'bg-indigo-500 border-indigo-400 text-white'
                        : isDark
                        ? 'bg-white/10 border-white/10 text-slate-200 hover:bg-white/20'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {c.city}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {panel === 'month' && (
          <div
            style={{ backgroundColor: subGlassBg }}
            className={`no-drag flex-1 px-4 py-2.5 border-t ${dividerGlass} overflow-y-auto`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold">
                  Lịch Tháng {viewMonth} / {viewYear}
                </span>
                <button
                  type="button"
                  aria-label="Tháng trước"
                  onClick={goPrevMonth}
                  className="p-1 rounded hover:bg-white/15"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Tháng sau"
                  onClick={goNextMonth}
                  className="p-1 rounded hover:bg-white/15"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => togglePanel('attendance')}
                className="text-[11px] font-bold text-emerald-400 hover:underline"
              >
                Chấm công ngày đang chọn →
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center mb-1">
              {WEEKDAY_HEADERS.map((wd, idx) => (
                <div
                  key={wd}
                  className={`text-[10px] font-bold ${idx >= 5 ? 'text-rose-400' : textMuted}`}
                >
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {monthCells.map((cell) => {
                const lunar = solarToLunar(cell.year, cell.month, cell.day);
                const rec = attendance[cell.dateKey];
                const meta = rec ? getAttendanceStatusMeta(rec.status) : null;
                const hasRep = activeReportDates.has(cell.dateKey);
                const isToday = cell.dateKey === todayKey;
                const isSelected = cell.dateKey === selectedKey;
                const isLunarSpecial = lunar.day === 1 || lunar.day === 15;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    data-testid={`widget-day-${cell.dateKey}`}
                    onClick={() => selectDate(cell.dateKey)}
                    className={`py-1 px-1 rounded-lg flex flex-col items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-indigo-500 text-white'
                        : isToday
                        ? isDark
                          ? 'bg-indigo-500/30 text-white ring-1 ring-indigo-400'
                          : 'bg-indigo-100 text-indigo-900'
                        : cell.inCurrentMonth
                        ? isDark
                          ? 'hover:bg-white/10 text-slate-100'
                          : 'hover:bg-white text-slate-800'
                        : isDark
                        ? 'text-slate-600'
                        : 'text-slate-400'
                    }`}
                  >
                    <span className="text-[11px] font-bold leading-tight">{cell.day}</span>
                    <span
                      className={`text-[8px] leading-tight ${
                        isSelected
                          ? 'text-indigo-100'
                          : isLunarSpecial
                          ? 'text-rose-400 font-bold'
                          : textMuted
                      }`}
                    >
                      {formatLunarShort(lunar)}
                    </span>
                    <div className="flex items-center gap-0.5 h-1.5 mt-0.5">
                      {meta && <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />}
                      {hasRep && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {panel === 'reports' && hasUrgentReports && (
          <div
            style={{ backgroundColor: subGlassBg }}
            className={`no-drag flex-1 px-4 py-2.5 border-t ${dividerGlass} overflow-y-auto`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase text-rose-400">
                Cần báo cáo (≤ 7 ngày)
              </span>
              <button
                type="button"
                onClick={() => onOpenMain('reports')}
                className="text-[11px] font-bold text-indigo-400 hover:underline"
              >
                Mở Quản lý báo cáo
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {upcomingWithin7Days.map(({ report, diff }) => (
                <button
                  key={report.id}
                  type="button"
                  onClick={() => onOpenMain('reports')}
                  className={`text-left p-2 rounded-lg border text-xs transition-colors ${
                    diff <= 3
                      ? 'bg-rose-500/20 border-rose-400/50 hover:bg-rose-500/30'
                      : diff <= 5
                      ? 'bg-amber-500/20 border-amber-400/50 hover:bg-amber-500/30'
                      : isDark
                      ? 'bg-white/5 border-white/15 hover:bg-white/10'
                      : 'bg-white/90 border-slate-200 hover:bg-white'
                  }`}
                >
                  <div className="font-bold truncate">{report.title}</div>
                  <div className={`text-[10px] mt-0.5 ${textSecondary}`}>
                    {formatCountdownLabel(report, todayKey)} • {report.dueDateSolar}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {panel === 'appearance' && (
          <div
            style={{ backgroundColor: subGlassBg }}
            className={`no-drag flex-1 px-4 py-3 border-t ${dividerGlass} flex flex-wrap items-center justify-between gap-4`}
          >
            <div className="flex items-center gap-3 flex-1 min-w-[220px]">
              <span className="text-xs font-bold whitespace-nowrap">
                Độ trong suốt ({Math.round(clampedOpacity * 100)}%)
              </span>
              <input
                type="range"
                aria-label="Độ trong suốt Widget"
                min={35}
                max={98}
                value={Math.round(clampedOpacity * 100)}
                onChange={(e) =>
                  onUpdateAppearance?.({ widgetOpacity: Number(e.target.value) / 100 })
                }
                className="flex-1 accent-indigo-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateAppearance?.({ widgetTheme: 'dark' })}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  isDark
                    ? 'bg-indigo-500 border-indigo-400 text-white'
                    : 'bg-white/70 border-slate-300 text-slate-700'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                Kính tối
              </button>
              <button
                type="button"
                onClick={() => onUpdateAppearance?.({ widgetTheme: 'light' })}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  !isDark
                    ? 'bg-indigo-500 border-indigo-400 text-white'
                    : 'bg-white/10 border-white/15 text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                Kính sáng
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateAppearance?.({ widgetDockMode: 'bottom_right' });
                  setPanel(null);
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  isDark
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                Ghim bên phải Taskbar (Smooth)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
