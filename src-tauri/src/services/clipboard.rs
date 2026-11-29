use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

pub const CLIPBOARD_UPDATED_EVENT: &str = "clipboard://updated";
pub const MAX_CLIPBOARD_HISTORY: usize = 50;
const CLIPBOARD_HISTORY_FILE: &str = "clipboard_history.json";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ClipboardItemKind {
    Text,
    Links,
    Colors,
    Images,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ClipboardEntry {
    pub id: String,
    pub kind: ClipboardItemKind,
    pub title: String,
    pub preview: String,
    pub content: String,
    pub meta: String,
    pub hex: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub thumbnail_data_url: Option<String>,
    pub starred: bool,
    pub created_at_ms: u64,
}

static NEXT_CLIP_ID: AtomicU64 = AtomicU64::new(1);

pub fn current_timestamp_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn generate_entry_id(now_ms: u64) -> String {
    let seq = NEXT_CLIP_ID.fetch_add(1, Ordering::Relaxed);
    format!("clip-{now_ms}-{seq}")
}

/// Validates and normalizes a 3-, 6-, or 8-digit hex color string (e.g. `#f58`, `#F58220`, `#F58220CC`).
pub fn parse_hex_color(input: &str) -> Option<(String, String)> {
    let trimmed = input.trim();
    let hex_digits = trimmed.strip_prefix('#')?;
    let len = hex_digits.len();
    if len != 3 && len != 6 && len != 8 {
        return None;
    }
    if !hex_digits.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }

    let upper = format!("#{}", hex_digits.to_ascii_uppercase());
    let meta = if len == 6 {
        let r = u8::from_str_radix(&hex_digits[0..2], 16).ok()?;
        let g = u8::from_str_radix(&hex_digits[2..4], 16).ok()?;
        let b = u8::from_str_radix(&hex_digits[4..6], 16).ok()?;
        format!("RGB({r}, {g}, {b})")
    } else if len == 3 {
        let r = u8::from_str_radix(&hex_digits[0..1], 16).ok()? * 17;
        let g = u8::from_str_radix(&hex_digits[1..2], 16).ok()? * 17;
        let b = u8::from_str_radix(&hex_digits[2..3], 16).ok()? * 17;
        format!("RGB({r}, {g}, {b})")
    } else {
        "RGBA Hex".to_string()
    };

    Some((upper, meta))
}

/// Checks if a single-line string is a valid `http://` or `https://` URL and extracts `(host, path_preview)`.
pub fn parse_http_link(input: &str) -> Option<(String, String)> {
    let trimmed = input.trim();
    if trimmed.contains(char::is_whitespace) {
        return None;
    }
    let rest = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))?;
    if rest.is_empty() {
        return None;
    }

    let (host_port, path) = match rest.find(['/', '?', '#']) {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, ""),
    };
    let host = host_port.split(':').next().unwrap_or("").trim();
    if host.is_empty() || !host.contains('.') && host != "localhost" {
        return None;
    }

    let preview = if path.is_empty() || path == "/" {
        trimmed.to_string()
    } else {
        path.chars().take(80).collect()
    };

    Some((host.to_string(), preview))
}

/// Classifies copied text into `Colors`, `Links`, or `Text` and builds a `ClipboardEntry`.
pub fn classify_text_entry(raw: &str, now_ms: u64) -> Option<ClipboardEntry> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    let id = generate_entry_id(now_ms);

    if let Some((hex, meta)) = parse_hex_color(trimmed) {
        return Some(ClipboardEntry {
            id,
            kind: ClipboardItemKind::Colors,
            title: hex.clone(),
            preview: hex.clone(),
            content: hex.clone(),
            meta,
            hex: Some(hex),
            width: None,
            height: None,
            thumbnail_data_url: None,
            starred: false,
            created_at_ms: now_ms,
        });
    }

    if let Some((host, path_preview)) = parse_http_link(trimmed) {
        return Some(ClipboardEntry {
            id,
            kind: ClipboardItemKind::Links,
            title: host.clone(),
            preview: path_preview,
            content: trimmed.to_string(),
            meta: host,
            hex: None,
            width: None,
            height: None,
            thumbnail_data_url: None,
            starred: false,
            created_at_ms: now_ms,
        });
    }

    let first_line = trimmed
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .unwrap_or(trimmed);
    let title: String = first_line.chars().take(48).collect();
    let preview: String = trimmed.chars().take(180).collect();
    let word_count = trimmed.split_whitespace().count();
    let meta = if word_count == 1 {
        format!("{} chars", trimmed.chars().count())
    } else {
        format!("{word_count} words")
    };

    Some(ClipboardEntry {
        id,
        kind: ClipboardItemKind::Text,
        title,
        preview,
        content: raw.to_string(),
        meta,
        hex: None,
        width: None,
        height: None,
        thumbnail_data_url: None,
        starred: false,
        created_at_ms: now_ms,
    })
}

