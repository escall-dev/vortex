use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

pub const AI_USAGE_UPDATED_EVENT: &str = "ai://usage-updated";
pub const AI_USAGE_POLL_INTERVAL_MS: u64 = 30_000;

const FIVE_HOURS_MS: u64 = 5 * 60 * 60 * 1000;
const SEVEN_DAYS_MS: u64 = 7 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS: u64 = 24 * 60 * 60 * 1000;

/// Sensible local reference ceilings for progress bars (5M / 5h, 50M / 7d).
const FIVE_HOUR_REF_TOKENS: u64 = 5_000_000;
const WEEKLY_REF_TOKENS: u64 = 50_000_000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AntigravityUsageSnapshot {
    pub detected: bool,
    pub log_root: String,
    pub active_model: Option<String>,
    pub tokens_today: u64,
    pub input_tokens_today: u64,
    pub output_tokens_today: u64,
    pub cache_read_tokens_today: u64,
    pub tokens_5h: u64,
    pub tokens_7d: u64,
    pub sessions_today: u32,
    pub turns_today: u32,
    pub five_hour_percent: u8,
    pub weekly_percent: u8,
    pub reset_estimate_ms: Option<u64>,
    pub updated_at_ms: u64,
}

impl Default for AntigravityUsageSnapshot {
    fn default() -> Self {
        Self {
            detected: false,
            log_root: String::new(),
            active_model: None,
            tokens_today: 0,
            input_tokens_today: 0,
            output_tokens_today: 0,
            cache_read_tokens_today: 0,
            tokens_5h: 0,
            tokens_7d: 0,
            sessions_today: 0,
            turns_today: 0,
            five_hour_percent: 0,
            weekly_percent: 0,
            reset_estimate_ms: None,
            updated_at_ms: 0,
        }
    }
}

#[derive(Debug, Clone)]
pub struct ParsedTokenRecord {
    pub timestamp_ms: u64,
    pub session_id: String,
    pub model: Option<String>,
    pub input_tokens: u64,
    pub output_tokens: u64,
    pub cache_read_tokens: u64,
}

impl ParsedTokenRecord {
    /// Active non-cached tokens (`input + output`). Prompt-cache reads are tracked separately
    /// so repeated context cache hits do not inflate 5-hour or 7-day usage windows to 100%.
    pub fn active_tokens(&self) -> u64 {
        self.input_tokens.saturating_add(self.output_tokens)
    }
}

#[derive(Debug, Default)]
struct CachedFileState {
    modified: Option<SystemTime>,
    byte_offset: u64,
    records: Vec<ParsedTokenRecord>,
}

#[derive(Debug, Default)]
pub struct TranscriptScanCache {
    files: HashMap<PathBuf, CachedFileState>,
}

/// Parses an ISO-8601 UTC timestamp like `2026-11-29T07:08:56Z` or `2026-11-29T07:08:56.123Z`
/// into Unix epoch milliseconds using pure standard library math (zero external date crates).
pub fn parse_iso8601_utc_ms(s: &str) -> Option<u64> {
    let trimmed = s.trim();
    if trimmed.len() < 19 {
        return None;
    }
    let bytes = trimmed.as_bytes();
    if bytes[4] != b'-' || bytes[7] != b'-' || (bytes[10] != b'T' && bytes[10] != b' ') {
        return None;
    }
    let year: i64 = trimmed[0..4].parse().ok()?;
    let month: u32 = trimmed[5..7].parse().ok()?;
    let day: u32 = trimmed[8..10].parse().ok()?;
    let hour: u32 = trimmed[11..13].parse().ok()?;
    let minute: u32 = trimmed[14..16].parse().ok()?;
    let second: u32 = trimmed[17..19].parse().ok()?;

    if !(1..=12).contains(&month)
        || !(1..=31).contains(&day)
        || hour > 23
        || minute > 59
        || second > 60
    {
        return None;
    }

    let days = days_from_civil(year, month, day)?;
    let secs = days
        .checked_mul(86_400)?
        .checked_add((hour as i64) * 3600 + (minute as i64) * 60 + (second as i64))?;
    if secs < 0 {
        return None;
    }
    Some((secs as u64).saturating_mul(1000))
}

