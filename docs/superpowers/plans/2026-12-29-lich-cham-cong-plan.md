# Lịch Chấm Công & Quản Lý Báo Cáo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an offline-first Windows desktop application (Electron + React + TypeScript + Vite) for daily personal attendance tracking (5 specific statuses + monthly Excel/PDF export), report/plan deadline management with 5-day & 3-day Windows notifications, Vietnamese Lunar–Solar calendar, System Tray background mode, and a draggable Mini Widget.

**Architecture:** Electron Main Process manages `MainWindow`, frameless draggable `WidgetWindow` (~300×360px), System Tray, atomic JSON persistence in `%APPDATA%/lich-cham-cong/data.json`, Excel (`.xlsx` via `exceljs`) and A4 PDF (`printToPDF`) exports, and a periodic Windows Toast Notification scheduler. A strict `contextIsolation: true` Preload bridge exposes typed IPC to the React + Vite + Tailwind Renderer, which renders the full app at `#/` and the Mini Widget at `#/widget`. Pure domain logic (Vietnamese Lunar calendar UTC+7, attendance summarization, report recurrence & 5/3-day reminder evaluation) lives in `src/shared/` and is fully unit-tested with Vitest.

**Tech Stack:** Electron, React 18, TypeScript, Vite, Tailwind CSS, Lucide React, ExcelJS, Vitest + React Testing Library.

**Spec:** `C:\Users\Admin\.gemini\antigravity\brain\eb9d5b92-e3f0-425d-89a2-d9d9794937cd\design-spec.md` (copied into `docs/superpowers/specs/2026-12-29-lich-cham-cong-design.md` in Task 1).

## Global Constraints

- Target OS: Windows; PowerShell blocks `.ps1` shims so all npm/npx commands MUST invoke `npm.cmd` / `npx.cmd`.
- Project root: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong`.
- Attendance statuses are strictly 5 values: `unit` (*Làm việc tại đơn vị*), `business_trip` (*Công tác*), `training` (*Tập huấn*), `short_leave` (*Nghỉ tranh thủ*), `annual_leave` (*Nghỉ phép*).
- Vietnamese Lunar Calendar MUST use UTC+7 (Ho Ngoc Duc algorithm), supporting 1900–2100 and leap months.
- Reminders MUST trigger at 5 days before, 3 days before, due day (0), and overdue (< 0) for non-completed reports, at most once per `(reportId, milestone, todayYYYYMMDD)`, and MUST stop immediately once marked `completed`.
- Local persistence MUST use atomic write (temp file + rename) and never require internet access.
- Electron security: `contextIsolation: true`, `nodeIntegration: false`, typed `contextBridge` API only.
- All user-facing copy is natural, accented Vietnamese.

## Review Focus

1. **Corrupt or half-written `data.json` on startup:** If power loss leaves invalid JSON on disk, `loadAppData` must back up the corrupt file (`.corrupt-<timestamp>`) and return clean default `AppData` instead of crashing the app. *(Pinned in Task 3)*
2. **Month-end & lunar-month clamping on recurring reports:** A monthly solar report on day 31 moving into February must clamp to Feb 28/29; a monthly lunar report on day 30 moving into a 29-day lunar month must clamp to day 29 and skip leap months by default. *(Pinned in Task 2)*
3. **Notification burst & duplicate suppression across restarts:** Opening the app multiple times on the same day or having 6 reports hit a reminder milestone simultaneously must not re-fire already-sent milestones and must group/cap bursts to avoid flooding Windows Action Center. *(Pinned in Task 2)*
4. **Timezone drift in day-diff & date keys:** `getDaysRemaining` and attendance keys (`YYYY-MM-DD`) must operate on calendar dates (local midnight), never raw UTC timestamps (`toISOString().slice(0,10)`), so late-night/early-morning UTC+7 usage never shifts a day backward. *(Pinned in Task 1 & Task 2)*
5. **Invalid JSON file imported via Restore:** Restoring a malformed or unrelated JSON file must fail safely with a Vietnamese error message without overwriting existing user data. *(Pinned in Task 3)*

---

## File Structure

- `package.json`, `tsconfig.json`, `tsconfig.electron.json`, `vite.config.ts`, `vitest.config.ts`, `tailwind.config.js`, `postcss.config.js`, `index.html` — build, test, and Electron configuration.
- `src/shared/types.ts` — canonical domain types, constants, and `ElectronAPI` IPC contract.
- `src/shared/lunar.ts` — Ho Ngoc Duc UTC+7 lunar–solar conversion, Can Chi, Vietnamese holidays.
- `src/shared/attendance.ts` — 5-status metadata, full-month row builder, monthly summary counter, workday bulk-fill.
- `src/shared/reports.ts` — local-date day diff, urgency buckets, solar/lunar recurrence calculator, reminder evaluator with burst grouping.
- `src/main/storage.ts` — atomic JSON load/save, corrupt-file recovery, import schema validation.
- `src/main/exporter.ts` — `exceljs` `.xlsx` workbook builder & A4 portrait print HTML builder.
- `src/main/scheduler.ts` — time-window check logic + periodic reminder runner.
- `src/main/tray.ts` — Windows System Tray setup & Vietnamese context menu.
- `src/main/main.ts` — Electron lifecycle, `MainWindow`, `WidgetWindow`, IPC handlers, dialogs, `printToPDF`.
- `src/main/preload.ts` — `contextBridge` implementation of `ElectronAPI`.
- `src/renderer/hooks/useAppData.ts` — state hook syncing with `window.electronAPI` (with browser fallback).
- `src/renderer/components/CalendarView.tsx` — monthly lunar–solar calendar + day detail drawer.
- `src/renderer/components/TodaySidebar.tsx` — today card, 1-click attendance, urgency-grouped reminders.
- `src/renderer/components/AttendanceView.tsx` — monthly 5-status summary cards, inline-editable daily table, Excel/PDF export.
- `src/renderer/components/ReportsView.tsx` — filterable report list + Solar/Lunar Add/Edit modal.
- `src/renderer/components/SettingsView.tsx` — Windows auto-launch, tray, widget, reminder time, backup/restore.
- `src/renderer/components/MiniWidget.tsx` — `#/widget` compact draggable desktop widget.
- `tests/` — Vitest unit & component tests for every module.