pub fn create_image_entry(
    width: u32,
    height: u32,
    thumbnail_data_url: Option<String>,
    now_ms: u64,
) -> ClipboardEntry {
    let label = format!("{width} × {height}");
    ClipboardEntry {
        id: generate_entry_id(now_ms),
        kind: ClipboardItemKind::Images,
        title: label.clone(),
        preview: label.clone(),
        content: label,
        meta: "Image".to_string(),
        hex: None,
        width: Some(width),
        height: Some(height),
        thumbnail_data_url,
        starred: false,
        created_at_ms: now_ms,
    }
}

/// Bounded clipboard history (max 50 items) with consecutive deduplication and pinned preservation.
#[derive(Debug)]
pub struct ClipboardHistory {
    max_items: usize,
    items: VecDeque<ClipboardEntry>,
}

impl Default for ClipboardHistory {
    fn default() -> Self {
        Self::new(MAX_CLIPBOARD_HISTORY)
    }
}

impl ClipboardHistory {
    pub fn new(max_items: usize) -> Self {
        Self {
            max_items: max_items.max(1),
            items: VecDeque::new(),
        }
    }

    /// Inserts a new entry at the front. Deduplicates consecutive identical copies.
    /// When at capacity, evicts the oldest unstarred item first to preserve pinned entries.
    pub fn push(&mut self, entry: ClipboardEntry) -> bool {
        if let Some(front) = self.items.front() {
            let same = front.kind == entry.kind
                && front.content == entry.content
                && front.thumbnail_data_url == entry.thumbnail_data_url;
            if same {
                return false;
            }
        }

        self.items.push_front(entry);

        while self.items.len() > self.max_items {
            if let Some(evict_idx) = self.items.iter().rposition(|item| !item.starred) {
                self.items.remove(evict_idx);
            } else {
                self.items.pop_back();
            }
        }

        true
    }

    pub fn toggle_pin(&mut self, id: &str) -> Option<bool> {
        let item = self.items.iter_mut().find(|e| e.id == id)?;
        item.starred = !item.starred;
        Some(item.starred)
    }

    pub fn delete(&mut self, id: &str) -> bool {
        if let Some(pos) = self.items.iter().position(|e| e.id == id) {
            self.items.remove(pos);
            true
        } else {
            false
        }
    }

    /// Clears all non-starred entries while preserving pinned/starred items.
    pub fn clear_unpinned(&mut self) -> usize {
        let before = self.items.len();
        self.items.retain(|e| e.starred);
        before.saturating_sub(self.items.len())
    }

    pub fn get_by_id(&self, id: &str) -> Option<&ClipboardEntry> {
        self.items.iter().find(|e| e.id == id)
    }

    pub fn list(&self) -> Vec<ClipboardEntry> {
        self.items.iter().cloned().collect()
    }

