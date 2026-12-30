use chrono::Local;
use rust_xlsxwriter::{Color, Format, FormatAlign, FormatBorder, Workbook};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder,
    WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_notification::NotificationExt;

const DEFAULT_TOP_BAR_WIDTH: f64 = 960.0;
const DEFAULT_TOP_BAR_HEIGHT: f64 = 112.0;
const DEFAULT_PILL_WIDTH: f64 = 520.0;
const DEFAULT_PILL_HEIGHT: f64 = 46.0;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ActionResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RestoreResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExcelRowInput {
    stt: u32,
    solar_label: String,
    weekday_label: String,
    lunar_label: String,
    status_label: String,
    note: String,
    is_weekend: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExcelSummaryRowInput {
    label: String,
    count: u32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportExcelPayload {
    year: u32,
    month: u32,
    rows: Vec<ExcelRowInput>,
    summary_rows: Vec<ExcelSummaryRowInput>,
    total_marked_days: u32,
    total_days_in_month: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WeatherCustomLocation {
    name: String,
    latitude: f64,
    longitude: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WeatherInfo {
    city: String,
    temperature: i32,
    temp_min: i32,
    temp_max: i32,
    label: String,
    icon: String,
    updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WeatherLocationCandidate {
    id: String,
    name: String,
    display_name: String,
    latitude: f64,
    longitude: f64,
}

fn get_data_file_path(app: &AppHandle) -> PathBuf {
    if let Ok(appdata) = std::env::var("APPDATA") {
        let dir = PathBuf::from(appdata).join("lich-cham-cong");
        let _ = fs::create_dir_all(&dir);
        return dir.join("data.json");
    }
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."));
    let _ = fs::create_dir_all(&dir);
    dir.join("data.json")
}

fn load_data_internal(app: &AppHandle) -> Value {
    let path = get_data_file_path(app);
    if !path.exists() {
        return serde_json::json!({
            "version": 1,
            "attendance": {},
            "reports": [],
            "settings": {},
            "notificationLog": {}
        });
    }
    match fs::read_to_string(&path) {
        Ok(content) => match serde_json::from_str::<Value>(&content) {
            Ok(val) if val.is_object() => val,
            _ => {
                let ts = Local::now().timestamp();
                let backup = path.with_file_name(format!("data.json.corrupt-{}", ts));
                let _ = fs::rename(&path, backup);
                serde_json::json!({
                    "version": 1,
                    "attendance": {},
                    "reports": [],
                    "settings": {},
                    "notificationLog": {}
                })
            }
        },
        Err(_) => serde_json::json!({
            "version": 1,
            "attendance": {},
            "reports": [],
            "settings": {},
            "notificationLog": {}
        }),
    }
}

fn save_data_atomic_internal(app: &AppHandle, data: &Value) -> Result<(), String> {
    let path = get_data_file_path(app);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("json.tmp");
    let serialized = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
    fs::write(&tmp, serialized).map_err(|e| e.to_string())?;
    // On Windows, fs::rename fails if destination exists on some filesystems, so fallback to copy+remove
    if fs::rename(&tmp, &path).is_err() {
        fs::copy(&tmp, &path).map_err(|e| e.to_string())?;
        let _ = fs::remove_file(&tmp);
    }
    Ok(())
}

fn resolve_preset_city(city_id: &str) -> Option<(&'static str, f64, f64)> {
    match city_id {
        "ha_noi" => Some(("Hà Nội", 21.0285, 105.8542)),
        "tp_hcm" => Some(("TP. Hồ Chí Minh", 10.8231, 106.6297)),
        "da_nang" => Some(("Đà Nẵng", 16.0544, 108.2022)),
        "hai_phong" => Some(("Hải Phòng", 20.8449, 106.6881)),
        "can_tho" => Some(("Cần Thơ", 10.0452, 105.7469)),
        "hue" => Some(("Huế", 16.4637, 107.5909)),
        "nha_trang" => Some(("Nha Trang", 12.2388, 109.1967)),
        "da_lat" => Some(("Đà Lạt", 11.9404, 108.4583)),
        "vung_tau" => Some(("Vũng Tàu", 10.346, 107.0843)),
        "quy_nhon" => Some(("Quy Nhơn", 13.7829, 109.2197)),
        "vinh" => Some(("Vinh (Nghệ An)", 18.6796, 105.6813)),
        "thanh_hoa" => Some(("Thanh Hóa", 19.8067, 105.7852)),
        "thai_nguyen" => Some(("Thái Nguyên", 21.5672, 105.8252)),
        "ha_long" => Some(("Hạ Long (Quảng Ninh)", 20.9599, 107.0425)),
        "bac_ninh" => Some(("Bắc Ninh", 21.1861, 106.0763)),
        "hai_duong" => Some(("Hải Dương", 20.9373, 106.3146)),
        "nam_dinh" => Some(("Nam Định", 20.4388, 106.1621)),
        "bien_hoa" => Some(("Biên Hòa (Đồng Nai)", 10.9465, 106.8235)),
        "thu_dau_mot" => Some(("Bình Dương", 10.9804, 106.6519)),
        "buon_ma_thuot" => Some(("Buôn Ma Thuột", 12.6667, 108.05)),
        "pleiku" => Some(("Pleiku (Gia Lai)", 13.9833, 108.0)),
        "phu_quoc" => Some(("Phú Quốc", 10.2899, 103.984)),
        "lao_cai" => Some(("Lào Cai", 22.4809, 103.9755)),
        "son_la" => Some(("Sơn La", 21.3256, 103.9188)),
        "ca_mau" => Some(("Cà Mau", 9.1768, 105.1524)),
        _ => None,
    }
}

fn map_wmo_code(code: i64) -> (&'static str, &'static str) {
    match code {
        0 => ("Trời quang", "sun"),
        1 | 2 => ("Có mây", "cloud-sun"),
        3 => ("Nhiều mây", "cloud"),
        45 | 48 => ("Sương mù", "fog"),
        51..=57 | 61 | 80 => ("Mưa nhẹ", "rain"),
        63..=67 | 81 | 82 => ("Mưa rào", "rain"),
        95..=99 => ("Có giông", "storm"),
        _ => ("Có mây", "cloud"),
    }
}

fn compute_dock_position(app: &AppHandle, dock_mode: &str, width: f64, height: f64) -> (f64, f64) {
    if let Ok(Some(monitor)) = app.primary_monitor() {
        let scale = monitor.scale_factor();
        let screen_w = monitor.size().width as f64 / scale;
        let screen_h = monitor.size().height as f64 / scale;
        if dock_mode == "top_bar" {
            let x = ((screen_w - width) / 2.0).max(12.0);
            return (x, 8.0);
        }
        if dock_mode == "bottom_left" {
            let x = 10.0;
            let y = (screen_h - height - 2.0).max(8.0);
            return (x, y);
        }
        // bottom_right (default): sits neatly on the right side of the Windows 11 taskbar
        let x = (screen_w - width - 12.0).max(10.0);
        let y = (screen_h - height - 2.0).max(8.0);
        return (x, y);
    }
    if dock_mode == "top_bar" {
        (160.0, 8.0)
    } else if dock_mode == "bottom_left" {
        (10.0, 960.0)
    } else {
        (1200.0, 960.0)
    }
}

fn create_or_show_widget(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("widget") {
        let _ = win.show();
        let _ = win.set_focus();
        return;
    }

    let data = load_data_internal(app);
    let dock_mode = data["settings"]["widgetDockMode"]
        .as_str()
        .unwrap_or("bottom_right");
    let is_pill_dock = dock_mode != "top_bar";
    let always_on_top = if is_pill_dock {
        true
    } else {
        data["settings"]["widgetAlwaysOnTop"]
            .as_bool()
            .unwrap_or(false)
    };

    let (init_w, init_h, min_w, min_h) = if !is_pill_dock {
        (
            data["settings"]["widgetSize"]["width"]
                .as_f64()
                .unwrap_or(DEFAULT_TOP_BAR_WIDTH)
                .max(700.0),
            DEFAULT_TOP_BAR_HEIGHT,
            700.0,
            92.0,
        )
    } else {
        (DEFAULT_PILL_WIDTH, DEFAULT_PILL_HEIGHT, 340.0, 44.0)
    };

    let (default_x, default_y) = compute_dock_position(app, dock_mode, init_w, init_h);
    let pos_x = if !is_pill_dock {
        data["settings"]["widgetPosition"]["x"]
            .as_f64()
            .unwrap_or(default_x)
    } else {
        default_x
    };
    let pos_y = if !is_pill_dock {
        data["settings"]["widgetPosition"]["y"]
            .as_f64()
            .unwrap_or(default_y)
    } else {
        default_y
    };

    let builder = WebviewWindowBuilder::new(
        app,
        "widget",
        WebviewUrl::App("index.html#/widget".into()),
    )
    .title("Lịch Âm – Thời Tiết")
    .inner_size(init_w, init_h)
    .min_inner_size(min_w, min_h)
    .position(pos_x, pos_y)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .skip_taskbar(is_pill_dock)
    .resizable(true)
    .always_on_top(always_on_top);

    let _ = builder.build();
}

fn create_or_show_main(app: &AppHandle, tab: Option<String>) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        if let Some(t) = tab {
            let _ = win.emit("app:navigate", t);
        }
        return;
    }

    let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("Lịch Chấm Công & Quản Lý Báo Cáo")
        .inner_size(1200.0, 780.0)
        .min_inner_size(960.0, 640.0)
        .center();

    if let Ok(win) = builder.build() {
        let app_handle = app.clone();
        let win_clone = win.clone();
        win.on_window_event(move |event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let data = load_data_internal(&app_handle);
                let minimize_to_tray = data["settings"]["minimizeToTray"]
                    .as_bool()
                    .unwrap_or(true);
                if minimize_to_tray {
                    api.prevent_close();
                    let _ = win_clone.hide();
                }
            }
        });
        if let Some(t) = tab {
            let win_nav = win.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(600));
                let _ = win_nav.emit("app:navigate", t);
            });
        }
    }
}

