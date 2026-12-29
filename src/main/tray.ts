import { Menu, Tray, nativeImage } from 'electron';
import type { NavTab } from '../shared/types';

export interface TrayHandlers {
  iconPath: string;
  onOpenMain: (tab?: NavTab) => void;
  onToggleWidget: () => void;
  onQuickCheckInUnit: () => void;
  onQuit: () => void;
}

export function createAppTray(handlers: TrayHandlers): Tray {
  const icon = nativeImage.createFromPath(handlers.iconPath);
  const tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon);
  tray.setToolTip('Lịch Chấm Công & Quản Lý Báo Cáo');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Mở ứng dụng',
      click: () => handlers.onOpenMain('calendar'),
    },
    {
      label: 'Chấm công nhanh hôm nay (Làm việc tại đơn vị)',
      click: () => handlers.onQuickCheckInUnit(),
    },
    {
      label: 'Hiện / Ẩn Mini Widget',
      click: () => handlers.onToggleWidget(),
    },
    { type: 'separator' },
    {
      label: 'Xem Báo cáo & Nhắc việc',
      click: () => handlers.onOpenMain('reports'),
    },
    {
      label: 'Xuất bảng chấm công tháng',
      click: () => handlers.onOpenMain('attendance'),
    },
    { type: 'separator' },
    {
      label: 'Thoát hoàn toàn',
      click: () => handlers.onQuit(),
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => handlers.onOpenMain('calendar'));
  tray.on('double-click', () => handlers.onOpenMain('calendar'));

  return tray;
}