    pub fn len(&self) -> usize {
        self.items.len()
    }

    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }

    /// Returns persistable entries (`Text`, `Links`, `Colors`) excluding in-memory image thumbnails.
    pub fn persistable_items(&self) -> Vec<ClipboardEntry> {
        self.items
            .iter()
            .filter(|e| e.kind != ClipboardItemKind::Images)
            .cloned()
            .collect()
    }

    pub fn save_to_path(&self, path: &Path) -> Result<(), String> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("failed to create clipboard data dir: {e}"))?;
        }
        let json = serde_json::to_string_pretty(&self.persistable_items())
            .map_err(|e| format!("failed to serialize clipboard history: {e}"))?;
        fs::write(path, json).map_err(|e| format!("failed to write clipboard history: {e}"))
    }

    pub fn load_from_path(&mut self, path: &Path) {
        let Ok(raw) = fs::read_to_string(path) else {
            return;
        };
        let Ok(loaded) = serde_json::from_str::<Vec<ClipboardEntry>>(&raw) else {
            return;
        };
        self.items.clear();
        for item in loaded.into_iter().take(self.max_items) {
            self.items.push_back(item);
        }
    }
}

struct ClipboardShared {
    history: Mutex<ClipboardHistory>,
    storage_path: Mutex<Option<PathBuf>>,
    ignore_next_self_copy: AtomicBool,
    listener_hwnd: AtomicIsize,
}

impl Default for ClipboardShared {
    fn default() -> Self {
        Self {
            history: Mutex::new(ClipboardHistory::default()),
            storage_path: Mutex::new(None),
            ignore_next_self_copy: AtomicBool::new(false),
            listener_hwnd: AtomicIsize::new(0),
        }
    }
}

impl ClipboardShared {
    fn persist_locked(&self, hist: &ClipboardHistory) {
        if let Ok(path_guard) = self.storage_path.lock() {
            if let Some(path) = path_guard.as_ref() {
                let _ = hist.save_to_path(path);
            }
        }
    }
}