---

### Task 1: Project Scaffold, Shared Domain Types & Vietnamese Lunar Calendar Engine

**Files:**
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\package.json`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tsconfig.json`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\vite.config.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\vitest.config.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tailwind.config.js`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\postcss.config.js`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\index.html`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\shared\types.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\shared\lunar.ts`
- Test: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tests\lunar.test.ts`

**Interfaces:**
- Produces (`src/shared/types.ts`):
  - `AttendanceStatus = 'unit' | 'business_trip' | 'training' | 'short_leave' | 'annual_leave'`
  - `AttendanceRecord = { status: AttendanceStatus; note: string; updatedAt: string }`
  - `CalendarType = 'solar' | 'lunar'`
  - `RecurrenceType = 'none' | 'monthly' | 'quarterly' | 'yearly'`
  - `ReportStatus = 'todo' | 'in_progress' | 'completed'`
  - `LunarDate = { day: number; month: number; year: number; isLeap: boolean }`
  - `SolarDate = { day: number; month: number; year: number }`
  - `ReportItem`, `AppSettings`, `AppData`, `DEFAULT_APP_DATA`, `ElectronAPI`
- Produces (`src/shared/lunar.ts`):
  - `formatLocalDateKey(date: Date): string` (`YYYY-MM-DD` using local year/month/day, never UTC)
  - `parseDateKey(key: string): SolarDate`
  - `solarToLunar(year: number, month: number, day: number): LunarDate`
  - `lunarToSolar(lunarYear: number, lunarMonth: number, lunarDay: number, isLeap?: boolean): SolarDate | null`
  - `getDaysInLunarMonth(lunarYear: number, lunarMonth: number, isLeap?: boolean): number`
  - `getCanChiYear(lunarYear: number): string`
  - `getCanChiMonth(lunarYear: number, lunarMonth: number): string`
  - `getCanChiDay(year: number, month: number, day: number): string`
  - `getVietnameseHoliday(solar: SolarDate, lunar: LunarDate): string | null`

- [ ] **Step 1: Initialize project directory, git repo, config files, and install dependencies**
  Create `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong`, run `git init`, copy `design-spec.md` into `docs/superpowers/specs/2026-12-29-lich-cham-cong-design.md`, write `package.json` (deps: `react`, `react-dom`, `lucide-react`, `exceljs`; devDeps: `electron`, `electron-builder`, `vite`, `@vitejs/plugin-react`, `typescript`, `tailwindcss`, `postcss`, `autoprefixer`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@types/react`, `@types/react-dom`, `@types/node`, `concurrently`, `wait-on`), and install via `npm.cmd install`.

