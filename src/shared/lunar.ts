import type { LunarDate, SolarDate } from './types';

const PI = Math.PI;
const VN_TIMEZONE = 7;

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'] as const;
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'] as const;

function INT(d: number): number {
  return Math.floor(d);
}

/**
 * Convert Gregorian calendar date to Julian Day Number.
 */
export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd =
    dd +
    INT((153 * m + 2) / 5) +
    365 * y +
    INT(y / 4) -
    INT(y / 100) +
    INT(y / 400) -
    32045;
  if (jd < 2299161) {
    jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  }
  return jd;
}

/**
 * Convert Julian Day Number back to Gregorian SolarDate.
 */
export function jdToDate(jd: number): SolarDate {
  let a: number;
  let b: number;
  let c: number;
  if (jd > 2299160) {
    a = jd + 32044;
    b = INT((4 * a + 3) / 146097);
    c = a - INT((b * 146097) / 4);
  } else {
    b = 0;
    c = jd + 32082;
  }
  const d = INT((4 * c + 3) / 1461);
  const e = c - INT((1461 * d) / 4);
  const m = INT((5 * e + 2) / 153);
  const day = e - INT((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * INT(m / 10);
  const year = b * 100 + d - 4800 + INT(m / 10);
  return { day, month, year };
}

/**
 * Compute the k-th new moon since Jan 1, 1900 in Julian Day Number (local timezone).
 * Algorithm by Ho Ngoc Duc based on Jean Meeus's Astronomical Algorithms.
 */
function getNewMoonDay(k: number, timeZone: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  const JdNew = Jd1 + C1 - deltat;
  return INT(JdNew + 0.5 + timeZone / 24);
}

/**
 * Compute sun longitude sector (0..11) at midnight of jdn in local timezone.
 */
function getSunLongitude(jdn: number, timeZone: number): number {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = L0 + DL;
  L = L * dr;
  L = L - PI * 2 * INT(L / (PI * 2));
  return INT((L / PI) * 6);
}

/**
 * Find the day that starts the lunar month 11 of the given solar year.
 */
function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

/**
 * Find the index of the leap month following lunar month 11 starting at a11.
 */
function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

/**
 * Format a Date object into local YYYY-MM-DD (never using UTC toISOString).
 */
export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Format a SolarDate into YYYY-MM-DD.
 */
export function formatSolarDateKey(solar: SolarDate): string {
  return `${solar.year}-${String(solar.month).padStart(2, '0')}-${String(solar.day).padStart(2, '0')}`;
}

/**
 * Parse a YYYY-MM-DD key into a SolarDate.
 */
export function parseDateKey(key: string): SolarDate {
  const [y, m, d] = key.split('-').map(Number);
  return { year: y, month: m, day: d };
}

/**
 * Shift a YYYY-MM-DD local date key by deltaDays (-1 = yesterday, +1 = tomorrow).
 */
export function shiftDateKey(key: string, deltaDays: number): string {
  const s = parseDateKey(key);
  const shifted = jdToDate(jdFromDate(s.day, s.month, s.year) + deltaDays);
  return formatSolarDateKey(shifted);
}

/**
 * Convert solar date (year, month, day) to Vietnamese lunar date (UTC+7).
 */
export function solarToLunar(year: number, month: number, day: number): LunarDate {
  const dayNumber = jdFromDate(day, month, year);
  const k = INT((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, VN_TIMEZONE);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, VN_TIMEZONE);
  }
  let a11 = getLunarMonth11(year, VN_TIMEZONE);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = year;
    a11 = getLunarMonth11(year - 1, VN_TIMEZONE);
  } else {
    lunarYear = year + 1;
    b11 = getLunarMonth11(year + 1, VN_TIMEZONE);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = INT((monthStart - a11) / 29);
  let isLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, VN_TIMEZONE);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        isLeap = true;
      }
    }
  }
  if (lunarMonth > 12) {
    lunarMonth = lunarMonth - 12;
  }
  if (lunarMonth >= 11 && diff < 4) {
    lunarYear -= 1;
  }
  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    isLeap,
  };
}

/**
 * Convert Vietnamese lunar date (UTC+7) to solar date.
 * Returns null if the requested lunar date does not exist (e.g. day 30 in a 29-day month,
 * or isLeap=true for a month that is not a leap month).
 */
