use serde::Serialize;
use std::sync::Mutex;

#[derive(Debug, Clone, Copy)]
pub struct IslandConfig {
    pub width: f64,
    pub height: f64,
    pub top_offset: f64,
}

impl Default for IslandConfig {
    fn default() -> Self {
        Self {
            width: 380.0,
            height: 64.0,
            top_offset: 12.0,
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct IslandRuntimeState {
    pub visible: bool,
    pub always_on_top: bool,
}

impl Default for IslandRuntimeState {
    fn default() -> Self {
        Self {
            visible: false,
            always_on_top: true,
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