- [ ] **Step 2: Create `src/shared/types.ts` with all canonical domain types and `DEFAULT_APP_DATA`**
  Define exact types listed in Interfaces above so all subsequent tasks import from `src/shared/types.ts`.

- [ ] **Step 3: Write failing tests in `tests/lunar.test.ts`**
  Assert:
  - `solarToLunar(2025, 1, 29)` -> `{ day: 1, month: 1, year: 2025, isLeap: false }` (Tết Ất Tỵ)
  - `solarToLunar(2026, 2, 17)` -> `{ day: 1, month: 1, year: 2026, isLeap: false }` (Tết Bính Ngọ)
  - `solarToLunar(2025, 7, 25)` -> `{ day: 1, month: 6, year: 2025, isLeap: true }` (Mùng 1 tháng 6 nhuận 2025)
  - `lunarToSolar(2026, 1, 1, false)` -> `{ day: 17, month: 2, year: 2026 }`
  - `getCanChiYear(2025)` -> `'Ất Tỵ'`; `getCanChiYear(2026)` -> `'Bính Ngọ'`
  - `getVietnameseHoliday({ year: 2026, month: 2, day: 17 }, { year: 2026, month: 1, day: 1, isLeap: false })` -> `'Tết Nguyên Đán'`
  - `getVietnameseHoliday({ year: 2026, month: 4, day: 26 }, { year: 2026, month: 3, day: 10, isLeap: false })` -> `'Giỗ Tổ Hùng Vương'`
  - `formatLocalDateKey(new Date(2026, 11, 29, 0, 15, 0))` -> `'2026-12-29'` (even at 00:15 local UTC+7, never `'2026-12-28'`)
  - `getDaysInLunarMonth(2026, 1, false)` returns `29` or `30` matching actual next-month boundary.

- [ ] **Step 4: Run `npx.cmd vitest run tests/lunar.test.ts` and verify FAIL**
  Expected: FAIL (`src/shared/lunar.ts` not found).

- [ ] **Step 5: Implement `src/shared/lunar.ts` using Ho Ngoc Duc's astronomical algorithm (UTC+7)**
  Implement Julian Day Number conversion, New Moon (`getNewMoonDay`), Sun Longitude (`getSunLongitude`), Lunar Month 11 (`getLunarMonth11`), Leap Month Offset (`getLeapMonthOffset`), `solarToLunar`, `lunarToSolar`, `getDaysInLunarMonth`, Can Chi helpers, and Vietnamese solar/lunar holiday lookup.

- [ ] **Step 6: Run `npx.cmd vitest run tests/lunar.test.ts` and verify PASS**
  Expected: All tests PASS.

- [ ] **Step 7: Commit**
  `git add . && git commit -m "feat: scaffold project, shared types, and Vietnamese lunar calendar engine"`

---

### Task 2: Attendance Domain Logic, Report Recurrence & 5-Day / 3-Day Reminder Engine

