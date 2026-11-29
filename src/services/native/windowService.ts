import { invoke } from "@tauri-apps/api/core";
import type { DockMode, IslandStatus } from "../../types/island";

function hasTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export const windowService = {
  async showIsland(): Promise<void> {
    if (!hasTauriRuntime()) return;
    await invoke<void>("show_island");
  },

  async hideIsland(): Promise<void> {
    if (!hasTauriRuntime()) return;
    await invoke<void>("hide_island");
  },

  async closeIsland(): Promise<void> {
    if (!hasTauriRuntime()) return;
    await invoke<void>("close_island");
  },

  async toggleIsland(): Promise<boolean> {
    if (!hasTauriRuntime()) return true;
    return invoke<boolean>("toggle_island");
  },

  async getIslandVisibility(): Promise<boolean> {
    if (!hasTauriRuntime()) return true;
    return invoke<boolean>("get_island_visibility");
  },

  async recenterIsland(): Promise<void> {
    if (!hasTauriRuntime()) return;
    await invoke<void>("recenter_island");
  },

  async resizeIsland(width: number, height: number): Promise<IslandStatus> {
    if (!hasTauriRuntime()) {
      return {
        visible: true,
        always_on_top: true,
        dock_mode: "NOTCH",
        width,
        height,
        top_offset: 0,
      };
    }
    return invoke<IslandStatus>("resize_island", { width, height });
  },

  async moveIsland(x: number, y: number): Promise<IslandStatus> {
    if (!hasTauriRuntime()) {
      return {
        visible: true,
        always_on_top: true,
        dock_mode: "FLOATING",
        width: 248,
        height: 32,
        top_offset: 0,
        x,
        y,
      };
    }
    return invoke<IslandStatus>("move_island", { x, y });
  },

  async setDockMode(
    dockMode: DockMode,
    x?: number,
    y?: number,
  ): Promise<IslandStatus> {
    if (!hasTauriRuntime()) {
      return {
        visible: dockMode !== "BUMP",
        always_on_top: true,
        dock_mode: dockMode,
        width: dockMode === "BUMP" ? 120 : 248,
        height: dockMode === "BUMP" ? 8 : 32,
        top_offset: 0,
        x: dockMode === "FLOATING" ? (x ?? 770) : null,
        y: dockMode === "FLOATING" ? (y ?? 40) : null,
      };
    }
    return invoke<IslandStatus>("set_dock_mode", {
      dockMode,
      x: x ?? null,
      y: y ?? null,
    });
  },

  async getIslandStatus(): Promise<IslandStatus> {
    if (!hasTauriRuntime()) {
      return {
        visible: true,
        always_on_top: true,
        dock_mode: "NOTCH",
        width: 248,
        height: 32,
        top_offset: 0,
      };
    }
    return invoke<IslandStatus>("get_island_status");
  },
};