pub struct ClipboardMonitorState {
    shared: Arc<ClipboardShared>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl Default for ClipboardMonitorState {
    fn default() -> Self {
        Self {
            shared: Arc::new(ClipboardShared::default()),
            worker: Mutex::new(None),
        }
    }
}

#[cfg(windows)]
mod win_clipboard {
    use super::{
        classify_text_entry, create_image_entry, current_timestamp_ms, ClipboardEntry,
        ClipboardShared, CLIPBOARD_UPDATED_EVENT,
    };
    use base64::{engine::general_purpose::STANDARD, Engine as _};
    use std::ffi::c_void;
    use std::sync::atomic::Ordering;
    use std::sync::{Arc, OnceLock};
    use tauri::{AppHandle, Emitter};
    use windows::core::w;
    use windows::Win32::Foundation::{HANDLE, HGLOBAL, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::Graphics::Gdi::BITMAPINFOHEADER;
    use windows::Win32::System::DataExchange::{
        AddClipboardFormatListener, CloseClipboard, EmptyClipboard, GetClipboardData,
        IsClipboardFormatAvailable, OpenClipboard, RemoveClipboardFormatListener, SetClipboardData,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    use windows::Win32::System::Ole::{CF_DIB, CF_UNICODETEXT};
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW,
        PostMessageW, PostQuitMessage, RegisterClassW, TranslateMessage, HWND_MESSAGE, MSG,
        WM_CLIPBOARDUPDATE, WM_CLOSE, WM_DESTROY, WNDCLASSW,
    };

    struct ListenerContext {
        app: AppHandle,
        shared: Arc<ClipboardShared>,
    }

    static LISTENER_CTX: OnceLock<ListenerContext> = OnceLock::new();

    /// Downscales an uncompressed 24-bit or 32-bit `CF_DIB` buffer into a compact 24-bit BMP data URI
    /// (max 160 px wide) using zero external image crates.
    unsafe fn encode_dib_thumbnail(dib_ptr: *const u8) -> Option<(u32, u32, Option<String>)> {
        if dib_ptr.is_null() {
            return None;
        }
        let header = *(dib_ptr as *const BITMAPINFOHEADER);
        let width = header.biWidth.unsigned_abs();
        let height = header.biHeight.unsigned_abs();
        if width == 0 || height == 0 || width > 16_384 || height > 16_384 {
            return None;
        }

        // Only build thumbnail for standard uncompressed 24-bit or 32-bit DIBs
        let bpp = header.biBitCount;
        if header.biCompression != 0 || (bpp != 24 && bpp != 32) {
            return Some((width, height, None));
        }

        let max_dim: u32 = 160;
        let (tw, th) = if width > max_dim || height > max_dim {
            if width >= height {
                let new_h = ((height as f64 * max_dim as f64) / width as f64)
                    .round()
                    .max(1.0) as u32;
                (max_dim, new_h)
            } else {
                let new_w = ((width as f64 * max_dim as f64) / height as f64)
                    .round()
                    .max(1.0) as u32;
                (new_w, max_dim)
            }
        } else {
            (width, height)
        };

        let bytes_per_pixel = (bpp / 8) as usize;
        let src_stride = ((width as usize * bytes_per_pixel) + 3) & !3;
        let top_down = header.biHeight < 0;
        let pixel_offset = header.biSize as usize;
        let src_pixels = dib_ptr.add(pixel_offset);

        let dst_stride = ((tw as usize * 3) + 3) & !3;
        let img_size = dst_stride * th as usize;
        let file_size = 14 + 40 + img_size;
        let mut bmp = Vec::with_capacity(file_size);

        // BITMAPFILEHEADER (14 bytes)
        bmp.extend_from_slice(b"BM");
        bmp.extend_from_slice(&(file_size as u32).to_le_bytes());
        bmp.extend_from_slice(&0u16.to_le_bytes());
        bmp.extend_from_slice(&0u16.to_le_bytes());
        bmp.extend_from_slice(&54u32.to_le_bytes());

        // BITMAPINFOHEADER (40 bytes, bottom-up 24-bit)
        bmp.extend_from_slice(&40u32.to_le_bytes());
        bmp.extend_from_slice(&(tw as i32).to_le_bytes());
        bmp.extend_from_slice(&(th as i32).to_le_bytes());
        bmp.extend_from_slice(&1u16.to_le_bytes());
        bmp.extend_from_slice(&24u16.to_le_bytes());
        bmp.extend_from_slice(&0u32.to_le_bytes());
        bmp.extend_from_slice(&(img_size as u32).to_le_bytes());
        bmp.extend_from_slice(&2835i32.to_le_bytes());
        bmp.extend_from_slice(&2835i32.to_le_bytes());
        bmp.extend_from_slice(&0u32.to_le_bytes());
        bmp.extend_from_slice(&0u32.to_le_bytes());

        // Nearest-neighbor downscale (bottom-up rows)
        for dy in 0..th {
            let src_y_from_top = ((th - 1 - dy) as u64 * height as u64 / th as u64) as usize;
            let src_row_idx = if top_down {
                src_y_from_top
            } else {
                (height as usize - 1).saturating_sub(src_y_from_top)
            };
            let row_ptr = src_pixels.add(src_row_idx * src_stride);

            for dx in 0..tw {
                let src_x = (dx as u64 * width as u64 / tw as u64) as usize;
                let px = row_ptr.add(src_x * bytes_per_pixel);
                bmp.push(*px);
                bmp.push(*px.add(1));
                bmp.push(*px.add(2));
            }
            let pad = dst_stride - (tw as usize * 3);
            for _ in 0..pad {
                bmp.push(0);
            }
        }

        let data_url = format!("data:image/bmp;base64,{}", STANDARD.encode(&bmp));
        Some((width, height, Some(data_url)))
    }

    fn read_clipboard_entry() -> Option<ClipboardEntry> {
        unsafe {
            // Brief retry if another app momentarily holds the clipboard lock
            let mut opened = false;
            for _ in 0..3 {
                if OpenClipboard(None).is_ok() {
                    opened = true;
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(15));
            }
            if !opened {
                return None;
            }

            let now_ms = current_timestamp_ms();
            let mut result: Option<ClipboardEntry> = None;

            if IsClipboardFormatAvailable(CF_UNICODETEXT.0 as u32).is_ok() {
                if let Ok(handle) = GetClipboardData(CF_UNICODETEXT.0 as u32) {
                    let hglobal = HGLOBAL(handle.0);
                    let ptr = GlobalLock(hglobal) as *const u16;
                    if !ptr.is_null() {
                        let mut len = 0usize;
                        while len < 65_536 && *ptr.add(len) != 0 {
                            len += 1;
                        }
                        let slice = std::slice::from_raw_parts(ptr, len);
                        let text = String::from_utf16_lossy(slice);
                        let _ = GlobalUnlock(hglobal);
                        result = classify_text_entry(&text, now_ms);
                    }
                }
            } else if IsClipboardFormatAvailable(CF_DIB.0 as u32).is_ok() {
                if let Ok(handle) = GetClipboardData(CF_DIB.0 as u32) {
                    let hglobal = HGLOBAL(handle.0);
                    let ptr = GlobalLock(hglobal) as *const u8;
                    if !ptr.is_null() {
                        if let Some((w, h, thumb)) = encode_dib_thumbnail(ptr) {
                            result = Some(create_image_entry(w, h, thumb, now_ms));
                        }
                        let _ = GlobalUnlock(hglobal);
                    }
                }
            }

            let _ = CloseClipboard();
            result
        }
    }

    pub fn write_text_to_clipboard(text: &str) -> Result<bool, String> {
        unsafe {
            let mut opened = false;
            for _ in 0..3 {
                if OpenClipboard(None).is_ok() {
                    opened = true;
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(15));
            }
            if !opened {
                return Err("failed to open Windows clipboard".to_string());
            }

            let _ = EmptyClipboard();
            let utf16: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
            let byte_len = utf16.len() * std::mem::size_of::<u16>();

            let hmem = match GlobalAlloc(GMEM_MOVEABLE, byte_len) {
                Ok(h) => h,
                Err(e) => {
                    let _ = CloseClipboard();
                    return Err(format!("GlobalAlloc failed: {e}"));
                }
            };

            let dst = GlobalLock(hmem) as *mut u16;
            if dst.is_null() {
                let _ = CloseClipboard();
                return Err("GlobalLock failed".to_string());
            }
            std::ptr::copy_nonoverlapping(utf16.as_ptr(), dst, utf16.len());
            let _ = GlobalUnlock(hmem);

            let set_res = SetClipboardData(CF_UNICODETEXT.0 as u32, Some(HANDLE(hmem.0)));
            let _ = CloseClipboard();

            set_res
                .map(|_| true)
                .map_err(|e| format!("SetClipboardData failed: {e}"))
        }
    }

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        match msg {
            WM_CLIPBOARDUPDATE => {
                if let Some(ctx) = LISTENER_CTX.get() {
                    if ctx.shared.ignore_next_self_copy.swap(false, Ordering::AcqRel) {
                        return LRESULT(0);
                    }
                    if let Some(entry) = read_clipboard_entry() {
                        let maybe_list = {
                            if let Ok(mut hist) = ctx.shared.history.lock() {
                                if hist.push(entry) {
                                    ctx.shared.persist_locked(&hist);
                                    Some(hist.list())
                                } else {
                                    None
                                }
                            } else {
                                None
                            }
                        };
                        if let Some(list) = maybe_list {
                            let _ = ctx.app.emit(CLIPBOARD_UPDATED_EVENT, &list);
                        }
                    }
                }
                LRESULT(0)
            }
            WM_CLOSE => {
                let _ = RemoveClipboardFormatListener(hwnd);
                let _ = DestroyWindow(hwnd);
                LRESULT(0)
            }
            WM_DESTROY => {
                PostQuitMessage(0);
                LRESULT(0)
            }
            _ => DefWindowProcW(hwnd, msg, wparam, lparam),
        }
    }

