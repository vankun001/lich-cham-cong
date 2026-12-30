export type AttendanceStatus =
  | 'unit'
  | 'business_trip'
  | 'training'
  | 'short_leave'
  | 'annual_leave';

export interface AttendanceRecord {
  status: AttendanceStatus;
  note: string;
  updatedAt: string;
}

export type CalendarType = 'solar' | 'lunar';

export type RecurrenceType = 'none' | 'monthly' | 'quarterly' | 'yearly';

export type ReportStatus = 'todo' | 'in_progress' | 'completed';

export interface LunarDate {
  day: number;
  month: number;
  year: number;
  isLeap: boolean;
}

export interface SolarDate {
  day: number;
  month: number;
  year: number;
}

export interface ReportItem {
  id: string;
  title: string;
  description: string;
  calendarType: CalendarType;
  dueDateSolar: string; // YYYY-MM-DD (local date)
  dueDateLunar: LunarDate | null;
  recurrence: RecurrenceType;
  remindDays: number[]; // e.g. [5, 3, 0]
  status: ReportStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WidgetPosition {
  x: number;
  y: number;
}

export interface WidgetSize {
  width: number;
  height: number;
}

export type WidgetTheme = 'dark' | 'light';
export type WidgetDockMode = 'bottom_right' | 'bottom_left' | 'top_bar';

export interface WeatherCustomLocation {
  name: string;
  latitude: number;
  longitude: number;
}

export interface WeatherLocationCandidate {
  id: string;
  name: string;
  displayName: string;
  latitude: number;
  longitude: number;
}

export interface AppSettings {
  autoLaunch: boolean;
  minimizeToTray: boolean;
  widgetEnabled: boolean;
  widgetAlwaysOnTop: boolean;
  widgetPosition: WidgetPosition | null;
  widgetSize: WidgetSize | null;
  widgetOpacity: number; // 0.35 .. 1.0
  widgetTheme: WidgetTheme;
  widgetDockMode: WidgetDockMode;
  weatherCity: string; // 'auto' | 'custom' | city id from VIETNAM_WEATHER_CITIES
  weatherCustomLocation: WeatherCustomLocation | null;
  reminderTime: string; // HH:mm
  attendanceReminderEnabled: boolean;
  attendanceReminderTimes: string[]; // e.g. ['08:00', '16:00']
}

export interface AppData {
  version: number;
  attendance: Record<string, AttendanceRecord>;
  reports: ReportItem[];
  settings: AppSettings;
  notificationLog: Record<string, boolean>;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  autoLaunch: false,
  minimizeToTray: true,
  widgetEnabled: true,
  widgetAlwaysOnTop: false,
  widgetPosition: null,
  widgetSize: null,
  widgetOpacity: 0.78,
  widgetTheme: 'dark',
  widgetDockMode: 'bottom_right',
  weatherCity: 'ha_noi',
  weatherCustomLocation: null,
  reminderTime: '08:30',
  attendanceReminderEnabled: true,
  attendanceReminderTimes: ['08:00', '16:00'],
};

export const DEFAULT_APP_DATA: AppData = {
  version: 1,
  attendance: {},
  reports: [],
  settings: { ...DEFAULT_APP_SETTINGS },
  notificationLog: {},
};

export interface ActionResult {
  ok: boolean;
  filePath?: string;
  canceled?: boolean;
  error?: string;
}

export interface RestoreResult {
  ok: boolean;
  data?: AppData;
  canceled?: boolean;
  error?: string;
}

export type NavTab = 'calendar' | 'attendance' | 'reports' | 'settings';

export type WeatherIconKind = 'sun' | 'cloud-sun' | 'cloud' | 'fog' | 'rain' | 'storm';

export interface WeatherInfo {
  city: string;
  temperature: number;
  tempMin: number;
  tempMax: number;
  label: string;
  icon: WeatherIconKind;
  updatedAt: string;
}

export interface ElectronAPI {
  loadData: () => Promise<AppData>;
  saveData: (data: AppData) => Promise<ActionResult>;
  exportExcel: (year: number, month: number) => Promise<ActionResult>;
  exportPdf: (year: number, month: number) => Promise<ActionResult>;
  backupJson: () => Promise<ActionResult>;
  restoreJson: () => Promise<RestoreResult>;
  toggleWidget: (visible?: boolean) => Promise<boolean>;
  setWidgetAlwaysOnTop: (alwaysOnTop: boolean) => Promise<boolean>;
  resetWidgetPosition: () => Promise<void>;
  resizeWidget: (width: number, height: number, dockMode?: WidgetDockMode) => Promise<void>;
  getWeather: (
    cityId?: string,
    customLocation?: WeatherCustomLocation | null,
    forceRefresh?: boolean
  ) => Promise<WeatherInfo | null>;
  searchLocations: (query: string) => Promise<WeatherLocationCandidate[]>;
  openMainWindow: (tab?: NavTab) => Promise<void>;
  setAutoLaunch: (enabled: boolean) => Promise<boolean>;
  sendTestNotification: () => Promise<boolean>;
  onDataUpdated: (callback: (data: AppData) => void) => () => void;
  onNavigate: (callback: (tab: NavTab) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