**Files:**
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\shared\attendance.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\shared\reports.ts`
- Test: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tests\attendance.test.ts`
- Test: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tests\reports.test.ts`

**Interfaces:**
- Consumes: `src/shared/types.ts`, `src/shared/lunar.ts` (`solarToLunar`, `lunarToSolar`, `getDaysInLunarMonth`, `parseDateKey`, `formatLocalDateKey`).
- Produces (`src/shared/attendance.ts`):
  - `ATTENDANCE_STATUS_LIST: ReadonlyArray<{ value: AttendanceStatus; label: string; shortLabel: string; colorClass: string; hexColor: string }>`
  - `getAttendanceStatusMeta(status: AttendanceStatus)`
  - `getMonthAttendanceRows(year: number, month: number, attendance: Record<string, AttendanceRecord>): AttendanceMonthRow[]`
  - `summarizeMonthAttendance(year: number, month: number, attendance: Record<string, AttendanceRecord>): AttendanceSummary` (counts per each of the 5 statuses + `totalMarkedDays` + `totalDaysInMonth`)
  - `fillWorkdaysAsUnit(year: number, month: number, attendance: Record<string, AttendanceRecord>, nowIso: string): Record<string, AttendanceRecord>` (fills Mon–Fri unmarked days only, never overwrites existing entries)
- Produces (`src/shared/reports.ts`):
  - `getDaysRemaining(dueDateSolar: string, todaySolar: string): number`
  - `getReminderBucket(report: ReportItem, todaySolar: string): 'completed' | 'overdue' | 'today' | 'urgent_3' | 'warning_5' | 'upcoming'`
  - `computeNextOccurrence(report: ReportItem): { dueDateSolar: string; dueDateLunar: LunarDate | null } | null`
  - `evaluateDueNotifications(reports: ReportItem[], notificationLog: Record<string, boolean>, todaySolar: string): { items: NotificationPayload[]; logKeysToMark: string[] }` (groups if > 3 notifications into 3 individual + 1 summary notification)

- [ ] **Step 1: Write failing tests in `tests/attendance.test.ts` and `tests/reports.test.ts`**
  - `attendance.test.ts`:
    - Verifies `ATTENDANCE_STATUS_LIST` has exactly 5 items matching the Vietnamese labels (`Làm việc tại đơn vị`, `Công tác`, `Tập huấn`, `Nghỉ tranh thủ`, `Nghỉ phép`).
    - Verifies `getMonthAttendanceRows(2026, 2, ...)` produces 28 rows with weekday and lunar date strings.
    - Verifies `summarizeMonthAttendance` accurately counts each of the 5 statuses and `totalMarkedDays`.
    - Verifies `fillWorkdaysAsUnit` marks only Mon–Fri unmarked days as `unit` and preserves existing `business_trip` / `annual_leave` entries.
  - `reports.test.ts`:
    - `getDaysRemaining('2026-12-31', '2026-12-26')` === `5`; `'2026-12-28'` -> `3`; `'2026-12-31'` -> `0`; `'2027-01-02'` -> `-2`.
    - `getReminderBucket` maps `<0 -> 'overdue'`, `0 -> 'today'`, `1..3 -> 'urgent_3'`, `4..5 -> 'warning_5'`, `>5 -> 'upcoming'`, and `status === 'completed' -> 'completed'`.
    - `computeNextOccurrence`:
      - Solar monthly on `2026-01-31` -> `2026-02-28` (clamped).
      - Solar quarterly on `2026-01-31` -> `2026-04-30` (clamped).
      - Lunar monthly on day `30` moving into a 29-day lunar month -> clamps to day `29` and skips leap month.
      - Recurrence `'none'` -> returns `null`.
    - `evaluateDueNotifications`:
      - Fires for `daysRemaining === 5`, `3`, `0`, and `< 0` when enabled in `remindDays`.
      - Skips `completed` reports and skips any `(reportId, milestone, today)` already present in `notificationLog`.
      - When 5 reports trigger simultaneously, returns at most 4 payloads (3 specific + 1 grouped summary) and marks all 5 log keys.

- [ ] **Step 2: Run `npx.cmd vitest run tests/attendance.test.ts tests/reports.test.ts` and verify FAIL**

- [ ] **Step 3: Implement `src/shared/attendance.ts` and `src/shared/reports.ts`**

- [ ] **Step 4: Run `npx.cmd vitest run tests/attendance.test.ts tests/reports.test.ts` and verify PASS**

- [ ] **Step 5: Commit**
  `git add src/shared/attendance.ts src/shared/reports.ts tests/attendance.test.ts tests/reports.test.ts && git commit -m "feat: add 5-status attendance logic and 5/3-day report reminder engine"`

---

### Task 3: Atomic Local Storage & Excel (`.xlsx`) / PDF HTML Exporters

**Files:**
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\main\storage.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\main\exporter.ts`
- Test: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tests\storage.test.ts`
- Test: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tests\exporter.test.ts`

**Interfaces:**
- Consumes: `src/shared/types.ts`, `src/shared/attendance.ts` (`getMonthAttendanceRows`, `summarizeMonthAttendance`, `ATTENDANCE_STATUS_LIST`).
- Produces (`src/main/storage.ts`):
  - `loadAppData(filePath: string): AppData`
  - `saveAppDataAtomic(filePath: string, data: AppData): void`
  - `validateImportedData(raw: unknown): AppData` (throws descriptive Vietnamese `Error` on invalid shape)
- Produces (`src/main/exporter.ts`):
  - `buildAttendanceWorkbookBuffer(year: number, month: number, attendance: Record<string, AttendanceRecord>): Promise<Buffer>`
  - `buildAttendancePrintHtml(year: number, month: number, attendance: Record<string, AttendanceRecord>): string`

