use serde::{Deserialize, Serialize};
use std::time::Instant;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ConnectivityMetrics {
    pub wifi_connected: bool,
    pub ssid: Option<String>,
    pub primary_interface: String,
    pub upload_bytes_per_sec: u64,
    pub download_bytes_per_sec: u64,
    pub internet_reachable: bool,
}

impl Default for ConnectivityMetrics {
    fn default() -> Self {
        Self {
            wifi_connected: false,
            ssid: None,
            primary_interface: "None".to_string(),
            upload_bytes_per_sec: 0,
            download_bytes_per_sec: 0,
            internet_reachable: false,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum ConnectivityChangeKind {
    WifiDisconnected,
    WifiReconnected,
    WifiSwitched,
    NetworkOffline,
    NetworkOnline,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ConnectivityChangeEvent {
    pub kind: ConnectivityChangeKind,
    pub previous_ssid: Option<String>,
    pub current_ssid: Option<String>,
    pub primary_interface: String,
    pub internet_reachable: bool,
    pub timestamp_ms: u64,
}

#[derive(Debug, Clone)]
pub struct InterfaceCounters {
    pub luid: u64,
    pub name: String,
    pub in_octets: u64,
    pub out_octets: u64,
    pub is_wifi: bool,
}

#[derive(Debug, Default)]
pub struct ThroughputTracker {
    last_luid: Option<u64>,
    last_in_octets: u64,
    last_out_octets: u64,
    last_sample_at: Option<Instant>,
}

impl ThroughputTracker {
    pub fn reset(&mut self) {
        self.last_luid = None;
        self.last_in_octets = 0;
        self.last_out_octets = 0;
        self.last_sample_at = None;
    }

    pub fn update(&mut self, counters: Option<&InterfaceCounters>, now: Instant) -> (u64, u64) {
        let Some(c) = counters else {
            self.reset();
            return (0, 0);
        };

        let speeds = match (self.last_luid, self.last_sample_at) {
            (Some(prev_luid), Some(prev_at)) if prev_luid == c.luid => {
                let elapsed = now.saturating_duration_since(prev_at).as_secs_f64();
                let up = calculate_throughput_bps(self.last_out_octets, c.out_octets, elapsed);
                let down = calculate_throughput_bps(self.last_in_octets, c.in_octets, elapsed);
                (up, down)
            }
            _ => (0, 0),
        };

        self.last_luid = Some(c.luid);
        self.last_in_octets = c.in_octets;
        self.last_out_octets = c.out_octets;
        self.last_sample_at = Some(now);

        speeds
    }
}

/// Computes bytes/sec throughput from monotonic byte counters and elapsed seconds.
pub fn calculate_throughput_bps(prev_bytes: u64, curr_bytes: u64, elapsed_secs: f64) -> u64 {
    if !elapsed_secs.is_finite() || elapsed_secs <= 0.001 {
        return 0;
    }
    if curr_bytes < prev_bytes {
        return 0;
    }
    let delta = curr_bytes - prev_bytes;
    ((delta as f64) / elapsed_secs).round().max(0.0) as u64
}

/// Decodes a raw SSID byte slice up to `len` (clamped to slice length and 32 bytes).
pub fn decode_ssid_bytes(raw: &[u8], len: u32) -> Option<String> {
    let clamped = (len as usize).min(raw.len()).min(32);
    if clamped == 0 {
        return None;
    }
    let s = String::from_utf8_lossy(&raw[..clamped]).trim().to_string();
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}

/// Detects meaningful Wi-Fi or general network connectivity state transitions.
pub fn detect_connectivity_change(
    prev: &ConnectivityMetrics,
    curr: &ConnectivityMetrics,
    timestamp_ms: u64,
) -> Option<ConnectivityChangeEvent> {
    let kind = if prev.wifi_connected && !curr.wifi_connected {
        Some(ConnectivityChangeKind::WifiDisconnected)
    } else if !prev.wifi_connected && curr.wifi_connected {
        Some(ConnectivityChangeKind::WifiReconnected)
    } else if prev.wifi_connected
        && curr.wifi_connected
        && prev.ssid.is_some()
        && curr.ssid.is_some()
        && prev.ssid != curr.ssid
    {
        Some(ConnectivityChangeKind::WifiSwitched)
    } else if prev.internet_reachable && !curr.internet_reachable {
        Some(ConnectivityChangeKind::NetworkOffline)
    } else if !prev.internet_reachable && curr.internet_reachable {
        Some(ConnectivityChangeKind::NetworkOnline)
    } else {
        None
    }?;

    Some(ConnectivityChangeEvent {
        kind,
        previous_ssid: prev.ssid.clone(),
        current_ssid: curr.ssid.clone(),
        primary_interface: curr.primary_interface.clone(),
        internet_reachable: curr.internet_reachable,
        timestamp_ms,
    })
}

/// Samples current connectivity. When `measure_throughput` is false (low-power BUMP/HIDDEN mode),
/// skips `GetIfTable2` throughput calculations and reports 0 B/s to minimize CPU usage.
pub fn sample_connectivity(
    tracker: &mut ThroughputTracker,
    measure_throughput: bool,
    now: Instant,
) -> ConnectivityMetrics {
    let (wifi_connected, ssid, wifi_iface_name) = read_wifi_status();
    let internet_reachable = read_internet_reachability();

    if !measure_throughput {
        tracker.reset();
        let primary_interface = wifi_iface_name.unwrap_or_else(|| {
            if internet_reachable {
                "Connected".to_string()
            } else {
                "Offline".to_string()
            }
        });
        return ConnectivityMetrics {
            wifi_connected,
            ssid,
            primary_interface,
            upload_bytes_per_sec: 0,
            download_bytes_per_sec: 0,
            internet_reachable,
        };
    }

    let primary = read_primary_interface_counters(wifi_connected);
    let (upload_bytes_per_sec, download_bytes_per_sec) = tracker.update(primary.as_ref(), now);
    let primary_interface = primary
        .map(|p| p.name)
        .or(wifi_iface_name)
        .unwrap_or_else(|| "None".to_string());

    ConnectivityMetrics {
        wifi_connected,
        ssid,
        primary_interface,
        upload_bytes_per_sec,
        download_bytes_per_sec,
        internet_reachable,
    }
}

#[cfg(windows)]
fn wide_buf_to_string(buf: &[u16]) -> String {
    let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..end]).trim().to_string()
}

#[cfg(windows)]
fn read_wifi_status() -> (bool, Option<String>, Option<String>) {
    use std::ffi::c_void;
    use windows::Win32::Foundation::HANDLE;
    use windows::Win32::NetworkManagement::WiFi::{
        wlan_interface_state_connected, wlan_intf_opcode_current_connection, WlanCloseHandle,
        WlanEnumInterfaces, WlanFreeMemory, WlanOpenHandle, WlanQueryInterface,
        WLAN_CONNECTION_ATTRIBUTES, WLAN_INTERFACE_INFO_LIST,
    };

    unsafe {
        let mut negotiated_version: u32 = 0;
        let mut client_handle = HANDLE::default();
        if WlanOpenHandle(2, None, &mut negotiated_version, &mut client_handle) != 0 {
            return (false, None, None);
        }

        let mut list_ptr: *mut WLAN_INTERFACE_INFO_LIST = std::ptr::null_mut();
        let mut result = (false, None, None);

        if WlanEnumInterfaces(client_handle, None, &mut list_ptr) == 0 && !list_ptr.is_null() {
            let count = (*list_ptr).dwNumberOfItems as usize;
            let base_ptr = (*list_ptr).InterfaceInfo.as_ptr();

            for i in 0..count {
                let info = &*base_ptr.add(i);
                let iface_name = wide_buf_to_string(&info.strInterfaceDescription);

                if info.isState == wlan_interface_state_connected {
                    let mut data_size: u32 = 0;
                    let mut data_ptr: *mut c_void = std::ptr::null_mut();
                    let query_rc = WlanQueryInterface(
                        client_handle,
                        &info.InterfaceGuid,
                        wlan_intf_opcode_current_connection,
                        None,
                        &mut data_size,
                        &mut data_ptr,
                        None,
                    );

                    let ssid = if query_rc == 0 && !data_ptr.is_null() {
                        let attrs = &*(data_ptr as *const WLAN_CONNECTION_ATTRIBUTES);
                        let raw_ssid = &attrs.wlanAssociationAttributes.dot11Ssid;
                        let decoded = decode_ssid_bytes(&raw_ssid.ucSSID, raw_ssid.uSSIDLength);
                        WlanFreeMemory(data_ptr);
                        decoded
                    } else {
                        None
                    };

                    result = (
                        true,
                        ssid,
                        if iface_name.is_empty() {
                            Some("Wi-Fi".to_string())
                        } else {
                            Some(iface_name)
                        },
                    );
                    break;
                }
            }

            WlanFreeMemory(list_ptr as *const c_void);
        }

        let _ = WlanCloseHandle(client_handle, None);
        result
    }
}

#[cfg(not(windows))]
fn read_wifi_status() -> (bool, Option<String>, Option<String>) {
    (false, None, None)
}

#[cfg(windows)]
fn read_primary_interface_counters(prefer_wifi: bool) -> Option<InterfaceCounters> {
    use std::ffi::c_void;
    use windows::Win32::NetworkManagement::IpHelper::{
        FreeMibTable, GetIfTable2, IF_TYPE_ETHERNET_CSMACD, IF_TYPE_IEEE80211,
        IF_TYPE_SOFTWARE_LOOPBACK, IF_TYPE_TUNNEL, MIB_IF_ROW2, MIB_IF_TABLE2,
    };
    use windows::Win32::NetworkManagement::Ndis::IfOperStatusUp;

    unsafe {
        let mut table_ptr: *mut MIB_IF_TABLE2 = std::ptr::null_mut();
        if GetIfTable2(&mut table_ptr).is_err() || table_ptr.is_null() {
            return None;
        }

        let num_entries = (*table_ptr).NumEntries as usize;
        let rows_ptr = (*table_ptr).Table.as_ptr();
        let rows = std::slice::from_raw_parts::<MIB_IF_ROW2>(rows_ptr, num_entries);

        let mut best: Option<(u8, u64, InterfaceCounters)> = None;

        for row in rows {
            if row.OperStatus != IfOperStatusUp {
                continue;
            }
            if row.Type == IF_TYPE_SOFTWARE_LOOPBACK || row.Type == IF_TYPE_TUNNEL {
                continue;
            }
            // Skip purely virtual / filter adapters with no hardware presence when possible
            let alias = wide_buf_to_string(&row.Alias);
            let desc = wide_buf_to_string(&row.Description);
            let lower_desc = desc.to_ascii_lowercase();
            if lower_desc.contains("loopback")
                || lower_desc.contains("filter")
                || lower_desc.contains("qos")
                || lower_desc.contains("lightweight")
                || lower_desc.contains("wan miniport")
            {
                continue;
            }

            let is_wifi = row.Type == IF_TYPE_IEEE80211;
            let is_eth = row.Type == IF_TYPE_ETHERNET_CSMACD;
            let total_traffic = row.InOctets.saturating_add(row.OutOctets);

            let rank: u8 = if prefer_wifi && is_wifi {
                3
            } else if is_wifi || is_eth {
                2
            } else {
                1
            };

            let name = if !alias.is_empty() {
                alias
            } else if !desc.is_empty() {
                desc
            } else if is_wifi {
                "Wi-Fi".to_string()
            } else {
                "Network".to_string()
            };

            let candidate = InterfaceCounters {
                luid: row.InterfaceLuid.Value,
                name,
                in_octets: row.InOctets,
                out_octets: row.OutOctets,
                is_wifi,
            };

            let replace = match &best {
                None => true,
                Some((best_rank, best_traffic, _)) => {
                    rank > *best_rank || (rank == *best_rank && total_traffic > *best_traffic)
                }
            };

            if replace {
                best = Some((rank, total_traffic, candidate));
            }
        }

        FreeMibTable(table_ptr as *const c_void);
        best.map(|(_, _, c)| c)
    }
}

#[cfg(not(windows))]
fn read_primary_interface_counters(_prefer_wifi: bool) -> Option<InterfaceCounters> {
    None
}

#[cfg(windows)]
fn read_internet_reachability() -> bool {
    use windows::Win32::Networking::NetworkListManager::{
        INetworkListManager, NetworkListManager, NLM_CONNECTIVITY_IPV4_INTERNET,
        NLM_CONNECTIVITY_IPV6_INTERNET,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    unsafe {
        let init_hr = CoInitializeEx(None, COINIT_MULTITHREADED);
        let should_uninit = init_hr.is_ok();

        let reachable = match CoCreateInstance::<_, INetworkListManager>(
            &NetworkListManager,
            None,
            CLSCTX_ALL,
        ) {
            Ok(manager) => match manager.GetConnectivity() {
                Ok(conn) => {
                    let mask = NLM_CONNECTIVITY_IPV4_INTERNET.0 | NLM_CONNECTIVITY_IPV6_INTERNET.0;
                    (conn.0 & mask) != 0
                }
                Err(_) => false,
            },
            Err(_) => false,
        };

        if should_uninit {
            CoUninitialize();
        }
        reachable
    }
}

#[cfg(not(windows))]
fn read_internet_reachability() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn throughput_calculation_handles_normal_and_edge_cases() {
        assert_eq!(calculate_throughput_bps(1_000, 3_000, 2.0), 1_000);
        // Zero elapsed or counter reset returns 0 safely
        assert_eq!(calculate_throughput_bps(1_000, 3_000, 0.0), 0);
        assert_eq!(calculate_throughput_bps(5_000, 1_000, 2.0), 0);
    }

    #[test]
    fn ssid_decoding_clamps_and_trims() {
        let raw = b"Vortex_5G\0\0\0";
        assert_eq!(decode_ssid_bytes(raw, 9), Some("Vortex_5G".to_string()));
        assert_eq!(decode_ssid_bytes(raw, 0), None);
        assert_eq!(decode_ssid_bytes(b"   ", 3), None);
    }

    #[test]
    fn detects_wifi_disconnect_reconnect_and_switch() {
        let connected_home = ConnectivityMetrics {
            wifi_connected: true,
            ssid: Some("HomeWiFi".to_string()),
            primary_interface: "Wi-Fi".to_string(),
            upload_bytes_per_sec: 1200,
            download_bytes_per_sec: 8400,
            internet_reachable: true,
        };
        let disconnected = ConnectivityMetrics {
            wifi_connected: false,
            ssid: None,
            primary_interface: "None".to_string(),
            upload_bytes_per_sec: 0,
            download_bytes_per_sec: 0,
            internet_reachable: false,
        };
        let connected_office = ConnectivityMetrics {
            wifi_connected: true,
            ssid: Some("Office5G".to_string()),
            primary_interface: "Wi-Fi".to_string(),
            upload_bytes_per_sec: 0,
            download_bytes_per_sec: 0,
            internet_reachable: true,
        };

        let disc = detect_connectivity_change(&connected_home, &disconnected, 1000)
            .expect("should emit disconnect");
        assert_eq!(disc.kind, ConnectivityChangeKind::WifiDisconnected);
        assert_eq!(disc.previous_ssid.as_deref(), Some("HomeWiFi"));
        assert_eq!(disc.current_ssid, None);

        let reconn = detect_connectivity_change(&disconnected, &connected_home, 2000)
            .expect("should emit reconnect");
        assert_eq!(reconn.kind, ConnectivityChangeKind::WifiReconnected);
        assert_eq!(reconn.current_ssid.as_deref(), Some("HomeWiFi"));

        let switched = detect_connectivity_change(&connected_home, &connected_office, 3000)
            .expect("should emit switch");
        assert_eq!(switched.kind, ConnectivityChangeKind::WifiSwitched);
        assert_eq!(switched.previous_ssid.as_deref(), Some("HomeWiFi"));
        assert_eq!(switched.current_ssid.as_deref(), Some("Office5G"));

        // Identical state emits no event
        assert!(detect_connectivity_change(&connected_home, &connected_home, 4000).is_none());
    }
}