#[tauri::command]
fn load_data(app: AppHandle) -> Value {
    load_data_internal(&app)
}

#[tauri::command]
fn save_data(app: AppHandle, data: Value) -> ActionResult {
    match save_data_atomic_internal(&app, &data) {
        Ok(()) => {
            let _ = app.emit("data:updated", &data);
            ActionResult {
                ok: true,
                file_path: None,
                canceled: None,
                error: None,
            }
        }
        Err(e) => ActionResult {
            ok: false,
            file_path: None,
            canceled: None,
            error: Some(e),
        },
    }
}

#[tauri::command]
fn export_excel_month(app: AppHandle, payload: ExportExcelPayload) -> ActionResult {
    let default_name = format!("Bang_Cham_Cong_{:02}_{}.xlsx", payload.month, payload.year);
    let selected = app
        .dialog()
        .file()
        .add_filter("Excel Workbook", &["xlsx"])
        .set_file_name(&default_name)
        .blocking_save_file();

    let Some(fp) = selected else {
        return ActionResult {
            ok: false,
            file_path: None,
            canceled: Some(true),
            error: None,
        };
    };

    let Ok(path) = fp.into_path() else {
        return ActionResult {
            ok: false,
            file_path: None,
            canceled: None,
            error: Some("Đường dẫn file không hợp lệ.".into()),
        };
    };

    let mut workbook = Workbook::new();
    let sheet = workbook.add_worksheet();
    let _ = sheet.set_name(&format!("Tháng {:02}-{}", payload.month, payload.year));

    let _ = sheet.set_column_width(0, 7.0);
    let _ = sheet.set_column_width(1, 15.0);
    let _ = sheet.set_column_width(2, 13.0);
    let _ = sheet.set_column_width(3, 13.0);
    let _ = sheet.set_column_width(4, 24.0);
    let _ = sheet.set_column_width(5, 42.0);

    let title_fmt = Format::new()
        .set_bold()
        .set_font_size(14.0)
        .set_align(FormatAlign::Center)
        .set_align(FormatAlign::VerticalCenter)
        .set_font_color(Color::RGB(0x1E293B));

    let header_fmt = Format::new()
        .set_bold()
        .set_font_color(Color::White)
        .set_background_color(Color::RGB(0x1E3A8A))
        .set_align(FormatAlign::Center)
        .set_border(FormatBorder::Thin);

    let cell_center = Format::new()
        .set_align(FormatAlign::Center)
        .set_border(FormatBorder::Thin);

    let cell_left = Format::new()
        .set_align(FormatAlign::Left)
        .set_border(FormatBorder::Thin);

    let weekend_center = Format::new()
        .set_align(FormatAlign::Center)
        .set_background_color(Color::RGB(0xF8FAFC))
        .set_border(FormatBorder::Thin);

    let weekend_left = Format::new()
        .set_align(FormatAlign::Left)
        .set_background_color(Color::RGB(0xF8FAFC))
        .set_border(FormatBorder::Thin);

    let _ = sheet.merge_range(
        0,
        0,
        0,
        5,
        &format!("BẢNG CHẤM CÔNG THÁNG {:02}/{}", payload.month, payload.year),
        &title_fmt,
    );

    let headers = [
        "STT",
        "Ngày dương",
        "Thứ",
        "Ngày âm",
        "Trạng thái",
        "Nội dung thực hiện / Ghi chú",
    ];
    for (col, h) in headers.iter().enumerate() {
        let _ = sheet.write_string_with_format(2, col as u16, *h, &header_fmt);
    }

    for (idx, r) in payload.rows.iter().enumerate() {
        let row_idx = (idx + 3) as u32;
        let cf = if r.is_weekend { &weekend_center } else { &cell_center };
        let lf = if r.is_weekend { &weekend_left } else { &cell_left };
        let _ = sheet.write_number_with_format(row_idx, 0, r.stt as f64, cf);
        let _ = sheet.write_string_with_format(row_idx, 1, &r.solar_label, cf);
        let _ = sheet.write_string_with_format(row_idx, 2, &r.weekday_label, cf);
        let _ = sheet.write_string_with_format(row_idx, 3, &r.lunar_label, cf);
        let _ = sheet.write_string_with_format(row_idx, 4, &r.status_label, cf);
        let _ = sheet.write_string_with_format(row_idx, 5, &r.note, lf);
    }

    let mut cur_row = (payload.rows.len() + 4) as u32;
    let sum_header_fmt = Format::new()
        .set_bold()
        .set_background_color(Color::RGB(0xE2E8F0))
        .set_border(FormatBorder::Thin);
    let _ = sheet.merge_range(cur_row, 0, cur_row, 3, "TỔNG HỢP CHẤM CÔNG THÁNG", &sum_header_fmt);
    let _ = sheet.write_string_with_format(cur_row, 4, "Số ngày", &sum_header_fmt);
    cur_row += 1;

    for s in &payload.summary_rows {
        let _ = sheet.merge_range(cur_row, 0, cur_row, 3, &s.label, &cell_left);
        let _ = sheet.write_number_with_format(cur_row, 4, s.count as f64, &cell_center);
        cur_row += 1;
    }

    let total_fmt = Format::new()
        .set_bold()
        .set_align(FormatAlign::Center)
        .set_border(FormatBorder::Thin);
    let _ = sheet.merge_range(cur_row, 0, cur_row, 3, "Tổng số ngày đã chấm công", &sum_header_fmt);
    let _ = sheet.write_number_with_format(cur_row, 4, payload.total_marked_days as f64, &total_fmt);
    let _ = sheet.write_string_with_format(
        cur_row,
        5,
        &format!("Trên tổng {} ngày trong tháng", payload.total_days_in_month),
        &cell_left,
    );

    match workbook.save(&path) {
        Ok(()) => ActionResult {
            ok: true,
            file_path: Some(path.to_string_lossy().to_string()),
            canceled: None,
            error: None,
        },
        Err(e) => ActionResult {
            ok: false,
            file_path: None,
            canceled: None,
            error: Some(e.to_string()),
        },
    }
}

