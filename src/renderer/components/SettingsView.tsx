import { useState } from 'react';
import { Bell, Download, Monitor, RotateCcw, Upload } from 'lucide-react';
import type { AppData, AppSettings } from '../../shared/types';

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

        <div>
          <button
            type="button"
            onClick={handleResetWidgetPos}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại vị trí Mini Widget
          </button>
        </div>
      </div>

      {/* Reminder Time */}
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
