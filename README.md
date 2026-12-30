# Lịch Chấm Công & Quản Lý Báo Cáo (Desktop Windows)

Ứng dụng Desktop Windows (Electron + React + TypeScript + Vite) dành cho cá nhân, kết hợp:

- **Widget thanh ngang kính mờ trong suốt ở cạnh trên màn hình:**
  - Kéo viền tùy chỉnh kích thước, chỉnh độ trong suốt (`35% – 98%`) và phong cách **Kính tối / Kính sáng**.
  - Hiển thị **Thời tiết** theo **xã, phường, huyện, tỉnh bất kỳ tại Việt Nam** hoặc **định vị tự động**.
  - **Lịch Âm – Dương 1 tuần** (`T2 → CN`) chuẩn UTC+7 (thuật toán Hồ Ngọc Đức, Can Chi ngày/tháng/năm, tháng nhuận, lễ Tết Việt Nam), bấm **Lịch tháng** để mở rộng xem cả tháng.
  - **Chấm công nhanh** cho `Hôm qua | Hôm nay | Ngày mai` kèm **Nội dung công việc thực hiện trong ngày**, hoặc bấm **Chấm cả tháng** để mở bảng chi tiết cả tháng.
  - Mục **Cần báo cáo** chỉ tự động hiện khi có báo cáo sắp đến hạn trong vòng **≤ 7 ngày** (hoặc quá hạn).
- **Chấm công theo ngày (5 trạng thái) & Xuất kết quả tháng:**
  - 5 trạng thái: **Làm việc tại đơn vị**, **Công tác**, **Tập huấn**, **Nghỉ tranh thủ**, **Nghỉ phép** kèm nội dung thực hiện từng ngày.
  - Nhắc chấm công tự động qua Windows Notification lúc **`08:00`**, **`16:00`** hoặc giờ tùy chỉnh.
  - Cuối tháng xuất bảng chấm công chi tiết từng ngày kèm ngày âm và bảng tổng hợp ra **Excel (`.xlsx`)** và **PDF (A4)**.
- **Quản lý Báo cáo & Nhắc việc tự động:**
  - Đặt hạn nộp theo **Dương lịch hoặc Âm lịch** (hỗ trợ tháng nhuận), lặp lại (một lần / hàng tháng / hàng quý / hàng năm).
  - Tự động nhắc việc qua **Windows Toast Notification** trước **5 ngày**, **3 ngày**, đúng ngày hạn và khi quá hạn (dừng nhắc ngay khi đánh dấu *Đã nộp*).
- **Hoạt động hoàn toàn ngoại tuyến (Offline-first):** Dữ liệu lưu cục bộ an toàn tại `%APPDATA%\lich-cham-cong\data.json`, có sao lưu & khôi phục JSON.

## Tải bản chạy ngay (Windows Portable `.exe`)
Tải trực tiếp file `Lịch Chấm Công 1.0.5.exe` tại mục **[Releases](../../releases)** — không cần cài đặt, nhấp đúp để dùng ngay.

## Phát triển từ mã nguồn
Yêu cầu Node.js 20+:
```powershell
npm.cmd install
npm.cmd run test      # Chạy bộ kiểm thử tự động (Vitest)
npm.cmd start         # Build và mở ứng dụng Desktop
npm.cmd run dist:win  # Đóng gói file portable .exe vào thư mục release/
```
