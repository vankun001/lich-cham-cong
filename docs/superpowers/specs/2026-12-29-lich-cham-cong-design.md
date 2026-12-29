# Tài liệu thiết kế: Ứng dụng Chấm công, Quản lý Báo cáo & Lịch Âm – Dương (Desktop Windows)

> **Trạng thái:** Sẵn sàng duyệt thiết kế | **Thư mục dự án dự kiến:** `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong`

## 1. Mục đích & Lý do
Xây dựng một ứng dụng cá nhân chạy trực tiếp trên máy tính Windows giúp một người dùng duy nhất giải quyết gọn 3 nhu cầu hàng ngày:
1. **Chấm công theo ngày** nhanh chóng và cuối tháng xuất được bảng kết quả chấm công chi tiết theo từng ngày.
2. **Quản lý danh sách báo cáo, kế hoạch** (nhiều đầu việc, dễ quên mốc thời gian) kèm hệ thống **nhắc việc tự động trước 5 ngày và trước 3 ngày**.
3. **Xem lịch dương – âm và công việc hiển thị luôn trên máy** mà không cần nhớ mở trình duyệt hay tra cứu thủ công.

## 2. Mục tiêu, Ngoài phạm vi & Điều cần tránh

### Mục tiêu (Goals)
- **Chấm công hàng ngày (1 chạm):** Ghi nhận trạng thái công cho từng ngày gồm đúng 5 loại: **Làm việc tại đơn vị**, **Công tác**, **Tập huấn**, **Nghỉ tranh thủ**, **Nghỉ phép**, kèm ghi chú ngắn.
- **Xuất kết quả chấm công tháng:** Sau 1 tháng (hoặc cho bất kỳ tháng/năm nào), xuất bảng chấm công chi tiết từng ngày từ ngày 1 đến cuối tháng (kèm thứ và ngày âm tương ứng) cùng phần tổng hợp công ra file **Excel (`.xlsx`)** và bản **PDF / In**.
- **Quản lý báo cáo & kế hoạch:** Thêm/sửa/xóa đầu việc với hạn nộp theo **lịch dương hoặc lịch âm**, hỗ trợ lặp lại (một lần, hàng tháng, hàng quý, hàng năm), theo dõi trạng thái (`Chưa làm`, `Đang làm`, `Đã nộp`).
- **Nhắc việc trước 5 ngày & 3 ngày:** Tự động phân nhóm và cảnh báo rõ ràng trong ứng dụng lẫn qua **Windows Toast Notification** ở các mốc còn 5 ngày, còn 3 ngày, hôm nay và quá hạn — hoạt động ngay cả khi cửa sổ chính đang thu nhỏ xuống khay hệ thống (System Tray).
- **Lịch âm – dương Việt Nam chuẩn xác:** Hiển thị song song ngày dương và ngày âm (múi giờ UTC+7, thuật toán Hồ Ngọc Đức), đánh dấu mùng 1, rằm, ngày lễ Tết Việt Nam, Can Chi ngày/tháng/năm.
- **Hiển thị luôn trên máy:** Chạy ngầm ở khay hệ thống Windows và cung cấp **Mini Widget** (cửa sổ thu gọn có thể ghim trên màn hình) để xem nhanh ngày dương – âm, chấm công hôm nay và các báo cáo sắp đến hạn.
- **Hoạt động hoàn toàn ngoại tuyến (Offline-first):** Dữ liệu lưu trực tiếp thành file cục bộ trên máy, hỗ trợ sao lưu và khôi phục bằng file JSON.

### Ngoài phạm vi (Non-goals)
- Không hỗ trợ đa người dùng, phân quyền, đăng nhập tài khoản hay đồng bộ đám mây.
- Không chấm công theo ca kíp phức tạp hay kết nối thiết bị chấm công phần cứng.
- Không tính bảng lương chi tiết (thuế, bảo hiểm, phụ cấp); chỉ tổng hợp số ngày công và phân loại trạng thái.

