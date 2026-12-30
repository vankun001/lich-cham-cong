import type {
  WeatherCustomLocation,
  WeatherIconKind,
  WeatherInfo,
  WeatherLocationCandidate,
} from '../shared/types';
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

export function formatLocationDisplayName(
  name: string,
  admin2?: string,
  admin1?: string
): string {
  const parts: string[] = [];
  for (const p of [name, admin2, admin1]) {
    const trimmed = p?.trim();
    if (trimmed && !parts.includes(trimmed)) {
      parts.push(trimmed);
    }
  }
  return parts.join(', ');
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

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs: number,
  headers?: Record<string, string>
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Search Vietnamese communes, wards, districts, and provinces (xã, phường, huyện, tỉnh).
 * Uses Nominatim OSM (comprehensive VN administrative units) with Open-Meteo geocoding fallback.
 */
export async function searchVietnamLocations(
  query: string
): Promise<WeatherLocationCandidate[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // 1. Nominatim OpenStreetMap (covers virtually all VN xã, phường, thị trấn)
  try {
    const url =
      `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=vn&limit=8&addressdetails=1` +
      `&accept-language=vi&q=${encodeURIComponent(trimmed)}`;
    const list = (await fetchJsonWithTimeout(url, 5000, {
      'User-Agent': 'LichChamCongDesktop/1.0 (personal-desktop-app)',
    })) as Array<{
      place_id?: number;
      name?: string;
      display_name?: string;
      lat?: string;
      lon?: string;
      address?: Record<string, string>;
    }>;

    if (Array.isArray(list) && list.length > 0) {
      return list
        .filter((item) => item.lat && item.lon)
        .map((item, idx) => {
          const addr = item.address ?? {};
          const ward =
            item.name ||
            addr.suburb ||
            addr.quarter ||
            addr.village ||
            addr.town ||
            addr.city_district ||
            trimmed;
          const district = addr.county || addr.city_district || addr.district || addr.town;
          const province = addr.city || addr.state || addr.province;
          const shortDisplay =
            formatLocationDisplayName(ward, district, province) ||
            item.display_name ||
            ward;
          return {
            id: `osm_${item.place_id ?? idx}`,
            name: ward,
            displayName: shortDisplay,
            latitude: Number(item.lat),
            longitude: Number(item.lon),
          };
        });
    }
  } catch {
    // Fallback to Open-Meteo Geocoding
  }

  // 2. Fallback: Open-Meteo Geocoding API
  try {
    const url =
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}` +
      `&count=8&language=vi&countryCode=VN`;
    const raw = (await fetchJsonWithTimeout(url, 5000)) as {
      results?: Array<{
        id?: number;
        name?: string;
        admin1?: string;
        admin2?: string;
        latitude?: number;
        longitude?: number;
      }>;
    };
    if (Array.isArray(raw.results)) {
      return raw.results
        .filter((r) => typeof r.latitude === 'number' && typeof r.longitude === 'number')
        .map((r, idx) => ({
          id: `om_${r.id ?? idx}`,
          name: r.name ?? trimmed,
          displayName: formatLocationDisplayName(r.name ?? trimmed, r.admin2, r.admin1),
          latitude: r.latitude!,
          longitude: r.longitude!,
        }));
    }
  } catch {
    // ignore
  }

  return [];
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
  customLocation: WeatherCustomLocation | null = null,
  forceRefresh = false
): Promise<WeatherInfo | null> {
  const isCustom = cityId === 'custom' && customLocation;
  const cacheKey = isCustom
    ? `custom:${customLocation.latitude.toFixed(4)},${customLocation.longitude.toFixed(4)}`
    : cityId || 'auto';

  const cached = weatherCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    let loc: GeoCoords;
    if (isCustom) {
      loc = {
        city: customLocation.name,
        latitude: customLocation.latitude,
        longitude: customLocation.longitude,
      };
    } else {
      const selected = resolveCityCoords(cityId);
      loc = selected
        ? { city: selected.city, latitude: selected.latitude, longitude: selected.longitude }
        : await detectLocation();
    }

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
