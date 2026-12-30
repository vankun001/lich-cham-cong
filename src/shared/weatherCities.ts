export interface VietnamCityOption {
  id: string;
  city: string;
  latitude: number;
  longitude: number;
}

export const VIETNAM_WEATHER_CITIES: ReadonlyArray<VietnamCityOption> = [
  { id: 'ha_noi', city: 'Hà Nội', latitude: 21.0285, longitude: 105.8542 },
  { id: 'tp_hcm', city: 'TP. Hồ Chí Minh', latitude: 10.8231, longitude: 106.6297 },
  { id: 'da_nang', city: 'Đà Nẵng', latitude: 16.0544, longitude: 108.2022 },
  { id: 'hai_phong', city: 'Hải Phòng', latitude: 20.8449, longitude: 106.6881 },
  { id: 'can_tho', city: 'Cần Thơ', latitude: 10.0452, longitude: 105.7469 },
  { id: 'hue', city: 'Huế', latitude: 16.4637, longitude: 107.5909 },
  { id: 'nha_trang', city: 'Nha Trang', latitude: 12.2388, longitude: 109.1967 },
  { id: 'da_lat', city: 'Đà Lạt', latitude: 11.9404, longitude: 108.4583 },
  { id: 'vung_tau', city: 'Vũng Tàu', latitude: 10.346, longitude: 107.0843 },
  { id: 'quy_nhon', city: 'Quy Nhơn', latitude: 13.7829, longitude: 109.2197 },
  { id: 'vinh', city: 'Vinh (Nghệ An)', latitude: 18.6796, longitude: 105.6813 },
  { id: 'thanh_hoa', city: 'Thanh Hóa', latitude: 19.8067, longitude: 105.7852 },
  { id: 'thai_nguyen', city: 'Thái Nguyên', latitude: 21.5672, longitude: 105.8252 },
  { id: 'ha_long', city: 'Hạ Long (Quảng Ninh)', latitude: 20.9599, longitude: 107.0425 },
  { id: 'bac_ninh', city: 'Bắc Ninh', latitude: 21.1861, longitude: 106.0763 },
  { id: 'hai_duong', city: 'Hải Dương', latitude: 20.9373, longitude: 106.3146 },
  { id: 'nam_dinh', city: 'Nam Định', latitude: 20.4388, longitude: 106.1621 },
  { id: 'bien_hoa', city: 'Biên Hòa (Đồng Nai)', latitude: 10.9465, longitude: 106.8235 },
  { id: 'thu_dau_mot', city: 'Bình Dương', latitude: 10.9804, longitude: 106.6519 },
  { id: 'buon_ma_thuot', city: 'Buôn Ma Thuột', latitude: 12.6667, longitude: 108.05 },
  { id: 'pleiku', city: 'Pleiku (Gia Lai)', latitude: 13.9833, longitude: 108.0 },
  { id: 'phu_quoc', city: 'Phú Quốc', latitude: 10.2899, longitude: 103.984 },
  { id: 'lao_cai', city: 'Lào Cai', latitude: 22.4809, longitude: 103.9755 },
  { id: 'son_la', city: 'Sơn La', latitude: 21.3256, longitude: 103.9188 },
  { id: 'ca_mau', city: 'Cà Mau', latitude: 9.1768, longitude: 105.1524 },
];

export function resolveCityCoords(cityId: string): VietnamCityOption | null {
  if (!cityId || cityId === 'auto') return null;
  return VIETNAM_WEATHER_CITIES.find((c) => c.id === cityId) ?? null;
}