    pub fn run_listener_loop(app: AppHandle, shared: Arc<ClipboardShared>) {
        let _ = LISTENER_CTX.set(ListenerContext {
            app,
            shared: Arc::clone(&shared),
        });

        unsafe {
            let hmodule = GetModuleHandleW(None).unwrap_or_default();
            let class_name = w!("VortexClipboardListenerWindow");
            let wc = WNDCLASSW {
                lpfnWndProc: Some(wnd_proc),
                hInstance: HINSTANCE(hmodule.0),
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassW(&wc);

            let Ok(hwnd) = CreateWindowExW(
                Default::default(),
                class_name,
                w!("VORTEX Clipboard Listener"),
                Default::default(),
                0,
                0,
                0,
                0,
                Some(HWND_MESSAGE),
                None,
                Some(HINSTANCE(hmodule.0)),
                None as Option<*const c_void>,
            ) else {
                return;
            };

            shared
                .listener_hwnd
                .store(hwnd.0 as isize, Ordering::Release);

            if AddClipboardFormatListener(hwnd).is_err() {
                let _ = DestroyWindow(hwnd);
                shared.listener_hwnd.store(0, Ordering::Release);
                return;
            }

            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }

            shared.listener_hwnd.store(0, Ordering::Release);
        }
    }

    pub fn stop_listener_window(hwnd_raw: isize) {
        if hwnd_raw != 0 {
            unsafe {
                let hwnd = HWND(hwnd_raw as *mut c_void);
                let _ = PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0));
            }
        }
    }
}