#[tauri::command]
fn export_html_file(app: AppHandle, year: u32, month: u32, html: String) -> ActionResult {
    let default_name = format!("Bang_Cham_Cong_{:02}_{}.html", month, year);
    let selected = app
        .dialog()
        .file()
        .add_filter("HTML (Mở để in PDF)", &["html"])
        .set_file_name(&default_name)
        .blocking_save_file();

    let Some(fp) = selected else {
        return ActionResult {
            ok: false,
            file_path: None,
            canceled: Some(true),
            error: None,
        };
    };

    match fp.into_path() {
        Ok(path) => match fs::write(&path, html) {
            Ok(()) => ActionResult {
                ok: true,
                file_path: Some(path.to_string_lossy().to_string()),
                canceled: None,
                error: None,
            },
            Err(e) => ActionResult {
                ok: false,
                file_path: None,
                canceled: None,
                error: Some(e.to_string()),
            },
        },
        Err(_) => ActionResult {
            ok: false,
            file_path: None,
            canceled: None,
            error: Some("Đường dẫn không hợp lệ.".into()),
        },
    }
}

#[tauri::command]
fn backup_json(app: AppHandle, data: Value) -> ActionResult {
    let today = Local::now().format("%Y-%m-%d").to_string();
    let default_name = format!("LichChamCong_Backup_{}.json", today);
    let selected = app
        .dialog()
        .file()
        .add_filter("JSON Backup", &["json"])
        .set_file_name(&default_name)
        .blocking_save_file();

    let Some(fp) = selected else {
        return ActionResult {
            ok: false,
            file_path: None,
            canceled: Some(true),
            error: None,
        };
    };

    match fp.into_path() {
        Ok(path) => match serde_json::to_string_pretty(&data)
            .map_err(|e| e.to_string())
            .and_then(|s| fs::write(&path, s).map_err(|e| e.to_string()))
        {
            Ok(()) => ActionResult {
                ok: true,
                file_path: Some(path.to_string_lossy().to_string()),
                canceled: None,
                error: None,
            },
            Err(e) => ActionResult {
                ok: false,
                file_path: None,
                canceled: None,
                error: Some(e),
            },
        },
        Err(_) => ActionResult {
            ok: false,
            file_path: None,
            canceled: None,
            error: Some("Đường dẫn không hợp lệ.".into()),
        },
    }
}