- [ ] **Step 1: Write failing tests in `tests/storage.test.ts` and `tests/exporter.test.ts`**
  - `storage.test.ts` (using OS temp dir):
    - `loadAppData` returns `DEFAULT_APP_DATA` when file does not exist.
    - `saveAppDataAtomic` writes valid JSON cleanly via temp+rename and `loadAppData` reads it back identically.
    - Corrupt JSON on disk -> `loadAppData` backs up to `.corrupt-*` and returns `DEFAULT_APP_DATA` without throwing.
    - `validateImportedData` rejects invalid objects/missing fields with Vietnamese error, accepts valid `AppData` and normalizes missing optional settings.
  - `exporter.test.ts`:
    - `buildAttendanceWorkbookBuffer(2026, 12, sampleAttendance)` produces a valid `.xlsx` Buffer readable back with `new ExcelJS.Workbook().xlsx.load(buffer)`.
    - Asserts title row contains `BẢNG CHẤM CÔNG THÁNG 12/2026`, header row has `STT`, `Ngày dương`, `Thứ`, `Ngày âm`, `Trạng thái`, `Ghi chú`, all 31 days appear, and summary block contains exact counts for all 5 statuses.
    - `buildAttendancePrintHtml(2026, 12, sampleAttendance)` returns self-contained HTML containing Vietnamese title, all 31 day rows, and summary table.

- [ ] **Step 2: Run `npx.cmd vitest run tests/storage.test.ts tests/exporter.test.ts` and verify FAIL**

- [ ] **Step 3: Implement `src/main/storage.ts` and `src/main/exporter.ts`**

- [ ] **Step 4: Run `npx.cmd vitest run tests/storage.test.ts tests/exporter.test.ts` and verify PASS**

- [ ] **Step 5: Commit**
  `git add src/main/storage.ts src/main/exporter.ts tests/storage.test.ts tests/exporter.test.ts && git commit -m "feat: add atomic JSON storage and Excel/PDF attendance exporters"`

---

### Task 4: Electron Main Process, Preload IPC, System Tray, Reminder Scheduler & Mini Widget Window

**Files:**
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tsconfig.electron.json`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\main\scheduler.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\main\tray.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\main\preload.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\main\main.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\assets\icon.png` (generated crisp app/tray PNG icon via small Node script or embedded data)
- Test: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tests\scheduler.test.ts`

**Interfaces:**
- Consumes: `src/shared/types.ts`, `src/shared/lunar.ts`, `src/shared/reports.ts`, `src/main/storage.ts`, `src/main/exporter.ts`.
- Produces (`src/main/scheduler.ts`):
  - `isPastReminderTime(now: Date, reminderTimeHHMM: string): boolean`
  - `runReminderCycle(data: AppData, now: Date, sendNotification: (title: string, body: string) => void): { changed: boolean; updatedLog: Record<string, boolean>; sentCount: number }`
- Produces (`src/main/preload.ts`):
  - Exposes `window.electronAPI: ElectronAPI` via `contextBridge.exposeInMainWorld`.

- [ ] **Step 1: Write failing tests in `tests/scheduler.test.ts`**
  - `isPastReminderTime` returns `false` at `08:15` for `'08:30'`, `true` at `08:30` and `10:00`.
  - `runReminderCycle` does not fire before `reminderTime`, fires once when at/after `reminderTime` for a 3-day-due report, updates `notificationLog`, and does not fire again on a second call the same day.

- [ ] **Step 2: Run `npx.cmd vitest run tests/scheduler.test.ts` and verify FAIL**

- [ ] **Step 3: Implement `src/main/scheduler.ts`, `src/main/tray.ts`, `src/main/preload.ts`, `src/main/main.ts`, `tsconfig.electron.json`, and app icon**
  - `main.ts`: single-instance lock (`app.requestSingleInstanceLock`), `MainWindow` (1180×760, close-to-tray when `minimizeToTray` is true), `WidgetWindow` (310×380, frameless, transparent/rounded, saves position on `moved`, supports `alwaysOnTop`), System Tray with Vietnamese menu (*Mở ứng dụng*, *Hiện/Ẩn Mini Widget*, *Chấm công nhanh: Làm việc tại đơn vị*, *Thoát*), all IPC handlers (`data:load`, `data:save`, `export:excel`, `export:pdf`, `data:backup`, `data:restore`, `widget:toggle`, `widget:setAlwaysOnTop`, `widget:resetPosition`, `app:openMain`, `app:setAutoLaunch`, `notify:test`), broadcasts `data:updated` whenever either window or Tray mutates data, and runs `runReminderCycle` on startup + every 30 minutes.

- [ ] **Step 4: Run `npx.cmd vitest run tests/scheduler.test.ts` and `npx.cmd tsc -p tsconfig.electron.json --noEmit` and verify PASS**

- [ ] **Step 5: Commit**
  `git add tsconfig.electron.json src/main assets tests/scheduler.test.ts && git commit -m "feat: add Electron main process, tray, widget window, IPC preload, and reminder scheduler"`

---

### Task 5: Renderer UI — App Shell, Lunar–Solar Calendar & Today / Reminder Sidebar

**Files:**
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\index.css`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\hooks\useAppData.ts`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\components\CalendarView.tsx`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\components\TodaySidebar.tsx`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\App.tsx`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\main.tsx`
- Test: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tests\ui-calendar.test.tsx`

