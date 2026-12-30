import { app, BrowserWindow, dialog, ipcMain, Notification, screen, Tray } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AppData, NavTab } from '../shared/types';
import { formatLocalDateKey } from '../shared/lunar';
import { loadAppData, saveAppDataAtomic, validateImportedData } from './storage';
import { buildAttendancePrintHtml, buildAttendanceWorkbookBuffer } from './exporter';
import { runAttendanceReminderCycle, runReminderCycle } from './scheduler';
import { createAppTray } from './tray';
import { fetchCurrentWeather, searchVietnamLocations } from './weather';

const DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL || '';
const IS_DEV = Boolean(DEV_SERVER_URL);

let mainWindow: BrowserWindow | null = null;
let widgetWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;
let reminderTimer: NodeJS.Timeout | null = null;
let currentData: AppData;

function getDataFilePath(): string {
  return path.join(app.getPath('userData'), 'data.json');
}

function getIconPath(): string {
  return path.join(__dirname, '..', '..', 'assets', 'icon.png');
}

function getPreloadPath(): string {
  return path.join(__dirname, 'preload.js');
}

function loadRoute(win: BrowserWindow, hashRoute: string): void {
  if (IS_DEV) {
    win.loadURL(`${DEV_SERVER_URL}#${hashRoute}`);
  } else {
    const indexPath = path.join(__dirname, '..', '..', 'dist', 'index.html');
    win.loadFile(indexPath, { hash: hashRoute });
  }
}

function broadcastDataUpdated(data: AppData): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('data:updated', data);
  }
  if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.webContents.send('data:updated', data);
  }
}

function persistAndBroadcast(next: AppData): void {
  currentData = next;
  saveAppDataAtomic(getDataFilePath(), currentData);
  broadcastDataUpdated(currentData);
}

function sendWindowsNotification(title: string, body: string, targetTab: NavTab = 'reports'): void {
  if (!Notification.isSupported()) return;
  const notif = new Notification({
    title,
    body,
    icon: getIconPath(),
  });
  notif.on('click', () => {
    openMainWindow(targetTab);
  });
  notif.show();
}