export function lunarToSolar(
  lunarYear: number,
  lunarMonth: number,
  lunarDay: number,
  isLeap = false
): SolarDate | null {
  if (lunarDay < 1 || lunarDay > 30 || lunarMonth < 1 || lunarMonth > 12) {
    return null;
  }
  let a11: number;
  let b11: number;
  if (lunarMonth < 11) {
    a11 = getLunarMonth11(lunarYear - 1, VN_TIMEZONE);
    b11 = getLunarMonth11(lunarYear, VN_TIMEZONE);
  } else {
    a11 = getLunarMonth11(lunarYear, VN_TIMEZONE);
    b11 = getLunarMonth11(lunarYear + 1, VN_TIMEZONE);
  }
  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let off = lunarMonth - 11;
  if (off < 0) {
    off += 12;
  }
  if (b11 - a11 > 365) {
    const leapOff = getLeapMonthOffset(a11, VN_TIMEZONE);
    let leapMonth = leapOff - 2;
    if (leapMonth < 0) {
      leapMonth += 12;
    }
    if (isLeap && lunarMonth !== leapMonth) {
      return null;
    }
    if (isLeap || off >= leapOff) {
      off += 1;
    }
  } else if (isLeap) {
    return null;
  }

  const monthStart = getNewMoonDay(k + off, VN_TIMEZONE);
  const solar = jdToDate(monthStart + lunarDay - 1);

  // Verify round-trip so invalid day 30 in a 29-day lunar month returns null
  const verify = solarToLunar(solar.year, solar.month, solar.day);
  if (
    verify.year !== lunarYear ||
    verify.month !== lunarMonth ||
    verify.day !== lunarDay ||
    verify.isLeap !== isLeap
  ) {
    return null;
  }
  return solar;
}

/**
 * Return the number of days (29 or 30) in a Vietnamese lunar month.
 */
export function getDaysInLunarMonth(
  lunarYear: number,
  lunarMonth: number,
  isLeap = false
): number {
  return lunarToSolar(lunarYear, lunarMonth, 30, isLeap) !== null ? 30 : 29;
}

export function getCanChiYear(lunarYear: number): string {
  const can = CAN[(lunarYear + 6) % 10];
  const chi = CHI[(lunarYear + 8) % 12];
  return `${can} ${chi}`;
}

export function getCanChiMonth(lunarYear: number, lunarMonth: number): string {
  const can = CAN[(lunarYear * 12 + lunarMonth + 3) % 10];
  const chi = CHI[(lunarMonth + 1) % 12];
  return `${can} ${chi}`;
}

export function getCanChiDay(year: number, month: number, day: number): string {
  const jd = jdFromDate(day, month, year);
  const can = CAN[(jd + 9) % 10];
  const chi = CHI[(jd + 1) % 12];
  return `${can} ${chi}`;
}

export function formatLunarShort(lunar: LunarDate): string {
  const leapSuffix = lunar.isLeap ? ' N' : '';
  if (lunar.day === 1) {
    return `1/${lunar.month}${leapSuffix}`;
  }
  return `${lunar.day}/${lunar.month}${leapSuffix}`;
}

export function formatLunarFull(lunar: LunarDate): string {
  const leapText = lunar.isLeap ? ' (Nhuận)' : '';
  return `Ngày ${lunar.day} tháng ${lunar.month}${leapText} năm ${getCanChiYear(lunar.year)}`;
}

/**
 * Return major Vietnamese solar or lunar holiday name for the given date, or null.
 */
export function getVietnameseHoliday(solar: SolarDate, lunar: LunarDate): string | null {
  if (!lunar.isLeap) {
    if (lunar.month === 1 && lunar.day === 1) return 'Tết Nguyên Đán';
    if (lunar.month === 1 && lunar.day === 2) return 'Mùng 2 Tết';
    if (lunar.month === 1 && lunar.day === 3) return 'Mùng 3 Tết';
    if (lunar.month === 1 && lunar.day === 15) return 'Rằm tháng Giêng';
    if (lunar.month === 3 && lunar.day === 10) return 'Giỗ Tổ Hùng Vương';
    if (lunar.month === 4 && lunar.day === 15) return 'Lễ Phật Đản';
    if (lunar.month === 5 && lunar.day === 5) return 'Tết Đoan Ngọ';
    if (lunar.month === 7 && lunar.day === 15) return 'Lễ Vu Lan';
    if (lunar.month === 8 && lunar.day === 15) return 'Tết Trung Thu';
    if (lunar.month === 12 && lunar.day === 23) return 'Ông Công Ông Táo';
  }

  if (solar.month === 1 && solar.day === 1) return 'Tết Dương Lịch';
  if (solar.month === 4 && solar.day === 30) return 'Ngày Giải phóng miền Nam';
  if (solar.month === 5 && solar.day === 1) return 'Quốc tế Lao động';
  if (solar.month === 9 && solar.day === 2) return 'Quốc Khánh 2/9';

  return null;
}
