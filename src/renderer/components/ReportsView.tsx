import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Edit3,
  Plus,
  Repeat,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CalendarType,
  RecurrenceType,
  ReportItem,
  ReportStatus,
} from '../../shared/types';
import {
  formatLunarShort,
  formatSolarDateKey,
  lunarToSolar,
  parseDateKey,
  solarToLunar,
} from '../../shared/lunar';
import {
  formatCountdownLabel,
  getDaysRemaining,
  getReminderBucket,
} from '../../shared/reports';

interface ReportsViewProps {
  todayKey: string;
  reports: ReportItem[];
  initialAddDate?: string | null;
  onClearInitialAddDate?: () => void;
  onUpsertReport: (report: ReportItem) => void;
  onDeleteReport: (reportId: string) => void;
  onToggleComplete: (reportId: string) => void;
}

type FilterMode = 'all' | 'urgent' | 'todo' | 'in_progress' | 'completed';

const RECURRENCE_LABELS: Record<RecurrenceType, string> = {
  none: 'Một lần',
  monthly: 'Hàng tháng',
  quarterly: 'Hàng quý',
  yearly: 'Hàng năm',
};

export function ReportsView({
  todayKey,
  reports,
  initialAddDate,
  onClearInitialAddDate,
  onUpsertReport,
  onDeleteReport,
  onToggleComplete,
}: ReportsViewProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(Boolean(initialAddDate));
  const [editingId, setEditingId] = useState<string | null>(null);

  const todaySolar = parseDateKey(todayKey);
  const todayLunar = solarToLunar(todaySolar.year, todaySolar.month, todaySolar.day);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [calendarType, setCalendarType] = useState<CalendarType>('solar');
  const [dueDateSolar, setDueDateSolar] = useState(initialAddDate || todayKey);
  const [lunarDay, setLunarDay] = useState(todayLunar.day);
  const [lunarMonth, setLunarMonth] = useState(todayLunar.month);
  const [lunarYear, setLunarYear] = useState(todayLunar.year);
  const [lunarIsLeap, setLunarIsLeap] = useState(todayLunar.isLeap);
  const [recurrence, setRecurrence] = useState<RecurrenceType>('none');
  const [status, setStatus] = useState<ReportStatus>('todo');
  const [remind5, setRemind5] = useState(true);
  const [remind3, setRemind3] = useState(true);
  const [remind0, setRemind0] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const openCreateModal = (prefillSolar?: string) => {
    const baseKey = prefillSolar || todayKey;
    const baseSolar = parseDateKey(baseKey);
    const baseLunar = solarToLunar(baseSolar.year, baseSolar.month, baseSolar.day);
    setEditingId(null);
    setTitle('');
    setDescription('');
    setCalendarType('solar');
    setDueDateSolar(baseKey);
    setLunarDay(baseLunar.day);
    setLunarMonth(baseLunar.month);
    setLunarYear(baseLunar.year);
    setLunarIsLeap(baseLunar.isLeap);
    setRecurrence('none');
    setStatus('todo');
    setRemind5(true);
    setRemind3(true);
    setRemind0(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (r: ReportItem) => {
    const s = parseDateKey(r.dueDateSolar);
    const l = r.dueDateLunar ?? solarToLunar(s.year, s.month, s.day);
    setEditingId(r.id);
    setTitle(r.title);
    setDescription(r.description);
    setCalendarType(r.calendarType);
    setDueDateSolar(r.dueDateSolar);
    setLunarDay(l.day);
    setLunarMonth(l.month);
    setLunarYear(l.year);
    setLunarIsLeap(l.isLeap);
    setRecurrence(r.recurrence);
    setStatus(r.status);
    setRemind5(r.remindDays.includes(5));
    setRemind3(r.remindDays.includes(3));
    setRemind0(r.remindDays.includes(0));
    setFormError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    onClearInitialAddDate?.();
  };

  const convertedSolarPreview = useMemo(() => {
    if (calendarType !== 'lunar') return null;
    return lunarToSolar(lunarYear, lunarMonth, lunarDay, lunarIsLeap);
  }, [calendarType, lunarYear, lunarMonth, lunarDay, lunarIsLeap]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Vui lòng nhập tiêu đề báo cáo hoặc kế hoạch.');
      return;
    }

    let finalSolar = dueDateSolar;
    let finalLunar = null;
    if (calendarType === 'solar') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDateSolar)) {
        setFormError('Vui lòng chọn ngày hạn nộp hợp lệ.');
        return;
      }
    } else {
      const converted = lunarToSolar(lunarYear, lunarMonth, lunarDay, lunarIsLeap);
      if (!converted) {
        setFormError('Ngày âm lịch không tồn tại trong tháng/năm đã chọn.');
        return;
      }
      finalSolar = formatSolarDateKey(converted);
      finalLunar = { year: lunarYear, month: lunarMonth, day: lunarDay, isLeap: lunarIsLeap };
    }

    const remindDays: number[] = [];
    if (remind5) remindDays.push(5);
    if (remind3) remindDays.push(3);
    if (remind0) remindDays.push(0);

    const nowIso = new Date().toISOString();
    const existing = editingId ? reports.find((r) => r.id === editingId) : null;

    const item: ReportItem = {
      id: editingId ?? `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      description: description.trim(),
      calendarType,
      dueDateSolar: finalSolar,
      dueDateLunar: finalLunar,
      recurrence,
      remindDays,
      status,
      completedAt: status === 'completed' ? existing?.completedAt ?? nowIso : null,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    onUpsertReport(item);
    closeModal();
  };

  const filteredReports = useMemo(() => {
    return reports
      .filter((r) => {
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          if (
            !r.title.toLowerCase().includes(q) &&
            !r.description.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        if (filter === 'urgent') {
          return r.status !== 'completed' && getDaysRemaining(r.dueDateSolar, todayKey) <= 5;
        }
        if (filter === 'todo') return r.status === 'todo';
        if (filter === 'in_progress') return r.status === 'in_progress';
        if (filter === 'completed') return r.status === 'completed';
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (a.status !== 'completed' && b.status === 'completed') return -1;
        return a.dueDateSolar.localeCompare(b.dueDateSolar);
      });
  }, [reports, filter, search, todayKey]);

  const filterTabs: Array<{ id: FilterMode; label: string }> = [
    { id: 'all', label: 'Tất cả' },
    { id: 'urgent', label: 'Cần chú ý (≤ 5 ngày)' },
    { id: 'todo', label: 'Chưa làm' },
    { id: 'in_progress', label: 'Đang làm' },
    { id: 'completed', label: 'Đã nộp' },
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                filter === t.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm báo cáo..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" />
            Thêm báo cáo
          </button>
        </div>
      </div>

      {/* Report List */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
        {filteredReports.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            Chưa có báo cáo / kế hoạch nào trong mục này. Bấm <strong>Thêm báo cáo</strong> để tạo mới.
          </div>
        ) : (
          filteredReports.map((r) => {
            const bucket = getReminderBucket(r, todayKey);
            const solarObj = parseDateKey(r.dueDateSolar);
            const lunarObj = r.dueDateLunar ?? solarToLunar(solarObj.year, solarObj.month, solarObj.day);
            const badgeStyle =
              bucket === 'completed'
                ? 'bg-emerald-100 text-emerald-700'
                : bucket === 'overdue' || bucket === 'today' || bucket === 'urgent_3'
                ? 'bg-rose-100 text-rose-700'
                : bucket === 'warning_5'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-slate-100 text-slate-600';

            return (
              <div
                key={r.id}
                className="p-4 flex flex-wrap items-start justify-between gap-3 hover:bg-slate-50/70"
              >
                <div className="flex items-start gap-3 flex-1 min-w-[240px]">
                  <button
                    type="button"
                    aria-label={r.status === 'completed' ? 'Mở lại báo cáo' : 'Đánh dấu đã nộp'}
                    onClick={() => onToggleComplete(r.id)}
                    className="mt-0.5 text-slate-400 hover:text-emerald-600 transition-colors"
                  >
                    {r.status === 'completed' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-bold ${
                          r.status === 'completed'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {r.title}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${badgeStyle}`}>
                        {formatCountdownLabel(r, todayKey)}
                      </span>
                      {r.recurrence !== 'none' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700">
                          <Repeat className="w-3 h-3" />
                          {RECURRENCE_LABELS[r.recurrence]}
                        </span>
                      )}
                    </div>

                    {r.description && (
                      <p className="text-xs text-slate-500 mt-1">{r.description}</p>
                    )}

                    <div className="text-[11px] text-slate-500 mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                      <span>
                        Hạn dương: <strong>{r.dueDateSolar}</strong>
                      </span>
                      <span>
                        Âm lịch: <strong>{formatLunarShort(lunarObj)}/{lunarObj.year}</strong>
                        {r.calendarType === 'lunar' ? ' (theo lịch âm)' : ''}
                      </span>
                      <span>
                        Nhắc trước:{' '}
                        {r.remindDays.length > 0
                          ? r.remindDays.map((d) => (d === 0 ? 'Đúng hạn' : `${d} ngày`)).join(', ')
                          : 'Tắt'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Sửa báo cáo"
                    onClick={() => openEditModal(r)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Xóa báo cáo"
                    onClick={() => onDeleteReport(r.id)}
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-100 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingId ? 'Chỉnh sửa báo cáo / kế hoạch' : 'Thêm báo cáo / kế hoạch mới'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-3.5 text-xs">
              {formError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="rep-title" className="block font-semibold text-slate-700 mb-1">
                  Tiêu đề báo cáo *
                </label>
                <input
                  id="rep-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Báo cáo tổng kết tháng..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label htmlFor="rep-desc" className="block font-semibold text-slate-700 mb-1">
                  Ghi chú / Nội dung chi tiết
                </label>
                <textarea
                  id="rep-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Nơi nộp, đầu mối liên hệ, biểu mẫu..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Calendar type switcher */}
              <div>
                <span className="block font-semibold text-slate-700 mb-1">Chọn hạn nộp theo:</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCalendarType('solar')}
                    className={`flex-1 py-1.5 rounded-lg font-semibold border ${
                      calendarType === 'solar'
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-700'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    Dương lịch
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarType('lunar')}
                    className={`flex-1 py-1.5 rounded-lg font-semibold border ${
                      calendarType === 'lunar'
                        ? 'bg-indigo-50 border-indigo-500 text-indigo-700'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    Âm lịch
                  </button>
                </div>
              </div>

              {calendarType === 'solar' ? (
                <div>
                  <label htmlFor="rep-solar" className="block font-semibold text-slate-700 mb-1">
                    Ngày hạn (Dương lịch)
                  </label>
                  <input
                    id="rep-solar"
                    type="date"
                    value={dueDateSolar}
                    onChange={(e) => setDueDateSolar(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label htmlFor="rep-lunar-day" className="block font-semibold text-slate-700 mb-1">
                        Ngày âm
                      </label>
                      <input
                        id="rep-lunar-day"
                        type="number"
                        min={1}
                        max={30}
                        value={lunarDay}
                        onChange={(e) => setLunarDay(Number(e.target.value))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                    <div>
                      <label htmlFor="rep-lunar-month" className="block font-semibold text-slate-700 mb-1">
                        Tháng âm
                      </label>
                      <input
                        id="rep-lunar-month"
                        type="number"
                        min={1}
                        max={12}
                        value={lunarMonth}
                        onChange={(e) => setLunarMonth(Number(e.target.value))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                    <div>
                      <label htmlFor="rep-lunar-year" className="block font-semibold text-slate-700 mb-1">
                        Năm âm
                      </label>
                      <input
                        id="rep-lunar-year"
                        type="number"
                        min={1900}
                        max={2100}
                        value={lunarYear}
                        onChange={(e) => setLunarYear(Number(e.target.value))}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                    <input
                      type="checkbox"
                      checked={lunarIsLeap}
                      onChange={(e) => setLunarIsLeap(e.target.checked)}
                    />
                    <span>Tháng nhuận</span>
                  </label>
                  <div className="text-[11px] text-indigo-700 bg-indigo-50 px-3 py-1.5 rounded-lg">
                    {convertedSolarPreview
                      ? `Tương ứng Dương lịch: ${String(convertedSolarPreview.day).padStart(2, '0')}/${String(
                          convertedSolarPreview.month
                        ).padStart(2, '0')}/${convertedSolarPreview.year}`
                      : 'Ngày âm lịch này không tồn tại trong năm đã chọn.'}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rep-recur" className="block font-semibold text-slate-700 mb-1">
                    Chu kỳ lặp lại
                  </label>
                  <select
                    id="rep-recur"
                    value={recurrence}
                    onChange={(e) => setRecurrence(e.target.value as RecurrenceType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="none">Một lần</option>
                    <option value="monthly">Hàng tháng</option>
                    <option value="quarterly">Hàng quý</option>
                    <option value="yearly">Hàng năm</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="rep-status" className="block font-semibold text-slate-700 mb-1">
                    Trạng thái
                  </label>
                  <select
                    id="rep-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ReportStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="todo">Chưa làm</option>
                    <option value="in_progress">Đang làm</option>
                    <option value="completed">Đã nộp</option>
                  </select>
                </div>
              </div>

              <div>
                <span className="block font-semibold text-slate-700 mb-1.5">Mốc nhắc việc tự động:</span>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remind5}
                      onChange={(e) => setRemind5(e.target.checked)}
                    />
                    <span>Trước 5 ngày</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remind3}
                      onChange={(e) => setRemind3(e.target.checked)}
                    />
                    <span>Trước 3 ngày</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={remind0}
                      onChange={(e) => setRemind0(e.target.checked)}
                    />
                    <span>Đúng ngày hạn</span>
                  </label>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white font-semibold hover:bg-indigo-700"
                >
                  Lưu báo cáo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