pub fn start_clipboard_monitor(app: &AppHandle) {
    let state = app.state::<ClipboardMonitorState>();

    // Configure persistence path & load existing text/link/color history
    if let Ok(app_data_dir) = app.path().app_data_dir() {
        let path = app_data_dir.join(CLIPBOARD_HISTORY_FILE);
        if let Ok(mut guard) = state.shared.storage_path.lock() {
            *guard = Some(path.clone());
        }
        if let Ok(mut hist) = state.shared.history.lock() {
            hist.load_from_path(&path);
        }
    }

    let mut slot = match state.worker.lock() {
        Ok(g) => g,
        Err(p) => p.into_inner(),
    };
    if slot.is_some() {
        return;
    }

    let shared = Arc::clone(&state.shared);
    let app_handle = app.clone();

    let handle = thread::Builder::new()
        .name("vortex-clipboard-monitor".to_string())
        .spawn(move || {
            #[cfg(windows)]
            win_clipboard::run_listener_loop(app_handle, shared);

            #[cfg(not(windows))]
            {
                let _ = (app_handle, shared);
            }
        });

    if let Ok(join_handle) = handle {
        *slot = Some(join_handle);
    }
}

pub fn shutdown_clipboard_monitor(app: &AppHandle) {
    let state = app.state::<ClipboardMonitorState>();
    let hwnd_raw = state.shared.listener_hwnd.load(Ordering::Acquire);

    #[cfg(windows)]
    win_clipboard::stop_listener_window(hwnd_raw);
    #[cfg(not(windows))]
    let _ = hwnd_raw;

    let maybe_handle = {
        let mut slot = match state.worker.lock() {
            Ok(g) => g,
            Err(p) => p.into_inner(),
        };
        slot.take()
    };

    if let Some(handle) = maybe_handle {
        let _ = handle.join();
    }
}

pub fn get_clipboard_history(app: &AppHandle) -> Result<Vec<ClipboardEntry>, String> {
    let state = app.state::<ClipboardMonitorState>();
    let hist = state
        .shared
        .history
        .lock()
        .map_err(|_| "failed to lock clipboard history".to_string())?;
    Ok(hist.list())
}

pub fn copy_clipboard_item(app: &AppHandle, id: &str) -> Result<bool, String> {
    let state = app.state::<ClipboardMonitorState>();
    let content = {
        let hist = state
            .shared
            .history
            .lock()
            .map_err(|_| "failed to lock clipboard history".to_string())?;
        let Some(entry) = hist.get_by_id(id) else {
            return Ok(false);
        };
        if entry.kind == ClipboardItemKind::Images {
            return Ok(false);
        }
        entry.content.clone()
    };

    // Flag self-copy so WM_CLIPBOARDUPDATE ignores our own write
    state
        .shared
        .ignore_next_self_copy
        .store(true, Ordering::Release);

    #[cfg(windows)]
    let res = win_clipboard::write_text_to_clipboard(&content);
    #[cfg(not(windows))]
    let res: Result<bool, String> = {
        let _ = content;
        Ok(true)
    };

    if res.is_err() {
        state
            .shared
            .ignore_next_self_copy
            .store(false, Ordering::Release);
    }
    res
}

pub fn toggle_pin_clipboard_item(app: &AppHandle, id: &str) -> Result<Vec<ClipboardEntry>, String> {
    let state = app.state::<ClipboardMonitorState>();
    let list = {
        let mut hist = state
            .shared
            .history
            .lock()
            .map_err(|_| "failed to lock clipboard history".to_string())?;
        hist.toggle_pin(id);
        state.shared.persist_locked(&hist);
        hist.list()
    };
    let _ = app.emit(CLIPBOARD_UPDATED_EVENT, &list);
    Ok(list)
}

