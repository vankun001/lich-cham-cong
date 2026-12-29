import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_APP_DATA,
  type AppData,
  type AppSettings,
  type AttendanceStatus,
  type ReportItem,
} from '../../shared/types';
import { computeNextOccurrence } from '../../shared/reports';

const LOCAL_STORAGE_KEY = 'lich-cham-cong-data-v1';

function loadBrowserFallback(): AppData {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_DATA;
    return { ...DEFAULT_APP_DATA, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_APP_DATA;
  }
}

export function useAppData() {
  const [data, setData] = useState<AppData>(DEFAULT_APP_DATA);
  const dataRef = useRef<AppData>(DEFAULT_APP_DATA);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const api = window.electronAPI;
    if (api) {
      api.loadData().then((loaded) => {
        if (mounted) {
          dataRef.current = loaded;
          setData(loaded);
          setLoading(false);
        }
      });
      const unsub = api.onDataUpdated((updated) => {
        if (mounted) {
          dataRef.current = updated;
          setData(updated);
        }
      });
      return () => {
        mounted = false;
        unsub();
      };
    } else {
      const fallback = loadBrowserFallback();
      dataRef.current = fallback;
      setData(fallback);
      setLoading(false);
      return () => {
        mounted = false;
      };
    }
  }, []);

  const persist = useCallback((updater: (prev: AppData) => AppData) => {
    const next = updater(dataRef.current);
    dataRef.current = next;
    setData(next);
    if (window.electronAPI) {
      window.electronAPI.saveData(next);
    } else {
      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore quota error
      }
    }
  }, []);

  const markAttendance = useCallback(
    (dateKey: string, status: AttendanceStatus, note?: string) => {
      persist((prev) => ({
        ...prev,
        attendance: {
          ...prev.attendance,
          [dateKey]: {
            status,
            note: note !== undefined ? note : prev.attendance[dateKey]?.note ?? '',
            updatedAt: new Date().toISOString(),
          },
        },
      }));
    },
    [persist]
  );

  const updateAttendanceNote = useCallback(
    (dateKey: string, note: string) => {
      persist((prev) => {
        const existing = prev.attendance[dateKey];
        if (!existing) return prev;
        return {
          ...prev,
          attendance: {
            ...prev.attendance,
            [dateKey]: {
              ...existing,
              note,
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [persist]
  );

  const clearAttendance = useCallback(
    (dateKey: string) => {
      persist((prev) => {
        const nextAtt = { ...prev.attendance };
        delete nextAtt[dateKey];
        return { ...prev, attendance: nextAtt };
      });
    },
    [persist]
  );

  const replaceAttendance = useCallback(
    (attendance: AppData['attendance']) => {
      persist((prev) => ({ ...prev, attendance }));
    },
    [persist]
  );

  const upsertReport = useCallback(
    (report: ReportItem) => {
      persist((prev) => {
        const existing = prev.reports.find((r) => r.id === report.id);
        const reports = existing
          ? prev.reports.map((r) => (r.id === report.id ? report : r))
          : [report, ...prev.reports];

        const transitionedToCompleted =
          report.status === 'completed' && (!existing || existing.status !== 'completed');
        if (transitionedToCompleted && report.recurrence !== 'none') {
          const nextDue = computeNextOccurrence(report);
          if (nextDue) {
            const nowIso = new Date().toISOString();
            const nextReport: ReportItem = {
              ...report,
              id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              dueDateSolar: nextDue.dueDateSolar,
              dueDateLunar: nextDue.dueDateLunar,
              status: 'todo',
              completedAt: null,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            reports.unshift(nextReport);
          }
        }
        return { ...prev, reports };
      });
    },
    [persist]
  );

  const deleteReport = useCallback(
    (reportId: string) => {
      persist((prev) => ({
        ...prev,
        reports: prev.reports.filter((r) => r.id !== reportId),
      }));
    },
    [persist]
  );

  const toggleReportComplete = useCallback(
    (reportId: string) => {
      persist((prev) => {
        const target = prev.reports.find((r) => r.id === reportId);
        if (!target) return prev;
        const nowIso = new Date().toISOString();
        const isCompleting = target.status !== 'completed';
        const updatedReports = prev.reports.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status: (isCompleting ? 'completed' : 'todo') as ReportItem['status'],
                completedAt: isCompleting ? nowIso : null,
                updatedAt: nowIso,
              }
            : r
        );

        // If completing a recurring report, automatically generate the next occurrence
        if (isCompleting && target.recurrence !== 'none') {
          const nextDue = computeNextOccurrence(target);
          if (nextDue) {
            const nextReport: ReportItem = {
              ...target,
              id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              dueDateSolar: nextDue.dueDateSolar,
              dueDateLunar: nextDue.dueDateLunar,
              status: 'todo',
              completedAt: null,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            updatedReports.unshift(nextReport);
          }
        }

        return { ...prev, reports: updatedReports };
      });
    },
    [persist]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      persist((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [persist]
  );

  const replaceAllData = useCallback((nextData: AppData) => {
    dataRef.current = nextData;
    setData(nextData);
  }, []);

  return {
    data,
    loading,
    markAttendance,
    updateAttendanceNote,
    clearAttendance,
    replaceAttendance,
    upsertReport,
    deleteReport,
    toggleReportComplete,
    updateSettings,
    replaceAllData,
  };
}