### Điều cần tránh (Anti-goals)
- Không bắt người dùng thao tác nhiều bước mới chấm công được ngày hôm nay.
- Không gửi thông báo Windows lặp lại gây phiền nhiễu nhiều lần trong ngày cho cùng một mốc, và tuyệt đối không nhắc lại các báo cáo đã đánh dấu `Đã nộp`.
- Không dùng lịch âm lệch múi giờ (như lịch Trung Quốc UTC+8 dẫn tới lệch ngày mùng 1/Tết Việt Nam).

## 3. Ràng buộc kỹ thuật & Môi trường
- **Hệ điều hành:** Windows (máy người dùng đã cài Node.js v26.14.0; PowerShell hạn chế script `.ps1` nên quy trình chạy lệnh dùng `npm.cmd`).
- **Lưu trữ an toàn:** Ghi file dữ liệu cục bộ theo cơ chế ghi file tạm rồi đổi tên (atomic write) để tránh hỏng dữ liệu khi tắt máy đột ngột.
- **Thư mục dự án (đề xuất):** `C:\Users\Admin\.gemini\antigravity\scratch\lich-cham-cong` (do người dùng chưa mở workspace).

## 4. Các phương án đã cân nhắc (Approaches)

| Phương án | Mô tả | Đánh đổi | Quyết định |
|---|---|---|---|
| **1. Desktop Windows (Electron + React/Vite)** | Phần mềm Windows độc lập, có System Tray, Windows Notification, Mini Widget ghim trên màn hình, lưu file cục bộ, xuất Excel/PDF mượt mà. | Dung lượng bộ chạy lớn hơn (~100–150MB) do kèm nhân Chromium. | **Đã chọn** — giải quyết trọn vẹn yêu cầu hiển thị luôn trên máy và nhắc việc tự động. |
| **2. Web cục bộ / PWA (Chrome/Edge)** | Chạy trên trình duyệt, nhẹ, giao diện đẹp, có thể ghim icon ra Desktop. | Không chạy ngầm System Tray, không có Mini Widget, không tự nhắc khi đóng trình duyệt. | Không chọn. |
| **3. Desktop Python (PySide6 / Tkinter)** | Nhẹ, chạy trên Python sẵn có của máy. | Giao diện lịch âm – dương, bộ lọc báo cáo và bảng chấm công khó mượt và trực quan bằng công nghệ web. | Không chọn. |

## 5. Thiết kế sản phẩm & Trải nghiệm

### 5.1. Kiến trúc tổng thể
Ứng dụng gồm 2 tiến trình chuẩn của Electron (bật `contextIsolation: true`, tắt `nodeIntegration`):
- **Main Process (Electron):**
  - Quản lý 2 cửa sổ: `MainWindow` (cửa sổ làm việc đầy đủ) và `WidgetWindow` (cửa sổ Mini Widget gọn nhẹ ~300×360px, không viền tiêu chuẩn, kéo thả được, nhớ vị trí trên màn hình, có tùy chọn Always-on-top).
  - Quản lý **System Tray**: bấm biểu tượng để mở/ẩn cửa sổ chính; menu chuột phải gồm *Mở ứng dụng*, *Hiện/Ẩn Mini Widget*, *Chấm công nhanh hôm nay*, *Thoát*. Khi bấm nút đóng (`X`) trên `MainWindow`, thu nhỏ xuống System Tray (có thể tắt hành vi này trong Cài đặt).
  - **Bộ kiểm tra nhắc việc (Reminder Scheduler):** Chạy ngay khi khởi động ứng dụng và lặp lại mỗi 30 phút (và qua mốc 00:00 sang ngày mới). Bắn `Notification` của Windows khi có báo cáo đạt mốc nhắc mà chưa được nhắc trong ngày hôm đó.
  - **Lưu trữ & Xuất file:** Đọc/ghi file dữ liệu tại `%APPDATA%/lich-cham-cong/data.json`; xử lý hộp thoại lưu file (`dialog.showSaveDialog`) khi xuất Excel `.xlsx`, PDF và sao lưu/khôi phục JSON.
