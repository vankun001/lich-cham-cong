// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  loadAppData,
  saveAppDataAtomic,
  validateImportedData,
} from '../src/main/storage';
import { DEFAULT_APP_DATA, type AppData } from '../src/shared/types';

describe('Atomic local JSON storage', () => {
  let tmpDir: string;
  let dataFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lich-cham-cong-test-'));
    dataFile = path.join(tmpDir, 'data.json');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns DEFAULT_APP_DATA when file does not exist', () => {
    const loaded = loadAppData(dataFile);
    expect(loaded).toEqual(DEFAULT_APP_DATA);
  });

  it('saves atomically and loads back identically', () => {
    const sample: AppData = {
      ...DEFAULT_APP_DATA,
      attendance: {
        '2026-12-29': {
          status: 'unit',
          note: 'Làm việc tại đơn vị',
          updatedAt: '2026-12-29T08:00:00+07:00',
        },
      },
    };
    saveAppDataAtomic(dataFile, sample);
    expect(fs.existsSync(dataFile)).toBe(true);
    expect(fs.existsSync(`${dataFile}.tmp`)).toBe(false);
    expect(loadAppData(dataFile)).toEqual(sample);
  });

  it('recovers gracefully from corrupt JSON by backing up the corrupt file', () => {
    fs.writeFileSync(dataFile, '{corrupt json!!!', 'utf-8');
    const loaded = loadAppData(dataFile);
    expect(loaded).toEqual(DEFAULT_APP_DATA);
    const files = fs.readdirSync(tmpDir);
    expect(files.some((f) => f.startsWith('data.json.corrupt-'))).toBe(true);
  });

  it('validates imported data and rejects malformed JSON shapes', () => {
    expect(() => validateImportedData(null)).toThrow(/không hợp lệ/i);
    expect(() => validateImportedData({ foo: 'bar' })).toThrow(/không hợp lệ/i);

    const valid = validateImportedData({
      version: 1,
      attendance: {
        '2026-12-29': { status: 'business_trip', note: 'Đi công tác', updatedAt: '2026-12-29' },
      },
      reports: [],
      settings: { reminderTime: '09:00' },
    });
    expect(valid.settings.reminderTime).toBe('09:00');
    expect(valid.settings.minimizeToTray).toBe(true); // defaulted
    expect(valid.attendance['2026-12-29'].status).toBe('business_trip');
  });

  it('rejects out-of-range reminderTime and invalid dueDateSolar/dueDateLunar entries', () => {
    const cleaned = validateImportedData({
      version: 1,
      attendance: {},
      reports: [
        {
          id: 'bad-date',
          title: 'Bad',
          dueDateSolar: 'not-a-date',
        },
        {
          id: 'good-lunar',
          title: 'Good',
          calendarType: 'lunar',
          dueDateSolar: '2025-07-25',
          dueDateLunar: { year: 2025, month: 6, day: 1, isLeap: true },
        },
      ],
      settings: { reminderTime: '25:70' },
    });
    expect(cleaned.settings.reminderTime).toBe('08:30');
    expect(cleaned.reports).toHaveLength(1);
    expect(cleaned.reports[0].id).toBe('good-lunar');
    expect(cleaned.reports[0].dueDateLunar).toEqual({
      year: 2025,
      month: 6,
      day: 1,
      isLeap: true,
    });
  });
});