function checkRemindersNow(): void {
  const now = new Date();
  let workingData = currentData;
  let anyChanged = false;

  const reportRes = runReminderCycle(workingData, now, (t, b) =>
    sendWindowsNotification(t, b, 'reports')
  );
  if (reportRes.changed) {
    workingData = { ...workingData, notificationLog: reportRes.updatedLog };
    anyChanged = true;
  }

  const attRes = runAttendanceReminderCycle(workingData, now, (t, b) =>
    sendWindowsNotification(t, b, 'calendar')
  );
  if (attRes.changed) {
    workingData = { ...workingData, notificationLog: attRes.updatedLog };
    anyChanged = true;
  }

  if (anyChanged) {
    persistAndBroadcast(workingData);
  }
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 960,
    minHeight: 640,
    title: 'Lịch Chấm Công & Quản Lý Báo Cáo',
    icon: getIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  loadRoute(win, '/');

  win.on('close', (event) => {
    if (!isQuitting && currentData.settings.minimizeToTray) {
      event.preventDefault();
      win.hide();
    } else if (!isQuitting) {
      isQuitting = true;
      if (reminderTimer) clearInterval(reminderTimer);
      if (widgetWindow && !widgetWindow.isDestroyed()) widgetWindow.close();
      tray?.destroy();
      app.quit();
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  return win;
}

const DEFAULT_WIDGET_WIDTH = 960;
const DEFAULT_WIDGET_HEIGHT = 112;

function getDefaultWidgetPosition(width = DEFAULT_WIDGET_WIDTH): { x: number; y: number } {
  const workArea = screen.getPrimaryDisplay().workArea;
  return {
    x: Math.max(workArea.x + 12, workArea.x + Math.round((workArea.width - width) / 2)),
    y: workArea.y + 8,
  };
}

function createWidgetWindow(): BrowserWindow {
  const workArea = screen.getPrimaryDisplay().workArea;
  const width = Math.min(
    currentData.settings.widgetSize?.width ?? DEFAULT_WIDGET_WIDTH,
    workArea.width - 24
  );
  const height = currentData.settings.widgetSize?.height ?? DEFAULT_WIDGET_HEIGHT;
  const pos = currentData.settings.widgetPosition ?? getDefaultWidgetPosition(width);

  const win = new BrowserWindow({
    width,
    height,
    minWidth: 700,
    minHeight: 92,
    maxHeight: Math.min(720, workArea.height - 24),
    x: pos.x,
    y: pos.y,
    frame: false,
    resizable: true,
    skipTaskbar: false,
    alwaysOnTop: currentData.settings.widgetAlwaysOnTop,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    icon: getIconPath(),
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  loadRoute(win, '/widget');

  let boundsTimeout: NodeJS.Timeout | null = null;
  const saveBounds = () => {
    if (boundsTimeout) clearTimeout(boundsTimeout);
    boundsTimeout = setTimeout(() => {
      if (win.isDestroyed()) return;
      const [x, y] = win.getPosition();
      const [w, h] = win.getSize();
      persistAndBroadcast({
        ...currentData,
        settings: {
          ...currentData.settings,
          widgetPosition: { x, y },
          widgetSize: { width: w, height: h },
        },
      });
    }, 350);
  };

  win.on('moved', saveBounds);
  win.on('resized', saveBounds);

  win.on('closed', () => {
    widgetWindow = null;
  });

  return win;
}

function openMainWindow(tab?: NavTab): void {
  const wasCreated = !mainWindow || mainWindow.isDestroyed();
  if (wasCreated) {
    mainWindow = createMainWindow();
  }
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (tab) {
    if (wasCreated || mainWindow.webContents.isLoading()) {
      const targetWin = mainWindow;
      targetWin.webContents.once('did-finish-load', () => {
        if (!targetWin.isDestroyed()) {
          targetWin.webContents.send('app:navigate', tab);
        }
      });
    } else {
      mainWindow.webContents.send('app:navigate', tab);
    }
  }
}

function toggleWidgetWindow(forceVisible?: boolean): boolean {
  const shouldShow =
    typeof forceVisible === 'boolean'
      ? forceVisible
      : !(widgetWindow && !widgetWindow.isDestroyed() && widgetWindow.isVisible());

  if (shouldShow) {
    if (!widgetWindow || widgetWindow.isDestroyed()) {
      widgetWindow = createWidgetWindow();
    } else {
      widgetWindow.show();
    }
  } else if (widgetWindow && !widgetWindow.isDestroyed()) {
    widgetWindow.hide();
  }

  if (currentData.settings.widgetEnabled !== shouldShow) {
    persistAndBroadcast({
      ...currentData,
      settings: {
        ...currentData.settings,
        widgetEnabled: shouldShow,
      },
    });
  }
  return shouldShow;
}

function registerIpcHandlers(): void {
  ipcMain.handle('data:load', () => currentData);

  ipcMain.handle('data:save', (_event, nextData: AppData) => {
    try {
      const validated = validateImportedData(nextData);
      // Merge main-process-owned notificationLog so renderer saves never lose sent markers
      const merged: AppData = {
        ...validated,
        notificationLog: {
          ...currentData.notificationLog,
          ...validated.notificationLog,
        },
      };
      persistAndBroadcast(merged);
      checkRemindersNow();
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Lỗi lưu dữ liệu.' };
    }
  });

  ipcMain.handle('export:excel', async (_event, year: number, month: number) => {
    try {
      const mm = String(month).padStart(2, '0');
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: `Xuất bảng chấm công tháng ${mm}/${year}`,
        defaultPath: `Bang_Cham_Cong_${mm}_${year}.xlsx`,
        filters: [{ name: 'Excel Workbook (*.xlsx)', extensions: ['xlsx'] }],
      });
      if (canceled || !filePath) return { ok: false, canceled: true };
      const buffer = await buildAttendanceWorkbookBuffer(year, month, currentData.attendance);
      fs.writeFileSync(filePath, buffer);
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Không thể xuất Excel.' };
    }
  });

  ipcMain.handle('export:pdf', async (_event, year: number, month: number) => {
    let printWin: BrowserWindow | null = null;
    try {
      const mm = String(month).padStart(2, '0');
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: `Xuất PDF bảng chấm công tháng ${mm}/${year}`,
        defaultPath: `Bang_Cham_Cong_${mm}_${year}.pdf`,
        filters: [{ name: 'PDF Document (*.pdf)', extensions: ['pdf'] }],
      });
      if (canceled || !filePath) return { ok: false, canceled: true };

      const html = buildAttendancePrintHtml(year, month, currentData.attendance);
      printWin = new BrowserWindow({
        show: false,
        webPreferences: { offscreen: true },
      });
      await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      const pdfBuffer = await printWin.webContents.printToPDF({
        pageSize: 'A4',
        printBackground: true,
        landscape: false,
      });
      fs.writeFileSync(filePath, pdfBuffer);
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Không thể xuất PDF.' };
    } finally {
      if (printWin && !printWin.isDestroyed()) printWin.close();
    }
  });

  ipcMain.handle('data:backup', async () => {
    try {
      const today = formatLocalDateKey(new Date());
      const { canceled, filePath } = await dialog.showSaveDialog({
        title: 'Sao lưu dữ liệu ứng dụng',
        defaultPath: `LichChamCong_Backup_${today}.json`,
        filters: [{ name: 'JSON Backup (*.json)', extensions: ['json'] }],
      });
      if (canceled || !filePath) return { ok: false, canceled: true };
      fs.writeFileSync(filePath, JSON.stringify(currentData, null, 2), 'utf-8');
      return { ok: true, filePath };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Không thể sao lưu.' };
    }
  });

  ipcMain.handle('data:restore', async () => {
    try {
      const { canceled, filePaths } = await dialog.showOpenDialog({
        title: 'Khôi phục dữ liệu từ file JSON',
        properties: ['openFile'],
        filters: [{ name: 'JSON Backup (*.json)', extensions: ['json'] }],
      });
      if (canceled || !filePaths[0]) return { ok: false, canceled: true };
      const rawText = fs.readFileSync(filePaths[0], 'utf-8');
      const parsed = JSON.parse(rawText);
      const validated = validateImportedData(parsed);
      persistAndBroadcast(validated);
      return { ok: true, data: validated };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'File sao lưu không hợp lệ.',
      };
    }
  });

  ipcMain.handle('widget:toggle', (_event, visible?: boolean) => toggleWidgetWindow(visible));

  ipcMain.handle('widget:setAlwaysOnTop', (_event, alwaysOnTop: boolean) => {
    if (widgetWindow && !widgetWindow.isDestroyed()) {
      widgetWindow.setAlwaysOnTop(alwaysOnTop);
    }
    persistAndBroadcast({
      ...currentData,
      settings: {
        ...currentData.settings,
        widgetAlwaysOnTop: alwaysOnTop,
      },
    });
    return alwaysOnTop;
  });

  ipcMain.handle('widget:resetPosition', () => {
    const pos = getDefaultWidgetPosition(DEFAULT_WIDGET_WIDTH);
    if (widgetWindow && !widgetWindow.isDestroyed()) {
      widgetWindow.setSize(DEFAULT_WIDGET_WIDTH, DEFAULT_WIDGET_HEIGHT, true);
      widgetWindow.setPosition(pos.x, pos.y);
    }
    persistAndBroadcast({
      ...currentData,
      settings: {
        ...currentData.settings,
        widgetPosition: pos,
        widgetSize: { width: DEFAULT_WIDGET_WIDTH, height: DEFAULT_WIDGET_HEIGHT },
      },
    });
  });

  ipcMain.handle('widget:resize', (_event, width: number, height: number) => {
    if (!widgetWindow || widgetWindow.isDestroyed()) return;
    const workArea = screen.getPrimaryDisplay().workArea;
    const [currentW] = widgetWindow.getSize();
    // Keep user's chosen horizontal width when only height changes (pass width <= 0 to preserve)
    const targetW = width > 0 ? width : currentW;
    const clampedW = Math.min(Math.max(700, Math.round(targetW)), workArea.width - 24);
    const clampedH = Math.min(Math.max(92, Math.round(height)), workArea.height - 24);
    widgetWindow.setSize(clampedW, clampedH, true);
  });

  ipcMain.handle(
    'weather:get',
    async (
      _event,
      cityId?: string,
      customLocation?: AppData['settings']['weatherCustomLocation'],
      forceRefresh?: boolean
    ) => {
      const targetCity = cityId ?? currentData.settings.weatherCity ?? 'ha_noi';
      const targetCustom =
        customLocation !== undefined ? customLocation : currentData.settings.weatherCustomLocation;
      return fetchCurrentWeather(targetCity, targetCustom, Boolean(forceRefresh));
    }
  );

  ipcMain.handle('weather:search', async (_event, query: string) => {
    return searchVietnamLocations(query);
  });

  ipcMain.handle('app:openMain', (_event, tab?: NavTab) => {
    openMainWindow(tab);
  });

  ipcMain.handle('app:setAutoLaunch', (_event, enabled: boolean) => {
    try {
      app.setLoginItemSettings({ openAtLogin: enabled });
    } catch {
      // May not be supported in dev mode
    }
    persistAndBroadcast({
      ...currentData,
      settings: {
        ...currentData.settings,
        autoLaunch: enabled,
      },
    });
    return enabled;
  });

  ipcMain.handle('notify:test', () => {
    sendWindowsNotification(
      'Lịch Chấm Công — Thử nghiệm nhắc việc',
      'Thông báo Windows hoạt động bình thường! Bạn sẽ nhận nhắc việc trước 5 ngày và 3 ngày.'
    );
    return true;
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    toggleWidgetWindow(true);
    if (widgetWindow && !widgetWindow.isDestroyed()) {
      widgetWindow.focus();
    }
  });

  app.whenReady().then(() => {
    app.setAppUserModelId('com.personal.lichchamcong');
    currentData = loadAppData(getDataFilePath());
    registerIpcHandlers();

    // Open Widget first on startup; MainWindow opens on demand for full attendance / reports
    widgetWindow = createWidgetWindow();

    tray = createAppTray({
      iconPath: getIconPath(),
      onOpenMain: (tab) => openMainWindow(tab),
      onToggleWidget: () => toggleWidgetWindow(),
      onQuickCheckInUnit: () => {
        const todayKey = formatLocalDateKey(new Date());
        persistAndBroadcast({
          ...currentData,
          attendance: {
            ...currentData.attendance,
            [todayKey]: {
              status: 'unit',
              note: currentData.attendance[todayKey]?.note ?? '',
              updatedAt: new Date().toISOString(),
            },
          },
        });
        sendWindowsNotification(
          'Đã chấm công hôm nay',
          `Ngày ${todayKey}: Làm việc tại đơn vị.`
        );
      },
      onQuit: () => {
        isQuitting = true;
        if (reminderTimer) clearInterval(reminderTimer);
        tray?.destroy();
        app.quit();
      },
    });

    // Run reminder check shortly after startup and every 1 minute for exact 08:00 / 16:00 / custom reminders
    setTimeout(checkRemindersNow, 3000);
    reminderTimer = setInterval(checkRemindersNow, 60 * 1000);
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });
}