#[tauri::command]
fn restore_json(app: AppHandle) -> RestoreResult {
    let selected = app
        .dialog()
        .file()
        .add_filter("JSON Backup", &["json"])
        .blocking_pick_file();

    let Some(fp) = selected else {
        return RestoreResult {
            ok: false,
            data: None,
            canceled: Some(true),
            error: None,
        };
    };

    match fp.into_path() {
        Ok(path) => match fs::read_to_string(&path)
            .map_err(|e| e.to_string())
            .and_then(|raw| serde_json::from_str::<Value>(&raw).map_err(|_| "File JSON không hợp lệ.".to_string()))
        {
            Ok(val) if val.get("attendance").is_some() && val.get("reports").is_some() => {
                RestoreResult {
                    ok: true,
                    data: Some(val),
                    canceled: None,
                    error: None,
                }
            }
            Ok(_) => RestoreResult {
                ok: false,
                data: None,
                canceled: None,
                error: Some("Tệp JSON thiếu dữ liệu chấm công hoặc báo cáo.".into()),
            },
            Err(e) => RestoreResult {
                ok: false,
                data: None,
                canceled: None,
                error: Some(e),
            },
        },
        Err(_) => RestoreResult {
            ok: false,
            data: None,
            canceled: None,
            error: Some("Đường dẫn không hợp lệ.".into()),
        },
    }
}

