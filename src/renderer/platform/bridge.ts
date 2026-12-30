import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  DEFAULT_APP_DATA,
  DEFAULT_APP_SETTINGS,
  type ActionResult,
  type AppData,
  type ElectronAPI,
  type NavTab,
  type RestoreResult,
  type WeatherCustomLocation,
  type WeatherInfo,
  type WeatherLocationCandidate,
} from '../../shared/types';
import {
  ATTENDANCE_STATUS_LIST,
  getAttendanceStatusMeta,
  getMonthAttendanceRows,
  summarizeMonthAttendance,
} from '../../shared/attendance';
import { buildAttendancePrintHtml } from '../../shared/printHtml';
import { formatLocalDateKey } from '../../shared/lunar';
import { evaluateDueNotifications } from '../../shared/reports';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function normalizeLoadedData(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_APP_DATA, settings: { ...DEFAULT_APP_SETTINGS } };
  }
  const obj = raw as Partial<AppData>;
  return {
    version: 1,
    attendance: obj.attendance && typeof obj.attendance === 'object' ? obj.attendance : {},
    reports: Array.isArray(obj.reports) ? obj.reports : [],
    settings: {
      ...DEFAULT_APP_SETTINGS,
      ...(obj.settings && typeof obj.settings === 'object' ? obj.settings : {}),
    },
    notificationLog:
      obj.notificationLog && typeof obj.notificationLog === 'object' ? obj.notificationLog : {},
  };
}

function isPastTime(now: Date, hhmm: string): boolean {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return false;
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
}