pub fn delete_clipboard_item(app: &AppHandle, id: &str) -> Result<Vec<ClipboardEntry>, String> {
    let state = app.state::<ClipboardMonitorState>();
    let list = {
        let mut hist = state
            .shared
            .history
            .lock()
            .map_err(|_| "failed to lock clipboard history".to_string())?;
        hist.delete(id);
        state.shared.persist_locked(&hist);
        hist.list()
    };
    let _ = app.emit(CLIPBOARD_UPDATED_EVENT, &list);
    Ok(list)
}

pub fn clear_clipboard_history(app: &AppHandle) -> Result<Vec<ClipboardEntry>, String> {
    let state = app.state::<ClipboardMonitorState>();
    let list = {
        let mut hist = state
            .shared
            .history
            .lock()
            .map_err(|_| "failed to lock clipboard history".to_string())?;
        hist.clear_unpinned();
        state.shared.persist_locked(&hist);
        hist.list()
    };
    let _ = app.emit(CLIPBOARD_UPDATED_EVENT, &list);
    Ok(list)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_text_links_and_hex_colors_accurately() {
        let color3 = classify_text_entry("#f58", 1000).unwrap();
        assert_eq!(color3.kind, ClipboardItemKind::Colors);
        assert_eq!(color3.hex.as_deref(), Some("#F58"));

        let color6 = classify_text_entry("  #f58220 ", 1001).unwrap();
        assert_eq!(color6.kind, ClipboardItemKind::Colors);
        assert_eq!(color6.hex.as_deref(), Some("#F58220"));
        assert_eq!(color6.meta, "RGB(245, 130, 32)");

        let color8 = classify_text_entry("#F58220CC", 1002).unwrap();
        assert_eq!(color8.kind, ClipboardItemKind::Colors);

        let link = classify_text_entry("https://github.com/tauri-apps/tauri", 1003).unwrap();
        assert_eq!(link.kind, ClipboardItemKind::Links);
        assert_eq!(link.title, "github.com");
        assert_eq!(link.preview, "/tauri-apps/tauri");

        let text = classify_text_entry("Meeting moved to noon today", 1004).unwrap();
        assert_eq!(text.kind, ClipboardItemKind::Text);
        assert_eq!(text.meta, "5 words");

        // Invalid hex or whitespace-only returns Text / None
        assert!(classify_text_entry("   ", 1005).is_none());
        let not_color = classify_text_entry("#ZZZZZZ", 1006).unwrap();
        assert_eq!(not_color.kind, ClipboardItemKind::Text);
    }

    #[test]
    fn deduplicates_consecutive_copies_enforces_50_cap_and_preserves_pinned() {
        let mut hist = ClipboardHistory::new(MAX_CLIPBOARD_HISTORY);

        let e1 = classify_text_entry("hello world", 1000).unwrap();
        let e1_dup = classify_text_entry("hello world", 1001).unwrap();
        assert!(hist.push(e1.clone()));
        assert!(!hist.push(e1_dup)); // consecutive duplicate ignored
        assert_eq!(hist.len(), 1);

        // Pin the very first entry
        assert_eq!(hist.toggle_pin(&e1.id), Some(true));

        // Push 55 more unique entries -> cap stays at 50 AND pinned entry survives!
        for i in 0..55 {
            let item = classify_text_entry(&format!("entry number {i}"), 2000 + i).unwrap();
            assert!(hist.push(item));
        }
        assert_eq!(hist.len(), MAX_CLIPBOARD_HISTORY);
        assert!(hist.get_by_id(&e1.id).is_some());

        // Clear removes all unpinned items while preserving pinned entry
        let cleared = hist.clear_unpinned();
        assert_eq!(cleared, MAX_CLIPBOARD_HISTORY - 1);
        assert_eq!(hist.len(), 1);
        assert!(hist.get_by_id(&e1.id).unwrap().starred);
    }
}