#[tauri::command]
fn toggle_widget(app: AppHandle, visible: Option<bool>) -> bool {
    if let Some(win) = app.get_webview_window("widget") {
        let is_vis = win.is_visible().unwrap_or(false);
        let should_show = visible.unwrap_or(!is_vis);
        if should_show {
            let _ = win.show();
            let _ = win.set_focus();
        } else {
            let _ = win.hide();
        }
        return should_show;
    }
    let should_show = visible.unwrap_or(true);
    if should_show {
        create_or_show_widget(&app);
    }
    should_show
}

#[tauri::command]
fn set_widget_always_on_top(app: AppHandle, always_on_top: bool) -> bool {
    if let Some(win) = app.get_webview_window("widget") {
        let _ = win.set_always_on_top(always_on_top);
    }
    let mut data = load_data_internal(&app);
    if let Some(settings) = data.get_mut("settings").and_then(|s| s.as_object_mut()) {
        settings.insert("widgetAlwaysOnTop".into(), Value::Bool(always_on_top));
    }
    let _ = save_data_atomic_internal(&app, &data);
    let _ = app.emit("data:updated", &data);
    always_on_top
}

#[tauri::command]
fn reset_widget_position(app: AppHandle) {
    if let Some(win) = app.get_webview_window("widget") {
        let data = load_data_internal(&app);
        let dock_mode = data["settings"]["widgetDockMode"]
            .as_str()
            .unwrap_or("bottom_right");
        let is_pill = dock_mode != "top_bar";
        let (w, h) = if !is_pill {
            (DEFAULT_TOP_BAR_WIDTH, DEFAULT_TOP_BAR_HEIGHT)
        } else {
            (DEFAULT_PILL_WIDTH, DEFAULT_PILL_HEIGHT)
        };
        let (x, y) = compute_dock_position(&app, dock_mode, w, h);
        let _ = win.set_min_size(Some(LogicalSize::new(
            if !is_pill { 700.0 } else { 340.0 },
            if !is_pill { 92.0 } else { 44.0 },
        )));
        let _ = win.set_skip_taskbar(is_pill);
        let _ = win.set_always_on_top(is_pill);
        let _ = win.set_size(LogicalSize::new(w, h));
        let _ = win.set_position(LogicalPosition::new(x, y));
    }
}

