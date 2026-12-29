// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { mapWmoCodeToVietnamese } from '../src/main/weather';

describe('Weather WMO code Vietnamese mapper', () => {
  it('maps common WMO weather codes to concise Vietnamese labels and icons', () => {
    expect(mapWmoCodeToVietnamese(0)).toEqual({ label: 'Trời quang', icon: 'sun' });
    expect(mapWmoCodeToVietnamese(2)).toEqual({ label: 'Có mây', icon: 'cloud-sun' });
    expect(mapWmoCodeToVietnamese(61)).toEqual({ label: 'Mưa nhẹ', icon: 'rain' });
    expect(mapWmoCodeToVietnamese(95)).toEqual({ label: 'Có giông', icon: 'storm' });
  });
});
