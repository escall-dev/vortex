export type SimulatedActivityMode = "STANDBY" | "READY" | "SYNCED";

export interface SimulatedActivity {
  mode: SimulatedActivityMode;
  label: string;
}

export interface IslandStatus {
  visible: boolean;
  always_on_top: boolean;
  width: number;
  height: number;
  top_offset: number;
}

export interface IslandVisibilityEvent {
  visible: boolean;
  always_on_top: boolean;
}
