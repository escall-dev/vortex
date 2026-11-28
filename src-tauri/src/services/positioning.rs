use tauri::{LogicalSize, PhysicalPosition, Size, WebviewWindow};

use crate::state::IslandConfig;

/// Computes the physical (x, y) top-center window origin for a monitor,
/// honoring display scale factor and clamping within monitor bounds.
#[allow(clippy::too_many_arguments)]
pub fn calculate_top_center_position(
    monitor_origin_x: i32,
    monitor_origin_y: i32,
    monitor_width: u32,
    monitor_height: u32,
    scale_factor: f64,
    island_logical_width: f64,
    island_logical_height: f64,
    top_offset_logical: f64,
) -> (i32, i32) {
    let safe_scale = if scale_factor.is_finite() && scale_factor > 0.0 {
        scale_factor
    } else {
        1.0
    };

    let island_phys_w = (island_logical_width * safe_scale).round() as i32;
    let island_phys_h = (island_logical_height * safe_scale).round() as i32;
    let top_offset_phys = (top_offset_logical * safe_scale).round() as i32;

    let mon_w = monitor_width as i32;
    let mon_h = monitor_height as i32;

    let raw_x = monitor_origin_x + ((mon_w - island_phys_w) / 2);
    let raw_y = monitor_origin_y + top_offset_phys;

    let max_x = monitor_origin_x + (mon_w - island_phys_w).max(0);
    let max_y = monitor_origin_y + (mon_h - island_phys_h).max(0);

    let clamped_x = raw_x.clamp(monitor_origin_x, max_x);
    let clamped_y = raw_y.clamp(monitor_origin_y, max_y);

    (clamped_x, clamped_y)
}

pub fn position_island_top_center(
    window: &WebviewWindow,
    config: &IslandConfig,
) -> Result<(), String> {
    window
        .set_size(Size::Logical(LogicalSize::new(config.width, config.height)))
        .map_err(|e| format!("failed to set island size: {e}"))?;

    let monitor = window
        .primary_monitor()
        .map_err(|e| format!("failed to query primary monitor: {e}"))?
        .or_else(|| window.current_monitor().ok().flatten())
        .ok_or_else(|| "no active monitor detected".to_string())?;

    let pos = monitor.position();
    let size = monitor.size();
    let scale = monitor.scale_factor();

    let (x, y) = calculate_top_center_position(
        pos.x,
        pos.y,
        size.width,
        size.height,
        scale,
        config.width,
        config.height,
        config.top_offset,
    );

    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|e| format!("failed to set island position: {e}"))?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::calculate_top_center_position;

    #[test]
    fn centers_on_1080p_at_100_percent_scale() {
        let (x, y) = calculate_top_center_position(0, 0, 1920, 1080, 1.0, 380.0, 64.0, 12.0);
        assert_eq!((x, y), (770, 12));
    }

    #[test]
    fn accounts_for_125_percent_dpi_scaling() {
        // 380 * 1.25 = 475, 12 * 1.25 = 15, (1920 - 475) / 2 = 722
        let (x, y) = calculate_top_center_position(0, 0, 1920, 1080, 1.25, 380.0, 64.0, 12.0);
        assert_eq!((x, y), (722, 15));
    }

    #[test]
    fn accounts_for_150_and_200_percent_dpi_scaling() {
        let (x_150, y_150) =
            calculate_top_center_position(0, 0, 2560, 1440, 1.5, 380.0, 64.0, 12.0);
        assert_eq!((x_150, y_150), (995, 18));

        let (x_200, y_200) =
            calculate_top_center_position(0, 0, 3840, 2160, 2.0, 380.0, 64.0, 12.0);
        assert_eq!((x_200, y_200), (1540, 24));
    }

    #[test]
    fn handles_non_zero_monitor_origin() {
        let (x, y) =
            calculate_top_center_position(-1920, 100, 1920, 1080, 1.0, 380.0, 64.0, 12.0);
        assert_eq!((x, y), (-1150, 112));
    }

    #[test]
    fn clamps_offscreen_on_tiny_display() {
        let (x, y) = calculate_top_center_position(0, 0, 300, 50, 1.0, 380.0, 64.0, 12.0);
        assert_eq!((x, y), (0, 0));
    }

    #[test]
    fn falls_back_safely_on_invalid_scale_factor() {
        let (x, y) = calculate_top_center_position(0, 0, 1920, 1080, 0.0, 380.0, 64.0, 12.0);
        assert_eq!((x, y), (770, 12));
    }
}
