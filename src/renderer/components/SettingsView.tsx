import { useState } from 'react';
import { Bell, Clock, Download, Monitor, Plus, RotateCcw, Upload, X } from 'lucide-react';
import type { AppData, AppSettings, WidgetDockMode, WidgetTheme } from '../../shared/types';
import { VIETNAM_WEATHER_CITIES } from '../../shared/weatherCities';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onReplaceAllData: (data: AppData) => void;
}

export function SettingsView({
  settings,
  onUpdateSettings,
  onReplaceAllData,
}: SettingsViewProps) {
  const [message, setMessage] = useState<string | null>(null);
  const [customTime, setCustomTime] = useState('17:00');

  const togglePresetTime = (timeStr: string) => {
    const exists = settings.attendanceReminderTimes.includes(timeStr);
    const nextTimes = exists
      ? settings.attendanceReminderTimes.filter((t) => t !== timeStr)
      : [...settings.attendanceReminderTimes, timeStr].sort();
    onUpdateSettings({ attendanceReminderTimes: nextTimes });
  };

  const addCustomTime = () => {
    if (!/^\d{2}:\d{2}$/.test(customTime)) return;
    if (settings.attendanceReminderTimes.includes(customTime)) return;
    onUpdateSettings({
      attendanceReminderTimes: [...settings.attendanceReminderTimes, customTime].sort(),
    });
  };

  const handleToggleAutoLaunch = async (checked: boolean) => {
    if (window.electronAPI) {
      await window.electronAPI.setAutoLaunch(checked);
    } else {
      onUpdateSettings({ autoLaunch: checked });
    }
  };

  const handleToggleWidget = async (checked: boolean) => {
    if (window.electronAPI) {
      await window.electronAPI.toggleWidget(checked);
    } else {
      onUpdateSettings({ widgetEnabled: checked });
    }
  };

  const handleToggleAlwaysOnTop = async (checked: boolean) => {
    if (window.electronAPI) {
      await window.electronAPI.setWidgetAlwaysOnTop(checked);
    } else {
      onUpdateSettings({ widgetAlwaysOnTop: checked });
    }
  };

  const handleResetWidgetPos = async () => {
    if (window.electronAPI) {
      await window.electronAPI.resetWidgetPosition();
      setMessage('Đã đặt lại vị trí Mini Widget về góc trên phải màn hình.');
    }
  };

  const handleTestNotification = async () => {
    if (window.electronAPI) {
      await window.electronAPI.sendTestNotification();
      setMessage('Đã gửi thông báo thử nghiệm tới Windows.');
    } else {
      setMessage('Tính năng thông báo Windows chỉ hoạt động khi chạy ứng dụng Desktop.');
    }
  };

  const handleBackup = async () => {
    if (!window.electronAPI) return;
    const res = await window.electronAPI.backupJson();
    if (res.ok && res.filePath) {
      setMessage(`Đã sao lưu dữ liệu thành công: ${res.filePath}`);
    } else if (!res.canceled && res.error) {
      setMessage(`Lỗi sao lưu: ${res.error}`);
    }
  };

  const handleRestore = async () => {
    if (!window.electronAPI) return;
    const res = await window.electronAPI.restoreJson();
    if (res.ok && res.data) {
      onReplaceAllData(res.data);
      setMessage('Đã khôi phục dữ liệu thành công!');
    } else if (!res.canceled && res.error) {
      setMessage(`Lỗi khôi phục: ${res.error}`);
    }
  };

  return (
    <div className="max-w-2xl flex flex-col gap-4">
      {message && (
        <div className="px-4 py-2.5 rounded-lg bg-indigo-50 border border-indigo-200 text-xs font-medium text-indigo-800">
          {message}
        </div>
      )}

      {/* System & Widget Settings */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Monitor className="w-4 h-4 text-indigo-600" />
          Hiển thị trên Windows & Mini Widget
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-slate-800">Khởi động cùng Windows</div>
            <div className="text-[11px] text-slate-500">
              Tự động mở ứng dụng & Mini Widget khi bạn bật máy tính.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoLaunch}
            onChange={(e) => handleToggleAutoLaunch(e.target.checked)}
            className="w-4 h-4 accent-indigo-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-slate-800">
              Thu nhỏ xuống khay hệ thống (System Tray) khi bấm đóng
            </div>
            <div className="text-[11px] text-slate-500">
              Giữ ứng dụng chạy ngầm để bắn thông báo nhắc việc trước 5 ngày và 3 ngày.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.minimizeToTray}
            onChange={(e) => onUpdateSettings({ minimizeToTray: e.target.checked })}
            className="w-4 h-4 accent-indigo-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-slate-800">Hiển thị Mini Widget trên màn hình</div>
            <div className="text-[11px] text-slate-500">
              Cửa sổ thu gọn hiển thị lịch âm – dương hôm nay, chấm công nhanh và việc sắp đến hạn.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.widgetEnabled}
            onChange={(e) => handleToggleWidget(e.target.checked)}
            className="w-4 h-4 accent-indigo-600"
          />
        </label>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-slate-800">Ghim Mini Widget luôn nổi trên cùng</div>
            <div className="text-[11px] text-slate-500">
              Giữ Mini Widget hiển thị phía trên các cửa sổ làm việc khác.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.widgetAlwaysOnTop}
            onChange={(e) => handleToggleAlwaysOnTop(e.target.checked)}
            className="w-4 h-4 accent-indigo-600"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
          <div>
            <label htmlFor="set-weather-city" className="block text-xs font-semibold text-slate-800 mb-1">
              Vùng hiển thị thời tiết
            </label>
            <select
              id="set-weather-city"
              value={settings.weatherCity}
              onChange={(e) => onUpdateSettings({ weatherCity: e.target.value })}
              className="w-full text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              <option value="auto">Tự động theo vị trí (IP)</option>
              {VIETNAM_WEATHER_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.city}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="set-widget-theme" className="block text-xs font-semibold text-slate-800 mb-1">
              Phong cách trong suốt Widget
            </label>
            <select
              id="set-widget-theme"
              value={settings.widgetTheme}
              onChange={(e) => onUpdateSettings({ widgetTheme: e.target.value as WidgetTheme })}
              className="w-full text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
            >
              <option value="dark">Kính mờ tối (Dark Glass)</option>
              <option value="light">Kính mờ sáng (Light Glass)</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="set-widget-dock" className="block text-xs font-semibold text-slate-800 mb-1">
            Vị trí hiển thị Widget
          </label>
          <select
            id="set-widget-dock"
            value={settings.widgetDockMode}
            onChange={(e) => {
              onUpdateSettings({ widgetDockMode: e.target.value as WidgetDockMode });
              setTimeout(() => window.electronAPI?.resetWidgetPosition(), 150);
            }}
            className="w-full text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
          >
            <option value="bottom_right">Bên phải Taskbar (Thanh kính gọn giống Smooth — Mặc định)</option>
            <option value="bottom_left">Bên trái Taskbar (Thanh kính gọn)</option>
            <option value="top_bar">Thanh ngang phía trên màn hình</option>
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-800 mb-1">
            <span>Độ đậm / trong suốt nền Widget</span>
            <span className="text-indigo-700">{Math.round(settings.widgetOpacity * 100)}%</span>
          </div>
          <input
            type="range"
            min={35}
            max={98}
            value={Math.round(settings.widgetOpacity * 100)}
            onChange={(e) => onUpdateSettings({ widgetOpacity: Number(e.target.value) / 100 })}
            className="w-full accent-indigo-600"
          />
        </div>

        <div>
          <button
            type="button"
            onClick={handleResetWidgetPos}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại vị trí & kích thước mặc định
          </button>
        </div>
      </div>

      {/* Attendance Reminder Schedule (08:00, 16:00, custom) */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3.5">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Clock className="w-4 h-4 text-emerald-600" />
          Nhắc chấm công hàng ngày (08:00, 16:00 hoặc tùy chỉnh)
        </div>

        <label className="flex items-center justify-between gap-4 cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-slate-800">Bật thông báo nhắc chấm công</div>
            <div className="text-[11px] text-slate-500">
              Nhắc khi đến giờ mà bạn chưa chấm công trong ngày; bấm thông báo để chấm Hôm qua, Hôm nay hoặc Ngày mai.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.attendanceReminderEnabled}
            onChange={(e) => onUpdateSettings({ attendanceReminderEnabled: e.target.checked })}
            className="w-4 h-4 accent-indigo-600"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">Mốc nhanh:</span>
          {['08:00', '16:00'].map((preset) => {
            const active = settings.attendanceReminderTimes.includes(preset);
            return (
              <button
                key={preset}
                type="button"
                onClick={() => togglePresetTime(preset)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {preset} {active ? '✓' : '+'}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="time"
            aria-label="Giờ nhắc chấm công tùy chỉnh"
            value={customTime}
            onChange={(e) => setCustomTime(e.target.value)}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200"
          />
          <button
            type="button"
            onClick={addCustomTime}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm giờ nhắc
          </button>
        </div>

        {settings.attendanceReminderTimes.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {settings.attendanceReminderTimes.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 text-xs font-semibold"
              >
                {t}
                <button
                  type="button"
                  aria-label={`Xóa mốc ${t}`}
                  onClick={() => togglePresetTime(t)}
                  className="hover:text-rose-600"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Report Reminder Time */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Bell className="w-4 h-4 text-rose-600" />
          Cài đặt nhắc việc Windows
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-800">Giờ nhắc việc hàng ngày</div>
            <div className="text-[11px] text-slate-500">
              Mỗi ngày chỉ nhắc 1 lần cho mỗi mốc (trước 5 ngày, trước 3 ngày, hôm nay, quá hạn).
            </div>
          </div>
          <input
            type="time"
            value={settings.reminderTime}
            onChange={(e) => onUpdateSettings({ reminderTime: e.target.value })}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200"
          />
        </div>

        <button
          type="button"
          onClick={handleTestNotification}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
        >
          <Bell className="w-3.5 h-3.5" />
          Gửi thử thông báo Windows
        </button>
      </div>

      {/* Backup & Restore */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div className="text-sm font-bold text-slate-900">Sao lưu & Khôi phục dữ liệu</div>
        <p className="text-xs text-slate-500">
          Toàn bộ dữ liệu chấm công và báo cáo được lưu cục bộ trên máy tính của bạn. Nên sao lưu định kỳ ra file JSON.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
          >
            <Download className="w-3.5 h-3.5" />
            Sao lưu ra file JSON
          </button>
          <button
            type="button"
            onClick={handleRestore}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <Upload className="w-3.5 h-3.5" />
            Khôi phục từ file JSON
          </button>
        </div>
      </div>
    </div>
  );
}