/// Howard Hinnant's civil-from-days inverse: returns days since 1970-01-01.
fn days_from_civil(year: i64, month: u32, day: u32) -> Option<i64> {
    let y = if month <= 2 { year - 1 } else { year };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = (y - era * 400) as u64;
    let m = month as u64;
    let d = day as u64;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some(era * 146_097 + (doe as i64) - 719_468)
}

/// Formats raw Antigravity model identifiers (e.g. `gemini-4-neon-medium`) into clean display names.
pub fn format_model_name(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return "Antigravity".to_string();
    }
    let parts: Vec<String> = trimmed
        .split(['-', '_'])
        .filter(|p| !p.is_empty())
        .map(|part| {
            let mut chars = part.chars();
            match chars.next() {
                Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
                None => String::new(),
            }
        })
        .collect();
    if parts.is_empty() {
        "Antigravity".to_string()
    } else {
        parts.join(" ")
    }
}

/// Parses a single Antigravity `transcript.jsonl` line into a `ParsedTokenRecord` if it contains
/// token usage metrics. Malformed lines return `None` cleanly.
pub fn parse_antigravity_jsonl_line(line: &str, session_id: &str) -> Option<ParsedTokenRecord> {
    let trimmed = line.trim();
    if trimmed.is_empty() || !trimmed.starts_with('{') {
        return None;
    }
    let val: Value = serde_json::from_str(trimmed).ok()?;

    let input_tokens = val.get("input_tokens").and_then(|v| v.as_u64()).unwrap_or(0);
    let output_tokens = val.get("output_tokens").and_then(|v| v.as_u64()).unwrap_or(0);
    let cache_read_tokens = val
        .get("cache_read_tokens")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);

    if input_tokens == 0 && output_tokens == 0 && cache_read_tokens == 0 {
        return None;
    }

    let timestamp_ms = val
        .get("created_at")
        .and_then(|v| v.as_str())
        .and_then(parse_iso8601_utc_ms)?;

    let model = val
        .get("model")
        .and_then(|v| v.as_str())
        .map(format_model_name);

    Some(ParsedTokenRecord {
        timestamp_ms,
        session_id: session_id.to_string(),
        model,
        input_tokens,
        output_tokens,
        cache_read_tokens,
    })
}

pub fn resolve_antigravity_brain_dir() -> PathBuf {
    if let Ok(custom) = std::env::var("ANTIGRAVITY_HOME") {
        let p = PathBuf::from(custom);
        if p.file_name().and_then(|n| n.to_str()) == Some("brain") {
            return p;
        }
        return p.join("brain");
    }
    let home = std::env::var("USERPROFILE")
        .or_else(|_| std::env::var("HOME"))
        .unwrap_or_default();
    PathBuf::from(home)
        .join(".gemini")
        .join("antigravity")
        .join("brain")
}