**Interfaces:**
- Consumes: `src/shared/types.ts`, `src/shared/lunar.ts`, `src/shared/attendance.ts`, `src/shared/reports.ts`.
- Produces (`src/renderer/hooks/useAppData.ts`):
  - `useAppData()` returning `{ data, loading, markAttendance, clearAttendance, upsertReport, deleteReport, toggleReportComplete, updateSettings, replaceAllData }`

- [ ] **Step 1: Write failing component tests in `tests/ui-calendar.test.tsx`**
  - Renders `CalendarView` for December 2026: asserts solar dates, lunar dates, and Vietnamese weekday headers (`T2`–`CN`) appear; clicking a day opens the day detail panel allowing selecting any of the 5 attendance statuses.
  - Renders `TodaySidebar`: asserts today's lunar date + Can Chi appear, clicking *Làm việc tại đơn vị* invokes `onMarkAttendance` with `'unit'`, and reports due in 3 days & 5 days appear in their respective urgency sections.

- [ ] **Step 2: Run `npx.cmd vitest run tests/ui-calendar.test.tsx` and verify FAIL**

- [ ] **Step 3: Implement `index.css`, `useAppData.ts`, `CalendarView.tsx`, `TodaySidebar.tsx`, `App.tsx`, `main.tsx`**
  - Clean, calm Vietnamese desktop UI (warm slate/indigo palette, clear contrast, crisp typography supporting Vietnamese diacritics, distinct color pills for the 5 attendance statuses and red/amber urgency badges for ≤ 3 days and 4–5 days).

- [ ] **Step 4: Run `npx.cmd vitest run tests/ui-calendar.test.tsx` and verify PASS**

- [ ] **Step 5: Commit**
  `git add src/renderer tests/ui-calendar.test.tsx && git commit -m "feat: build app shell, lunar-solar calendar, and today reminder sidebar"`

---

### Task 6: Renderer UI — Daily Attendance Export View, Report Manager, Settings & Mini Widget

**Files:**
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\components\AttendanceView.tsx`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\components\ReportsView.tsx`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\components\SettingsView.tsx`
- Create: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\components\MiniWidget.tsx`
- Modify: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\src\renderer\App.tsx` (wire all 4 views + `#/widget` route)
- Test: `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong\tests\ui-views.test.tsx`

**Interfaces:**
- Consumes: `src/shared/types.ts`, `src/shared/lunar.ts`, `src/shared/attendance.ts`, `src/shared/reports.ts`, `src/renderer/hooks/useAppData.ts`.

- [ ] **Step 1: Write failing component tests in `tests/ui-views.test.tsx`**
  - `AttendanceView`: displays all 5 status summary cards with accurate counts, renders every day of the selected month with lunar date, updates status inline, and calls `electronAPI.exportExcel` / `electronAPI.exportPdf` on button click.
  - `ReportsView`: filters by `Cần chú ý (≤ 5 ngày)`, opens Add modal, switches due date to `Âm lịch` (shows solar preview), submits new report with `[5, 3, 0]` reminders, and triggers next-occurrence creation when marking a recurring report `Đã nộp`.
  - `MiniWidget`: displays today's solar & lunar date, quick-attendance button, and up to 5 upcoming/overdue reports.

- [ ] **Step 2: Run `npx.cmd vitest run tests/ui-views.test.tsx` and verify FAIL**

- [ ] **Step 3: Implement `AttendanceView.tsx`, `ReportsView.tsx`, `SettingsView.tsx`, `MiniWidget.tsx`, and wire into `App.tsx`**

- [ ] **Step 4: Run full test suite & full production build**
  - Run `npx.cmd vitest run` -> Expected: ALL tests PASS.
  - Run `npm.cmd run build` (compiles Vite renderer + Electron main TypeScript) -> Expected: exits 0 with zero errors.

- [ ] **Step 5: Commit**
  `git add src/renderer tests/ui-views.test.tsx && git commit -m "feat: add attendance table/export view, report manager, settings, and mini widget"`
