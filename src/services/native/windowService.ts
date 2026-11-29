import { invoke } from "@tauri-apps/api/core";
import type { IslandStatus } from "../../types/island";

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
        width,
        height,
        top_offset: 12,
      };
    }
    return invoke<IslandStatus>("resize_island", { width, height });
  },

  async getIslandStatus(): Promise<IslandStatus> {
    if (!hasTauriRuntime()) {
      return {
        visible: true,
        always_on_top: true,
        width: 380,
        height: 64,
        top_offset: 12,
      };
    }
    return invoke<IslandStatus>("get_island_status");
  },
};
