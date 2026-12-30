import { contextBridge, ipcRenderer } from 'electron';
import type { AppData, ElectronAPI, NavTab } from '../shared/types';

const api: ElectronAPI = {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data: AppData) => ipcRenderer.invoke('data:save', data),
  exportExcel: (year: number, month: number) => ipcRenderer.invoke('export:excel', year, month),
  exportPdf: (year: number, month: number) => ipcRenderer.invoke('export:pdf', year, month),
  backupJson: () => ipcRenderer.invoke('data:backup'),
  restoreJson: () => ipcRenderer.invoke('data:restore'),
  toggleWidget: (visible?: boolean) => ipcRenderer.invoke('widget:toggle', visible),
  setWidgetAlwaysOnTop: (alwaysOnTop: boolean) =>
    ipcRenderer.invoke('widget:setAlwaysOnTop', alwaysOnTop),
  resetWidgetPosition: () => ipcRenderer.invoke('widget:resetPosition'),
  resizeWidget: (width: number, height: number, anchorBottom?: boolean) =>
    ipcRenderer.invoke('widget:resize', width, height, anchorBottom),
  getWeather: (cityId?: string, customLocation?: AppData['settings']['weatherCustomLocation'], forceRefresh?: boolean) =>
    ipcRenderer.invoke('weather:get', cityId, customLocation, forceRefresh),
  searchLocations: (query: string) => ipcRenderer.invoke('weather:search', query),
  openMainWindow: (tab?: NavTab) => ipcRenderer.invoke('app:openMain', tab),
  setAutoLaunch: (enabled: boolean) => ipcRenderer.invoke('app:setAutoLaunch', enabled),
  sendTestNotification: () => ipcRenderer.invoke('notify:test'),
  onDataUpdated: (callback: (data: AppData) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, updated: AppData) => callback(updated);
    ipcRenderer.on('data:updated', listener);
    return () => ipcRenderer.removeListener('data:updated', listener);
  },
  onNavigate: (callback: (tab: NavTab) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, tab: NavTab) => callback(tab);
    ipcRenderer.on('app:navigate', listener);
    return () => ipcRenderer.removeListener('app:navigate', listener);
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);