- **Renderer Process (React + TypeScript + Vite):**
  - Giao tiếp với Main Process qua `window.electronAPI` (Preload script).
  - Chia 2 chế độ hiển thị qua route/hash: `#/` (cửa sổ chính) và `#/widget` (Mini Widget).

### 5.2. Các màn hình trong Cửa sổ chính (`MainWindow`)

1. **Lịch Âm – Dương & Tổng quan (Màn hình mặc định)**
   - **Lưới lịch tháng:** Hiển thị đầy đủ các ngày trong tháng (Thứ 2 → Chủ nhật). Mỗi ô ngày hiển thị:
     - Ngày dương lớn, ngày âm nhỏ bên dưới (làm nổi bật Mùng 1 `1/X`, Rằm `15`, và ngày lễ Tết Việt Nam).
     - Huy hiệu màu trạng thái chấm công của ngày đó (nếu đã chấm).
     - Chấm/nhãn nhỏ báo hiệu có báo cáo đến hạn trong ngày.
   - **Bảng cạnh phải (Hôm nay & Nhắc việc):**
     - Thẻ hôm nay: Ngày dương, ngày âm đầy đủ (kèm Can Chi ngày/tháng/năm), nút **Chấm công hôm nay** (1 chạm chọn nhanh *Làm việc tại đơn vị* hoặc chọn 1 trong 5 trạng thái).
     - Khung **Cảnh báo báo cáo** chia rõ nhóm theo độ gấp: **Quá hạn**, **Hôm nay**, **Còn 1–3 ngày** (đỏ), **Còn 4–5 ngày** (cam/vàng).
   - Bấm vào bất kỳ ngày nào trên lịch sẽ mở ngăn chi tiết ngày đó để chấm công/sửa ghi chú hoặc thêm nhanh báo cáo có hạn vào ngày đó.

2. **Chấm công hàng ngày & Xuất báo cáo tháng**
   - Bộ chọn Tháng / Năm.
   - 5 thẻ tổng hợp nhanh tương ứng số ngày của từng trạng thái: **Làm việc tại đơn vị**, **Công tác**, **Tập huấn**, **Nghỉ tranh thủ**, **Nghỉ phép** (cùng tổng số ngày đã chấm trong tháng).
   - **Bảng chấm công từng ngày** (liệt kê toàn bộ ngày trong tháng từ ngày 1 đến cuối tháng): Ngày dương, Thứ, Ngày âm, Trạng thái (dropdown chọn 1 trong 5 trạng thái trực tiếp trên dòng), Ghi chú (nhập trực tiếp). Có nút tiện ích *Điền "Làm việc tại đơn vị" cho các ngày hành chính chưa chấm* (tùy chọn thủ công).
   - **Xuất kết quả chấm công:**
     - **Xuất Excel (`.xlsx`):** 1 sheet định dạng sạch đẹp gồm tiêu đề `BẢNG CHẤM CÔNG THÁNG MM/YYYY`, bảng chi tiết từng ngày (STT, Ngày dương, Thứ, Ngày âm, Trạng thái, Ghi chú) và khối tổng hợp cuối bảng đếm số ngày của từng loại trong 5 trạng thái.
     - **Xuất PDF:** Tạo file PDF rõ ràng chuẩn A4 dọc để in hoặc gửi lưu trữ.

