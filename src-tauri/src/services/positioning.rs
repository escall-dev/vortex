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

/// Computes physical (x, y) for a custom dragged logical coordinate,
/// clamped within the monitor's physical bounds.
#[allow(clippy::too_many_arguments)]
pub fn calculate_custom_position(
    monitor_origin_x: i32,
    monitor_origin_y: i32,
    monitor_width: u32,
    monitor_height: u32,
    scale_factor: f64,
    island_logical_width: f64,
    island_logical_height: f64,
    target_logical_x: f64,
    target_logical_y: f64,
) -> (i32, i32) {
    let safe_scale = if scale_factor.is_finite() && scale_factor > 0.0 {
        scale_factor
    } else {
        1.0
    };

    let island_phys_w = (island_logical_width * safe_scale).round() as i32;
    let island_phys_h = (island_logical_height * safe_scale).round() as i32;

    let raw_x = monitor_origin_x + (target_logical_x * safe_scale).round() as i32;
    let raw_y = monitor_origin_y + (target_logical_y * safe_scale).round() as i32;

    let mon_w = monitor_width as i32;
    let mon_h = monitor_height as i32;
    let max_x = monitor_origin_x + (mon_w - island_phys_w).max(0);
    let max_y = monitor_origin_y + (mon_h - island_phys_h).max(0);

    (
        raw_x.clamp(monitor_origin_x, max_x),
        raw_y.clamp(monitor_origin_y, max_y),
    )
}

pub fn position_island_with_size(
    window: &WebviewWindow,
    logical_width: f64,
    logical_height: f64,
    top_offset: f64,
) -> Result<(), String> {
    window
        .set_size(Size::Logical(LogicalSize::new(logical_width, logical_height)))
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
        logical_width,
        logical_height,
        top_offset,
    );

    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|e| format!("failed to set island position: {e}"))?;

    Ok(())
}

pub fn position_island_at(
    window: &WebviewWindow,
    logical_width: f64,
    logical_height: f64,
    logical_x: f64,
    logical_y: f64,
) -> Result<(), String> {
    window
        .set_size(Size::Logical(LogicalSize::new(logical_width, logical_height)))
        .map_err(|e| format!("failed to set island size: {e}"))?;

    let monitor = window
        .primary_monitor()
        .map_err(|e| format!("failed to query primary monitor: {e}"))?
        .or_else(|| window.current_monitor().ok().flatten())
        .ok_or_else(|| "no active monitor detected".to_string())?;

    let pos = monitor.position();
    let size = monitor.size();
    let scale = monitor.scale_factor();

    let (x, y) = calculate_custom_position(
        pos.x,
        pos.y,
        size.width,
        size.height,
        scale,
        logical_width,
        logical_height,
        logical_x,
        logical_y,
    );

    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|e| format!("failed to set island position: {e}"))?;

    Ok(())
}

pub fn position_island_top_center(
    window: &WebviewWindow,
    config: &IslandConfig,
) -> Result<(), String> {
    position_island_with_size(window, config.width, config.height, config.top_offset)
}

#[cfg(test)]
mod tests {
    use super::{calculate_custom_position, calculate_top_center_position};
    use crate::state::{validate_island_dimensions, BUMP_HEIGHT, BUMP_WIDTH, NOTCH_TOP_OFFSET};

    #[test]
    fn centers_notch_flush_at_y_zero() {
        let (x, y) =
            calculate_top_center_position(0, 0, 1920, 1080, 1.0, 380.0, 64.0, NOTCH_TOP_OFFSET);
        assert_eq!((x, y), (770, 0));

        let (x_125, y_125) =
            calculate_top_center_position(0, 0, 1920, 1080, 1.25, 440.0, 190.0, NOTCH_TOP_OFFSET);
        assert_eq!((x_125, y_125), (685, 0));
    }

    #[test]
    fn centers_bump_120x8_flush_at_y_zero() {
        let (x, y) = calculate_top_center_position(
            0,
            0,
            1920,
            1080,
            1.0,
            BUMP_WIDTH,
            BUMP_HEIGHT,
            NOTCH_TOP_OFFSET,
        );
        assert_eq!((x, y), (900, 0));
        assert!(validate_island_dimensions(BUMP_WIDTH, BUMP_HEIGHT).is_ok());
    }

    #[test]
    fn positions_custom_dragged_floating_coordinates_with_clamping() {
        let (x, y) = calculate_custom_position(0, 0, 1920, 1080, 1.0, 380.0, 64.0, 500.0, 80.0);
        assert_eq!((x, y), (500, 80));

        // Out-of-bounds negative & far-right coordinates clamp inside monitor
        let (clamped_min_x, clamped_min_y) =
            calculate_custom_position(0, 0, 1920, 1080, 1.0, 380.0, 64.0, -200.0, -50.0);
        assert_eq!((clamped_min_x, clamped_min_y), (0, 0));

        let (clamped_max_x, clamped_max_y) =
            calculate_custom_position(0, 0, 1920, 1080, 1.0, 380.0, 64.0, 5000.0, 5000.0);
        assert_eq!((clamped_max_x, clamped_max_y), (1540, 1016));
    }

    #[test]
    fn centers_on_1080p_at_100_percent_scale() {
        let (x, y) = calculate_top_center_position(0, 0, 1920, 1080, 1.0, 380.0, 64.0, 12.0);
        assert_eq!((x, y), (770, 12));
    }

    #[test]
    fn centers_expanded_dimensions_at_100_and_125_percent_scale() {
        let (x_100, y_100) =
            calculate_top_center_position(0, 0, 1920, 1080, 1.0, 440.0, 176.0, 12.0);
        assert_eq!((x_100, y_100), (740, 12));

        let (x_125, y_125) =
            calculate_top_center_position(0, 0, 1920, 1080, 1.25, 440.0, 176.0, 12.0);
        assert_eq!((x_125, y_125), (685, 15));
    }

    #[test]
    fn accounts_for_125_percent_dpi_scaling() {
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

    #[test]
    fn validates_resize_bounds() {
        assert!(validate_island_dimensions(120.0, 8.0).is_ok());
        assert!(validate_island_dimensions(380.0, 64.0).is_ok());
        assert!(validate_island_dimensions(440.0, 130.0).is_ok());
        assert!(validate_island_dimensions(440.0, 190.0).is_ok());
        assert!(validate_island_dimensions(440.0, 230.0).is_ok());
        assert!(validate_island_dimensions(80.0, 64.0).is_err());
        assert!(validate_island_dimensions(380.0, 999.0).is_err());
        assert!(validate_island_dimensions(f64::NAN, 64.0).is_err());
    }

    #[test]
    fn centers_all_phase_02b_multi_view_heights() {
        for h in [130.0, 190.0, 230.0] {
            let (x, y) = calculate_top_center_position(0, 0, 1920, 1080, 1.0, 440.0, h, 0.0);
            assert_eq!((x, y), (740, 0));
        }
    }
}