#[tauri::command]
fn resize_widget(app: AppHandle, width: f64, height: f64, dock_mode: Option<String>) {
    if let Some(win) = app.get_webview_window("widget") {
        let scale = win.scale_factor().unwrap_or(1.0);
        let cur_w = win
            .inner_size()
            .map(|s| s.width as f64 / scale)
            .unwrap_or(DEFAULT_PILL_WIDTH);
        let mode = dock_mode.as_deref().unwrap_or("bottom_right");
        let is_pill = mode != "top_bar";

        let min_w = if is_pill { 340.0 } else { 700.0 };
        let min_h = if is_pill { 44.0 } else { 92.0 };
        let _ = win.set_min_size(Some(LogicalSize::new(min_w, min_h)));
        let _ = win.set_skip_taskbar(is_pill);

        let target_w = if width > 0.0 { width } else { cur_w }.clamp(min_w, 1600.0);
        let target_h = height.clamp(min_h, 740.0);

        if is_pill {
            let (x, y) = compute_dock_position(&app, mode, target_w, target_h);
            let _ = win.set_always_on_top(true);
            let _ = win.set_size(LogicalSize::new(target_w, target_h));
            let _ = win.set_position(LogicalPosition::new(x, y));
        } else {
            let _ = win.set_size(LogicalSize::new(target_w, target_h));
        }
    }
}

#[tauri::command]
fn open_main_window(app: AppHandle, tab: Option<String>) {
    create_or_show_main(&app, tab);
}

#[tauri::command]
fn set_auto_launch(app: AppHandle, enabled: bool) -> bool {
    let autostart = app.autolaunch();
    if enabled {
        let _ = autostart.enable();
    } else {
        let _ = autostart.disable();
    }
    let mut data = load_data_internal(&app);
    if let Some(settings) = data.get_mut("settings").and_then(|s| s.as_object_mut()) {
        settings.insert("autoLaunch".into(), Value::Bool(enabled));
    }
    let _ = save_data_atomic_internal(&app, &data);
    let _ = app.emit("data:updated", &data);
    enabled
}

#[tauri::command]
fn send_notification(app: AppHandle, title: String, body: String) {
    let _ = app.notification().builder().title(title).body(body).show();
}