pub fn current_timestamp_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Incrementally scans Antigravity brain transcript files using mtime + byte-offset caching.
pub fn scan_antigravity_dir(
    brain_dir: &Path,
    cache: &mut TranscriptScanCache,
    now_ms: u64,
) -> AntigravityUsageSnapshot {
    let log_root = brain_dir.to_string_lossy().to_string();
    if !brain_dir.exists() || !brain_dir.is_dir() {
        return AntigravityUsageSnapshot {
            detected: false,
            log_root,
            updated_at_ms: now_ms,
            ..Default::default()
        };
    }

    let cutoff_7d = now_ms.saturating_sub(SEVEN_DAYS_MS);
    let mut seen_paths = HashSet::new();

    if let Ok(entries) = fs::read_dir(brain_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let session_id = entry.file_name().to_string_lossy().to_string();
            let transcript_path = path
                .join(".system_generated")
                .join("logs")
                .join("transcript.jsonl");

            let Ok(meta) = fs::metadata(&transcript_path) else {
                continue;
            };
            let modified = meta.modified().ok();
            let file_len = meta.len();

            // Skip files older than 7 days to keep RAM & disk I/O tiny
            if let Some(mtime) = modified {
                let mtime_ms = mtime
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);
                if mtime_ms < cutoff_7d {
                    continue;
                }
            }

            seen_paths.insert(transcript_path.clone());

            let entry_cache = cache.files.entry(transcript_path.clone()).or_default();
            let unchanged = entry_cache.modified == modified && entry_cache.byte_offset == file_len;
            if unchanged {
                continue;
            }

            // If file shrank/rotated, reset and re-read from byte 0
            if file_len < entry_cache.byte_offset {
                entry_cache.byte_offset = 0;
                entry_cache.records.clear();
            }

            if let Ok(mut file) = File::open(&transcript_path) {
                if file.seek(SeekFrom::Start(entry_cache.byte_offset)).is_ok() {
                    let mut reader = BufReader::new(file);
                    let mut line = String::new();
                    let mut consumed = entry_cache.byte_offset;

                    while let Ok(bytes_read) = reader.read_line(&mut line) {
                        if bytes_read == 0 {
                            break;
                        }
                        consumed = consumed.saturating_add(bytes_read as u64);
                        if let Some(rec) = parse_antigravity_jsonl_line(&line, &session_id) {
                            entry_cache.records.push(rec);
                        }
                        line.clear();
                    }

                    entry_cache.byte_offset = consumed;
                    entry_cache.modified = modified;
                }
            }
        }
    }

    // Evict removed/stale files from cache
    cache.files.retain(|path, _| seen_paths.contains(path));

    aggregate_records(cache, &log_root, now_ms)
}

fn aggregate_records(
    cache: &TranscriptScanCache,
    log_root: &str,
    now_ms: u64,
) -> AntigravityUsageSnapshot {
    let start_of_day_ms = now_ms - (now_ms % ONE_DAY_MS);
    let cutoff_5h = now_ms.saturating_sub(FIVE_HOURS_MS);
    let cutoff_7d = now_ms.saturating_sub(SEVEN_DAYS_MS);

    let mut input_today: u64 = 0;
    let mut output_today: u64 = 0;
    let mut cache_today: u64 = 0;
    let mut tokens_5h: u64 = 0;
    let mut tokens_7d: u64 = 0;
    let mut turns_today: u32 = 0;
    let mut sessions_today_set: HashSet<&str> = HashSet::new();
    let mut earliest_5h_ts: Option<u64> = None;
    let mut latest_model: Option<(u64, &str)> = None;

    for file_state in cache.files.values() {
        for rec in &file_state.records {
            let active = rec.active_tokens();

            if rec.timestamp_ms >= cutoff_7d {
                tokens_7d = tokens_7d.saturating_add(active);
            }
            if rec.timestamp_ms >= cutoff_5h {
                tokens_5h = tokens_5h.saturating_add(active);
                earliest_5h_ts = Some(match earliest_5h_ts {
                    Some(prev) => prev.min(rec.timestamp_ms),
                    None => rec.timestamp_ms,
                });
            }
            if rec.timestamp_ms >= start_of_day_ms {
                input_today = input_today.saturating_add(rec.input_tokens);
                output_today = output_today.saturating_add(rec.output_tokens);
                cache_today = cache_today.saturating_add(rec.cache_read_tokens);
                turns_today = turns_today.saturating_add(1);
                sessions_today_set.insert(rec.session_id.as_str());
            }
            if let Some(model) = rec.model.as_deref() {
                let replace = match latest_model {
                    Some((ts, _)) => rec.timestamp_ms >= ts,
                    None => true,
                };
                if replace {
                    latest_model = Some((rec.timestamp_ms, model));
                }
            }
        }
    }

    let tokens_today = input_today.saturating_add(output_today);
    let five_hour_percent = (((tokens_5h as f64) / (FIVE_HOUR_REF_TOKENS as f64)) * 100.0)
        .round()
        .clamp(0.0, 100.0) as u8;
    let weekly_percent = (((tokens_7d as f64) / (WEEKLY_REF_TOKENS as f64)) * 100.0)
        .round()
        .clamp(0.0, 100.0) as u8;
    let reset_estimate_ms = earliest_5h_ts.map(|ts| ts.saturating_add(FIVE_HOURS_MS));

    AntigravityUsageSnapshot {
        detected: true,
        log_root: log_root.to_string(),
        active_model: latest_model.map(|(_, m)| m.to_string()),
        tokens_today,
        input_tokens_today: input_today,
        output_tokens_today: output_today,
        cache_read_tokens_today: cache_today,
        tokens_5h,
        tokens_7d,
        sessions_today: sessions_today_set.len() as u32,
        turns_today,
        five_hour_percent,
        weekly_percent,
        reset_estimate_ms,
        updated_at_ms: now_ms,
    }
}

