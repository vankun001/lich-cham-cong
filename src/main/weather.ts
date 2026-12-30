import type { WeatherIconKind, WeatherInfo } from '../shared/types';
import {
  resolveCityCoords,
  VIETNAM_WEATHER_CITIES,
} from '../shared/weatherCities';

export { VIETNAM_WEATHER_CITIES, resolveCityCoords };

export function mapWmoCodeToVietnamese(code: number): {
  label: string;
  icon: WeatherIconKind;
} {
  if (code === 0) return { label: 'Trời quang', icon: 'sun' };
  if (code === 1 || code === 2) return { label: 'Có mây', icon: 'cloud-sun' };
  if (code === 3) return { label: 'Nhiều mây', icon: 'cloud' };
  if (code === 45 || code === 48) return { label: 'Sương mù', icon: 'fog' };
  if ((code >= 51 && code <= 57) || code === 61 || code === 80) {
    return { label: 'Mưa nhẹ', icon: 'rain' };
  }
  if ((code >= 63 && code <= 67) || code === 81 || code === 82) {
    return { label: 'Mưa rào', icon: 'rain' };
  }
  if (code >= 95 && code <= 99) return { label: 'Có giông', icon: 'storm' };
  return { label: 'Có mây', icon: 'cloud' };
}

interface GeoCoords {
  city: string;
  latitude: number;
  longitude: number;
}

const DEFAULT_COORDS: GeoCoords = {
  city: 'Hà Nội',
  latitude: 21.0285,
  longitude: 105.8542,
};

const weatherCache = new Map<string, { data: WeatherInfo; fetchedAt: number }>();
const CACHE_TTL_MS = 20 * 60 * 1000;

async function fetchJsonWithTimeout(url: string, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function detectLocation(): Promise<GeoCoords> {
  try {
    const raw = (await fetchJsonWithTimeout('https://ipapi.co/json/', 3500)) as Record<
      string,
      unknown
    >;
    if (
      typeof raw.latitude === 'number' &&
      typeof raw.longitude === 'number' &&
      typeof raw.city === 'string' &&
      raw.city.trim()
    ) {
      return {
        city: raw.city.trim(),
        latitude: raw.latitude,
        longitude: raw.longitude,
      };
    }
  } catch {
    // Fallback to Hanoi
  }
  return DEFAULT_COORDS;
}

export async function fetchCurrentWeather(
  cityId = 'ha_noi',
  forceRefresh = false
): Promise<WeatherInfo | null> {
  const cacheKey = cityId || 'auto';
  const cached = weatherCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const selected = resolveCityCoords(cacheKey);
    const loc: GeoCoords = selected
      ? { city: selected.city, latitude: selected.latitude, longitude: selected.longitude }
      : await detectLocation();

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}` +
      `&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;

    const raw = (await fetchJsonWithTimeout(url, 5000)) as {
      current?: { temperature_2m?: number; weather_code?: number };
      daily?: { temperature_2m_max?: number[]; temperature_2m_min?: number[] };
    };

    const temp = raw.current?.temperature_2m;
    const code = raw.current?.weather_code ?? 2;
    if (typeof temp !== 'number') return cached?.data ?? null;

    const min = raw.daily?.temperature_2m_min?.[0] ?? temp;
    const max = raw.daily?.temperature_2m_max?.[0] ?? temp;
    const mapped = mapWmoCodeToVietnamese(code);

    const info: WeatherInfo = {
      city: loc.city,
      temperature: Math.round(temp),
      tempMin: Math.round(min),
      tempMax: Math.round(max),
      label: mapped.label,
      icon: mapped.icon,
      updatedAt: new Date().toISOString(),
    };

    weatherCache.set(cacheKey, { data: info, fetchedAt: Date.now() });
    return info;
  } catch {
    return cached?.data ?? null;
  }
}