#[tauri::command]
async fn fetch_weather(
    city_id: String,
    custom_location: Option<WeatherCustomLocation>,
    _force_refresh: bool,
) -> Option<WeatherInfo> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(6))
        .user_agent("LichChamCongDesktop/2.0")
        .build()
        .ok()?;

    let (city_name, lat, lon) = if city_id == "custom" {
        if let Some(c) = custom_location {
            (c.name, c.latitude, c.longitude)
        } else {
            ("Hà Nội".to_string(), 21.0285, 105.8542)
        }
    } else if let Some((name, la, lo)) = resolve_preset_city(&city_id) {
        (name.to_string(), la, lo)
    } else {
        // Auto IP geolocation fallback to Hanoi
        if let Ok(resp) = client.get("https://ipapi.co/json/").send().await {
            if let Ok(json) = resp.json::<Value>().await {
                if let (Some(c), Some(la), Some(lo)) = (
                    json["city"].as_str(),
                    json["latitude"].as_f64(),
                    json["longitude"].as_f64(),
                ) {
                    (c.to_string(), la, lo)
                } else {
                    ("Hà Nội".to_string(), 21.0285, 105.8542)
                }
            } else {
                ("Hà Nội".to_string(), 21.0285, 105.8542)
            }
        } else {
            ("Hà Nội".to_string(), 21.0285, 105.8542)
        }
    };

    let url = format!(
        "https://api.open-meteo.com/v1/forecast?latitude={}&longitude={}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1",
        lat, lon
    );
    let resp = client.get(&url).send().await.ok()?;
    let json = resp.json::<Value>().await.ok()?;

    let temp = json["current"]["temperature_2m"].as_f64()?;
    let code = json["current"]["weather_code"].as_i64().unwrap_or(2);
    let min = json["daily"]["temperature_2m_min"][0]
        .as_f64()
        .unwrap_or(temp);
    let max = json["daily"]["temperature_2m_max"][0]
        .as_f64()
        .unwrap_or(temp);
    let (label, icon) = map_wmo_code(code);

    Some(WeatherInfo {
        city: city_name,
        temperature: temp.round() as i32,
        temp_min: min.round() as i32,
        temp_max: max.round() as i32,
        label: label.to_string(),
        icon: icon.to_string(),
        updated_at: Local::now().to_rfc3339(),
    })
}

