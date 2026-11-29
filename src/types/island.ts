export type SimulatedActivityMode = "STANDBY" | "READY" | "SYNCED";

export type DockMode = "NOTCH" | "FLOATING" | "BUMP";

export interface SimulatedActivity {
  mode: SimulatedActivityMode;
  label: string;
}

export interface IslandStatus {
  visible: boolean;
  always_on_top: boolean;
  dock_mode?: DockMode;
  manually_closed?: boolean;
  width: number;
  height: number;
  top_offset: number;
  x?: number | null;
  y?: number | null;
}

export interface IslandVisibilityEvent {
  visible: boolean;
  always_on_top: boolean;
  dock_mode?: DockMode;
  manually_closed?: boolean;
}
