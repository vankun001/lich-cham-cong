// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  mapWmoCodeToVietnamese,
  VIETNAM_WEATHER_CITIES,
  resolveCityCoords,
} from '../src/main/weather';

describe('Weather WMO code Vietnamese mapper & Vietnam city list', () => {
  it('maps common WMO weather codes to concise Vietnamese labels and icons', () => {
    expect(mapWmoCodeToVietnamese(0)).toEqual({ label: 'Trời quang', icon: 'sun' });
    expect(mapWmoCodeToVietnamese(2)).toEqual({ label: 'Có mây', icon: 'cloud-sun' });
    expect(mapWmoCodeToVietnamese(61)).toEqual({ label: 'Mưa nhẹ', icon: 'rain' });
    expect(mapWmoCodeToVietnamese(95)).toEqual({ label: 'Có giông', icon: 'storm' });
  });

  it('resolves selectable Vietnam cities accurately and returns null for auto', () => {
    expect(VIETNAM_WEATHER_CITIES.length).toBeGreaterThanOrEqual(15);
    const dn = resolveCityCoords('da_nang');
    expect(dn?.city).toBe('Đà Nẵng');
    expect(dn?.latitude).toBeCloseTo(16.0544, 2);
    expect(resolveCityCoords('auto')).toBeNull();
  });
});