3. **Quản lý Báo cáo & Kế hoạch**
   - Thanh lọc nhanh: `Tất cả`, `Cần chú ý (≤ 5 ngày & Quá hạn)`, `Chưa làm`, `Đang làm`, `Đã nộp`, cùng ô tìm kiếm theo tiêu đề.
   - Danh sách báo cáo hiển thị: Tiêu đề, Hạn nộp (hiển thị cả ngày dương và ngày âm tương ứng), Nhãn đếm ngược (`Quá hạn X ngày`, `Hôm nay`, `Còn 3 ngày`, `Còn 5 ngày`, ...), Chu kỳ lặp, Trạng thái (nút chuyển nhanh sang `Đã nộp`).
   - Hộp thoại Thêm / Sửa báo cáo:
     - Tiêu đề (bắt buộc), Ghi chú / nội dung chi tiết.
     - Chọn hạn theo **Lịch dương** hoặc **Lịch âm** (nếu chọn lịch âm, hiển thị xem trước ngày dương tương ứng).
     - Chu kỳ lặp: `Một lần`, `Hàng tháng`, `Hàng quý`, `Hàng năm`.
     - Mốc nhắc việc: mặc định bật **Trước 5 ngày**, **Trước 3 ngày**, và **Đúng ngày hạn** (có thể bật/tắt từng mốc).
     - Khi đánh dấu `Đã nộp` cho báo cáo lặp lại: lưu lại lịch sử hoàn thành và tự động tạo kỳ báo cáo tiếp theo theo chu kỳ đã chọn (người dùng có thể chỉnh sửa lại nếu cần).

4. **Cài đặt & Sao lưu**
   - Bật/tắt **Khởi động cùng Windows**.
   - Bật/tắt **Thu nhỏ xuống khay hệ thống khi đóng cửa sổ**.
   - Cấu hình **Mini Widget**: Hiện/Ẩn widget, luôn nổi trên cùng (Always on top), đặt lại vị trí mặc định.
   - Cấu hình **Nhắc việc**: Giờ nhắc hàng ngày ưu tiên (mặc định `08:30`), nút *Gửi thử thông báo Windows*.
   - **Dữ liệu:** Nút *Sao lưu ra file JSON* và *Khôi phục từ file JSON*.

### 5.3. Mini Widget (`WidgetWindow`)
- Cửa sổ gọn ~300×360px hiển thị trên màn hình Desktop.
- Thanh tiêu đề nhỏ (vùng kéo thả): hiển thị tháng/năm, nút ghim Always-on-top, nút mở Cửa sổ chính, nút ẩn widget.
- Nội dung:
  1. Khối **Hôm nay**: Ngày dương lớn, Thứ, Ngày âm + Can Chi + tên ngày lễ (nếu có).
  2. Nút **Chấm công hôm nay** (hiện trạng thái nếu đã chấm, bấm để đổi nhanh).
  3. Danh sách **Việc sắp đến hạn** (tối đa 5 mục gấp nhất trong vòng 5 ngày tới hoặc quá hạn, bấm vào mục sẽ mở thẳng cửa sổ chính tại mục Báo cáo).

## 6. Quy tắc nghiệp vụ & Mô hình dữ liệu (Đề xuất của người thiết kế)

### 6.1. Quy tắc chấm công theo ngày
Ứng dụng chỉ sử dụng đúng 5 trạng thái chấm công theo ngày:
- `unit` — **Làm việc tại đơn vị** *(mặc định khi chấm nhanh 1 chạm)*
- `business_trip` — **Công tác**
- `training` — **Tập huấn**
- `short_leave` — **Nghỉ tranh thủ**
- `annual_leave` — **Nghỉ phép**

Cuối tháng bảng tổng hợp sẽ thống kê chính xác tổng số ngày của từng loại trạng thái (và tổng số ngày đã chấm công trong tháng).

*(Quy ước khóa ngày chấm công: chuỗi `YYYY-MM-DD` theo giờ địa phương Windows.)*

### 6.2. Quy tắc lịch âm Việt Nam & Hạn lặp lại
- Sử dụng thuật toán thiên văn Hồ Ngọc Đức chuẩn múi giờ **UTC+7** (Việt Nam), hỗ trợ đầy đủ năm 1900–2100 và tháng nhuận.
- Quy ước hạn lặp lại:
  - **Hàng tháng dương lịch:** Nếu ngày đặt là 31 nhưng tháng đích chỉ có 28/29/30 ngày → tự động lấy ngày cuối cùng của tháng đó.
  - **Hàng tháng âm lịch:** Nếu ngày đặt là 30 âm nhưng tháng âm đích là tháng thiếu (29 ngày) → tự động lấy ngày 29 âm. Khi gặp tháng nhuận → mặc định chỉ áp dụng cho tháng chính (không lặp vào tháng nhuận).
  - **Hàng quý:** Cộng 3 tháng từ kỳ trước theo cùng quy tắc ngày cuối tháng.