#[tauri::command]
async fn search_locations(query: String) -> Vec<WeatherLocationCandidate> {
    let trimmed = query.trim();
    if trimmed.len() < 2 {
        return Vec::new();
    }
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(6))
        .user_agent("LichChamCongDesktop/2.0 (personal-desktop-app)")
        .build()
    {
        Ok(c) => c,
        Err(_) => return Vec::new(),
    };

    // 1. Nominatim OSM (VN wards, communes, districts, provinces)
    if let Ok(resp) = client
        .get("https://nominatim.openstreetmap.org/search")
        .query(&[
            ("format", "jsonv2"),
            ("countrycodes", "vn"),
            ("limit", "8"),
            ("addressdetails", "1"),
            ("accept-language", "vi"),
            ("q", trimmed),
        ])
        .send()
        .await
    {
        if let Ok(Value::Array(items)) = resp.json::<Value>().await {
            let mut results = Vec::new();
            for (idx, item) in items.iter().enumerate() {
                let Some(lat) = item["lat"].as_str().and_then(|s| s.parse::<f64>().ok()) else {
                    continue;
                };
                let Some(lon) = item["lon"].as_str().and_then(|s| s.parse::<f64>().ok()) else {
                    continue;
                };
                let addr = &item["address"];
                let ward = item["name"]
                    .as_str()
                    .filter(|s| !s.is_empty())
                    .or_else(|| addr["suburb"].as_str())
                    .or_else(|| addr["quarter"].as_str())
                    .or_else(|| addr["village"].as_str())
                    .or_else(|| addr["town"].as_str())
                    .unwrap_or(trimmed);
                let district = addr["county"]
                    .as_str()
                    .or_else(|| addr["city_district"].as_str())
                    .or_else(|| addr["district"].as_str());
                let province = addr["city"]
                    .as_str()
                    .or_else(|| addr["state"].as_str())
                    .or_else(|| addr["province"].as_str());

                let mut parts: Vec<String> = Vec::new();
                for p in [Some(ward), district, province].into_iter().flatten() {
                    let s = p.trim().to_string();
                    if !s.is_empty() && !parts.contains(&s) {
                        parts.push(s);
                    }
                }
                let display_name = if parts.is_empty() {
                    item["display_name"].as_str().unwrap_or(ward).to_string()
                } else {
                    parts.join(", ")
                };
                results.push(WeatherLocationCandidate {
                    id: format!("osm_{}", item["place_id"].as_i64().unwrap_or(idx as i64)),
                    name: ward.to_string(),
                    display_name,
                    latitude: lat,
                    longitude: lon,
                });
            }
            if !results.is_empty() {
                return results;
            }
        }
    }

    // 2. Fallback: Open-Meteo Geocoding
    if let Ok(resp) = client
        .get("https://geocoding-api.open-meteo.com/v1/search")
        .query(&[
            ("name", trimmed),
            ("count", "8"),
            ("language", "vi"),
            ("countryCode", "VN"),
        ])
        .send()
        .await
    {
        if let Ok(json) = resp.json::<Value>().await {
            if let Some(arr) = json["results"].as_array() {
                return arr
                    .iter()
                    .enumerate()
                    .filter_map(|(idx, r)| {
                        let lat = r["latitude"].as_f64()?;
                        let lon = r["longitude"].as_f64()?;
                        let name = r["name"].as_str().unwrap_or(trimmed).to_string();
                        let mut parts = vec![name.clone()];
                        if let Some(a2) = r["admin2"].as_str() {
                            if !parts.contains(&a2.to_string()) {
                                parts.push(a2.to_string());
                            }
                        }
                        if let Some(a1) = r["admin1"].as_str() {
                            if !parts.contains(&a1.to_string()) {
                                parts.push(a1.to_string());
                            }
                        }
                        Some(WeatherLocationCandidate {
                            id: format!("om_{}", r["id"].as_i64().unwrap_or(idx as i64)),
                            name,
                            display_name: parts.join(", "),
                            latitude: lat,
                            longitude: lon,
                        })
                    })
                    .collect();
            }
        }
    }

    Vec::new()
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            create_or_show_widget(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            let handle = app.handle().clone();

            // Build System Tray
            let open_main_i = MenuItem::with_id(&handle, "open_main", "Mở ứng dụng đầy đủ", true, None::<&str>)?;
            let toggle_widget_i = MenuItem::with_id(&handle, "toggle_widget", "Hiện / Ẩn Widget", true, None::<&str>)?;
            let open_att_i = MenuItem::with_id(&handle, "open_attendance", "Bảng chấm công & Xuất tháng", true, None::<&str>)?;
            let open_rep_i = MenuItem::with_id(&handle, "open_reports", "Quản lý Báo cáo & Nhắc việc", true, None::<&str>)?;
            let sep = PredefinedMenuItem::separator(&handle)?;
            let quit_i = MenuItem::with_id(&handle, "quit", "Thoát hoàn toàn", true, None::<&str>)?;

            let menu = Menu::with_items(
                &handle,
                &[&open_main_i, &toggle_widget_i, &open_att_i, &open_rep_i, &sep, &quit_i],
            )?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Lịch Chấm Công & Quản Lý Báo Cáo")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open_main" => create_or_show_main(app, Some("calendar".into())),
                    "toggle_widget" => {
                        let _ = toggle_widget(app.clone(), None);
                    }
                    "open_attendance" => create_or_show_main(app, Some("attendance".into())),
                    "open_reports" => create_or_show_main(app, Some("reports".into())),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        create_or_show_widget(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _ = tray_builder.build(app)?;

            // Open transparent horizontal Widget first on startup
            create_or_show_widget(&handle);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_data,
            save_data,
            export_excel_month,
            export_html_file,
            backup_json,
            restore_json,
            toggle_widget,
            set_widget_always_on_top,
            reset_widget_position,
            resize_widget,
            open_main_window,
            set_auto_launch,
            send_notification,
            fetch_weather,
            search_locations,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tauri application");
}