struct AiUsageShared {
    visible: Mutex<bool>,
    cache: Mutex<TranscriptScanCache>,
    wakeup: Condvar,
    shutdown: AtomicBool,
}

impl Default for AiUsageShared {
    fn default() -> Self {
        Self {
            visible: Mutex::new(true),
            cache: Mutex::new(TranscriptScanCache::default()),
            wakeup: Condvar::new(),
            shutdown: AtomicBool::new(false),
        }
    }
}

pub struct AiUsageMonitorState {
    shared: Arc<AiUsageShared>,
    worker: Mutex<Option<JoinHandle<()>>>,
}

impl Default for AiUsageMonitorState {
    fn default() -> Self {
        Self {
            shared: Arc::new(AiUsageShared::default()),
            worker: Mutex::new(None),
        }
    }
}

pub fn get_snapshot(app: &AppHandle) -> Result<AntigravityUsageSnapshot, String> {
    let state = app.state::<AiUsageMonitorState>();
    let brain_dir = resolve_antigravity_brain_dir();
    let now_ms = current_timestamp_ms();
    let mut cache = state
        .shared
        .cache
        .lock()
        .map_err(|_| "failed to lock ai usage cache".to_string())?;
    Ok(scan_antigravity_dir(&brain_dir, &mut cache, now_ms))
}

pub fn notify_visibility_change(app: &AppHandle, visible: bool) {
    let state = app.state::<AiUsageMonitorState>();
    let mut vis = match state.shared.visible.lock() {
        Ok(g) => g,
        Err(p) => p.into_inner(),
    };
    if *vis != visible {
        *vis = visible;
        state.shared.wakeup.notify_all();
    }
}

pub fn start_ai_usage_monitor(app: &AppHandle) {
    let state = app.state::<AiUsageMonitorState>();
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
        .name("vortex-ai-usage-monitor".to_string())
        .spawn(move || {
            let brain_dir = resolve_antigravity_brain_dir();

            loop {
                if shared.shutdown.load(Ordering::Acquire) {
                    break;
                }

                // Pause completely when island is in BUMP or HIDDEN mode
                let is_visible = {
                    let mut vis = match shared.visible.lock() {
                        Ok(g) => g,
                        Err(p) => p.into_inner(),
                    };
                    while !*vis && !shared.shutdown.load(Ordering::Acquire) {
                        vis = match shared.wakeup.wait(vis) {
                            Ok(g) => g,
                            Err(p) => p.into_inner(),
                        };
                    }
                    *vis
                };

                if shared.shutdown.load(Ordering::Acquire) {
                    break;
                }

                if is_visible {
                    let now_ms = current_timestamp_ms();
                    let snapshot = {
                        let mut cache = match shared.cache.lock() {
                            Ok(g) => g,
                            Err(p) => p.into_inner(),
                        };
                        scan_antigravity_dir(&brain_dir, &mut cache, now_ms)
                    };
                    let _ = app_handle.emit(AI_USAGE_UPDATED_EVENT, &snapshot);
                }

                let vis = match shared.visible.lock() {
                    Ok(g) => g,
                    Err(p) => p.into_inner(),
                };
                if shared.shutdown.load(Ordering::Acquire) {
                    break;
                }
                drop(
                    shared
                        .wakeup
                        .wait_timeout(vis, Duration::from_millis(AI_USAGE_POLL_INTERVAL_MS)),
                );
            }
        });

    if let Ok(join_handle) = handle {
        *slot = Some(join_handle);
    }
}