### 6.3. Quy tắc nhắc việc (5 ngày / 3 ngày)
- Khoảng cách ngày `daysRemaining = dueDate(YYYY-MM-DD) - today(YYYY-MM-DD)` tính theo ngày lịch (00:00 địa phương), không bị lệch bởi giờ trong ngày.
- Các mốc bắn Windows Toast Notification (chỉ áp dụng cho báo cáo có trạng thái `Chưa làm` hoặc `Đang làm`):
  - `daysRemaining === 5` (khi bật nhắc trước 5 ngày)
  - `daysRemaining === 3` (khi bật nhắc trước 3 ngày)
  - `daysRemaining === 0` (đúng hạn hôm nay)
  - `daysRemaining < 0` (quá hạn — nhắc 1 lần/ngày đến khi chuyển `Đã nộp`)
- Chống nhắc trùng: lưu nhật ký `notificationLog` dạng `{ "<reportId>:<milestone>:<todayYYYYMMDD>": true }`. Nếu trong ngày đã có nhiều báo cáo cần nhắc cùng lúc, gom gọn (hoặc hiển thị tối đa 3 thông báo + 1 thông báo tổng hợp) để tránh tràn màn hình.
- Giờ nhắc: Khi mở máy sau giờ nhắc cài đặt (mặc định `08:30`) hoặc đúng thời điểm đến `08:30` khi máy đang chạy, scheduler sẽ kích hoạt kiểm tra và bắn thông báo cho các mốc chưa nhắc trong ngày.

### 6.4. Cấu trúc dữ liệu JSON cục bộ (`data.json`)
```json
{
  "version": 1,
  "attendance": {
    "2026-12-29": {
      "status": "unit",
      "note": "Hoàn thành báo cáo tháng 12",
      "updatedAt": "2026-12-29T08:30:00+07:00"
    }
  },
  "reports": [
    {
      "id": "rep_001",
      "title": "Báo cáo tổng kết tháng 12",
      "description": "Gửi phòng kế hoạch trước 17h",
      "calendarType": "solar",
      "dueDateSolar": "2026-12-31",
      "dueDateLunar": null,
      "recurrence": "monthly",
      "remindDays": [5, 3, 0],
      "status": "in_progress",
      "completedAt": null,
      "createdAt": "2026-12-01T09:00:00+07:00",
      "updatedAt": "2026-12-29T08:00:00+07:00"
    }
  ],
  "settings": {
    "autoLaunch": false,
    "minimizeToTray": true,
    "widgetEnabled": true,
    "widgetAlwaysOnTop": false,
    "widgetPosition": null,
    "reminderTime": "08:30"
  },
  "notificationLog": {}
}
```

## 7. Phần để lại cho giai đoạn lập kế hoạch & triển khai
- Lựa chọn cụ thể thư viện xuất Excel (khuyến nghị `exceljs` để định dạng bảng, độ rộng cột, viền ô và in đậm đẹp) và cơ chế tạo PDF (`webContents.printToPDF` của Electron trên template HTML chuẩn A4).
- Thiết kế hệ thống màu sắc, font chữ tiếng Việt sắc nét (hỗ trợ đầy đủ dấu tiếng Việt), và bố cục chi tiết các component UI.
- Cấu trúc mã nguồn, bộ kiểm thử tự động (unit test cho lịch âm Việt Nam, tính hạn lặp lại, logic đếm ngày nhắc việc 5 ngày/3 ngày, xuất Excel) và cấu hình đóng gói Windows (`electron-builder` tạo bản chạy portable `.exe` hoặc bộ cài).
