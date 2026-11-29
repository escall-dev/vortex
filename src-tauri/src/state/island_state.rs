use serde::Serialize;
use std::sync::Mutex;

pub const COMPACT_WIDTH: f64 = 380.0;
pub const COMPACT_HEIGHT: f64 = 64.0;
pub const EXPANDED_WIDTH: f64 = 440.0;
pub const EXPANDED_HEIGHT: f64 = 176.0;
pub const DEFAULT_TOP_OFFSET: f64 = 12.0;

pub const MIN_ISLAND_WIDTH: f64 = 240.0;
pub const MAX_ISLAND_WIDTH: f64 = 720.0;
pub const MIN_ISLAND_HEIGHT: f64 = 48.0;
pub const MAX_ISLAND_HEIGHT: f64 = 400.0;

#[derive(Debug, Clone, Copy)]
pub struct IslandConfig {
    pub width: f64,
    pub height: f64,
    pub top_offset: f64,
}

impl Default for IslandConfig {
    fn default() -> Self {
        Self {
            width: COMPACT_WIDTH,
            height: COMPACT_HEIGHT,
            top_offset: DEFAULT_TOP_OFFSET,
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct IslandRuntimeState {
    pub visible: bool,
    pub always_on_top: bool,
    pub active_width: f64,
    pub active_height: f64,
}

impl Default for IslandRuntimeState {
    fn default() -> Self {
        Self {
            visible: false,
            always_on_top: true,
            active_width: COMPACT_WIDTH,
            active_height: COMPACT_HEIGHT,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct IslandStatus {
    pub visible: bool,
    pub always_on_top: bool,
    pub width: f64,
    pub height: f64,
    pub top_offset: f64,
}

#[derive(Default)]
pub struct IslandState {
    pub config: IslandConfig,
    pub runtime: Mutex<IslandRuntimeState>,
}

pub fn validate_island_dimensions(width: f64, height: f64) -> Result<(f64, f64), String> {
    if !width.is_finite() || !height.is_finite() {
        return Err("island dimensions must be finite numbers".to_string());
    }
    if !(MIN_ISLAND_WIDTH..=MAX_ISLAND_WIDTH).contains(&width) {
        return Err(format!(
            "island width {width} out of allowed bounds [{MIN_ISLAND_WIDTH}, {MAX_ISLAND_WIDTH}]"
        ));
    }
    if !(MIN_ISLAND_HEIGHT..=MAX_ISLAND_HEIGHT).contains(&height) {
        return Err(format!(
            "island height {height} out of allowed bounds [{MIN_ISLAND_HEIGHT}, {MAX_ISLAND_HEIGHT}]"
        ));
    }
    Ok((width, height))
}