pub fn shutdown_ai_usage_monitor(app: &AppHandle) {
    let state = app.state::<AiUsageMonitorState>();
    state.shared.shutdown.store(true, Ordering::Release);
    state.shared.wakeup.notify_all();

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

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn parses_valid_antigravity_jsonl_line_and_recovers_from_malformed_lines() {
        let valid = r#"{"step_index":1,"source":"MODEL","type":"PLANNER_RESPONSE","created_at":"2026-11-29T07:08:56Z","model":"gemini-4-neon-medium","input_tokens":27686,"cache_read_tokens":12000,"output_tokens":535}"#;
        let rec = parse_antigravity_jsonl_line(valid, "conv-1").expect("should parse valid line");
        assert_eq!(rec.input_tokens, 27_686);
        assert_eq!(rec.cache_read_tokens, 12_000);
        assert_eq!(rec.output_tokens, 535);
        assert_eq!(rec.active_tokens(), 28_221);
        assert_eq!(rec.model.as_deref(), Some("Gemini 4 Neon Medium"));

        // Malformed / non-token lines return None cleanly without panicking
        assert!(parse_antigravity_jsonl_line("{not valid json", "conv-1").is_none());
        assert!(parse_antigravity_jsonl_line("", "conv-1").is_none());
        assert!(parse_antigravity_jsonl_line(r#"{"type":"USER_INPUT","content":"hi"}"#, "conv-1").is_none());
    }

    #[test]
    fn handles_missing_directory_gracefully() {
        let missing = PathBuf::from("C:\\nonexistent_vortex_antigravity_dir_99999");
        let mut cache = TranscriptScanCache::default();
        let snap = scan_antigravity_dir(&missing, &mut cache, 1_795_940_000_000);
        assert!(!snap.detected);
        assert_eq!(snap.tokens_today, 0);
        assert_eq!(snap.tokens_5h, 0);
        assert_eq!(snap.tokens_7d, 0);
    }

    #[test]
    fn incrementally_scans_temp_antigravity_transcripts_and_caches_offsets() {
        let tmp = std::env::temp_dir().join(format!(
            "vortex_agy_test_{}",
            current_timestamp_ms()
        ));
        let log_dir = tmp
            .join("session-alpha")
            .join(".system_generated")
            .join("logs");
        fs::create_dir_all(&log_dir).unwrap();
        let transcript = log_dir.join("transcript.jsonl");

        // 2026-11-29T09:00:00Z
        let now_ms = parse_iso8601_utc_ms("2026-11-29T09:00:00Z").unwrap();
        {
            let mut f = File::create(&transcript).unwrap();
            writeln!(
                f,
                r#"{{"type":"PLANNER_RESPONSE","created_at":"2026-11-29T07:30:00Z","model":"gemini-4-neon-medium","input_tokens":10000,"cache_read_tokens":5000,"output_tokens":500}}"#
            )
            .unwrap();
            writeln!(f, "{{corrupted line that must be skipped").unwrap();
        }

        let mut cache = TranscriptScanCache::default();
        let snap1 = scan_antigravity_dir(&tmp, &mut cache, now_ms);
        assert!(snap1.detected);
        assert_eq!(snap1.tokens_today, 10_500);
        assert_eq!(snap1.tokens_5h, 10_500);
        assert_eq!(snap1.cache_read_tokens_today, 5_000);
        assert_eq!(snap1.sessions_today, 1);
        assert_eq!(snap1.turns_today, 1);
        assert_eq!(snap1.active_model.as_deref(), Some("Gemini 4 Neon Medium"));

        // Append a second turn and verify incremental read picks up only new bytes
        {
            let mut f = fs::OpenOptions::new().append(true).open(&transcript).unwrap();
            writeln!(
                f,
                r#"{{"type":"PLANNER_RESPONSE","created_at":"2026-11-29T08:45:00Z","model":"gemini-4-neon-medium","input_tokens":20000,"cache_read_tokens":0,"output_tokens":1000}}"#
            )
            .unwrap();
        }

        let snap2 = scan_antigravity_dir(&tmp, &mut cache, now_ms);
        assert_eq!(snap2.tokens_today, 31_500);
        assert_eq!(snap2.turns_today, 2);

        let _ = fs::remove_dir_all(&tmp);
    }
}