function createTauriAPI(): ElectronAPI {
  let cachedData: AppData = { ...DEFAULT_APP_DATA, settings: { ...DEFAULT_APP_SETTINGS } };

  const runReminders = async () => {
    try {
      const now = new Date();
      const todaySolar = formatLocalDateKey(now);
      let changed = false;
      const nextLog = { ...cachedData.notificationLog };

      // 1. Report reminders (5d, 3d, 0d, overdue)
      if (isPastTime(now, cachedData.settings.reminderTime)) {
        const { items, logKeysToMark } = evaluateDueNotifications(
          cachedData.reports,
          nextLog,
          todaySolar
        );
        for (const item of items) {
          await invoke('send_notification', { title: item.title, body: item.body });
        }
        for (const k of logKeysToMark) {
          nextLog[k] = true;
          changed = true;
        }
      }

      // 2. Daily attendance reminders (08:00, 16:00, custom)
      if (cachedData.settings.attendanceReminderEnabled) {
        const markedToday = Boolean(cachedData.attendance[todaySolar]);
        for (const t of cachedData.settings.attendanceReminderTimes) {
          if (!isPastTime(now, t)) continue;
          const key = `attendance:${t}:${todaySolar}`;
          if (nextLog[key]) continue;
          nextLog[key] = true;
          changed = true;
          if (!markedToday) {
            await invoke('send_notification', {
              title: `Nhắc chấm công (${t})`,
              body: `Bạn chưa chấm công ngày ${todaySolar}. Bấm vào Widget để chấm cho Hôm qua, Hôm nay hoặc Ngày mai.`,
            });
          }
        }
      }

      if (changed) {
        cachedData = { ...cachedData, notificationLog: nextLog };
        await invoke('save_data', { data: cachedData });
      }
    } catch {
      // ignore reminder errors
    }
  };

  // Run periodic reminder check from the widget window (always resident)
  if (window.location.hash.startsWith('#/widget')) {
    setTimeout(runReminders, 4000);
    setInterval(runReminders, 60 * 1000);
  }

  return {
    loadData: async () => {
      const raw = await invoke<unknown>('load_data');
      cachedData = normalizeLoadedData(raw);
      return cachedData;
    },
    saveData: async (data: AppData) => {
      cachedData = data;
      return invoke<ActionResult>('save_data', { data });
    },
    exportExcel: async (year: number, month: number) => {
      const rows = getMonthAttendanceRows(year, month, cachedData.attendance).map((r, idx) => {
        const meta = r.record ? getAttendanceStatusMeta(r.record.status) : null;
        return {
          stt: idx + 1,
          solarLabel: r.solarLabel,
          weekdayLabel: r.weekdayLabel,
          lunarLabel: r.lunarLabel,
          statusLabel: meta ? meta.label : '',
          note: r.record?.note ?? '',
          isWeekend: r.isWeekend,
        };
      });
      const summary = summarizeMonthAttendance(year, month, cachedData.attendance);
      const summaryRows = ATTENDANCE_STATUS_LIST.map((st) => ({
        label: st.label,
        count: summary.counts[st.value],
      }));
      return invoke<ActionResult>('export_excel_month', {
        payload: {
          year,
          month,
          rows,
          summaryRows,
          totalMarkedDays: summary.totalMarkedDays,
          totalDaysInMonth: summary.totalDaysInMonth,
        },
      });
    },
    exportPdf: async (year: number, month: number) => {
      const html = buildAttendancePrintHtml(year, month, cachedData.attendance);
      // Open clean A4 print window (Windows 11 Microsoft Print to PDF)
      const printWin = window.open('', '_blank', 'width=850,height=1000');
      if (printWin) {
        printWin.document.open();
        printWin.document.write(html);
        printWin.document.close();
        setTimeout(() => {
          printWin.focus();
          printWin.print();
        }, 300);
        return { ok: true, filePath: 'Đã mở hộp thoại In / Lưu PDF (Microsoft Print to PDF)' };
      }
      return invoke<ActionResult>('export_html_file', { year, month, html });
    },
    backupJson: async () => invoke<ActionResult>('backup_json', { data: cachedData }),
    restoreJson: async () => {
      const res = await invoke<RestoreResult>('restore_json');
      if (res.ok && res.data) {
        const normalized = normalizeLoadedData(res.data);
        cachedData = normalized;
        await invoke('save_data', { data: normalized });
        return { ok: true, data: normalized };
      }
      return res;
    },
    toggleWidget: async (visible?: boolean) =>
      invoke<boolean>('toggle_widget', { visible: visible ?? null }),
    setWidgetAlwaysOnTop: async (alwaysOnTop: boolean) =>
      invoke<boolean>('set_widget_always_on_top', { alwaysOnTop }),
    resetWidgetPosition: async () => invoke<void>('reset_widget_position'),
    resizeWidget: async (width: number, height: number, dockMode?: string) =>
      invoke<void>('resize_widget', { width, height, dockMode: dockMode ?? null }),
    getWeather: async (
      cityId?: string,
      customLocation?: WeatherCustomLocation | null,
      forceRefresh?: boolean
    ) =>
      invoke<WeatherInfo | null>('fetch_weather', {
        cityId: cityId ?? cachedData.settings.weatherCity ?? 'ha_noi',
        customLocation: customLocation ?? cachedData.settings.weatherCustomLocation ?? null,
        forceRefresh: Boolean(forceRefresh),
      }),
    searchLocations: async (query: string) =>
      invoke<WeatherLocationCandidate[]>('search_locations', { query }),
    openMainWindow: async (tab?: NavTab) =>
      invoke<void>('open_main_window', { tab: tab ?? null }),
    setAutoLaunch: async (enabled: boolean) =>
      invoke<boolean>('set_auto_launch', { enabled }),
    sendTestNotification: async () => {
      await invoke('send_notification', {
        title: 'Lịch Chấm Công — Thử nghiệm nhắc việc',
        body: 'Thông báo Windows hoạt động bình thường! Bạn sẽ nhận nhắc việc trước 5 ngày, 3 ngày và nhắc chấm công đúng giờ.',
      });
      return true;
    },
    onDataUpdated: (callback: (data: AppData) => void) => {
      let unlisten: (() => void) | null = null;
      listen<unknown>('data:updated', (event) => {
        const normalized = normalizeLoadedData(event.payload);
        cachedData = normalized;
        callback(normalized);
      }).then((fn) => {
        unlisten = fn;
      });
      return () => {
        unlisten?.();
      };
    },
    onNavigate: (callback: (tab: NavTab) => void) => {
      let unlisten: (() => void) | null = null;
      listen<NavTab>('app:navigate', (event) => {
        callback(event.payload);
      }).then((fn) => {
        unlisten = fn;
      });
      return () => {
        unlisten?.();
      };
    },
  };
}

export function initPlatformBridge(): void {
  if (!window.electronAPI && isTauriRuntime()) {
    window.electronAPI = createTauriAPI();
  }
}
