import { create } from 'zustand';
import { MEZZANINE_MODULE_MAP, MEZZANINE_MODULES } from '../data/mezzanineCatalog';

export type MezzanineFloor = 'L1' | 'L2';

export type MezzaninePresetId =
  | 'l1_videotron'
  | 'l2_overview'
  | 'l2_left_panel'
  | 'l2_center_showcase'
  | 'l2_right_diagnostics';

export type MezzanineWallTheme = 'cyberpunk' | 'standard';
export type HologramScale = 0.5 | 1.0 | 1.5 | 0;
export type MezzanineDrawerTab = 'inventory' | 'diagnostics' | 'serial' | 'supervisor';

export interface SerialLogEntry {
  id: string;
  ts: string;
  text: string;
  tone: 'info' | 'ok' | 'warn' | 'cmd';
}

export interface Floor1AlertItem {
  id: string;
  source: 'WTMD' | 'X-RAY' | 'MCFA' | 'CISCO' | 'PAS';
  severity: 'OK' | 'WARN' | 'ALARM';
  message_id: string;
  message_en: string;
  ts: string;
}

export interface MezzanineStoreState {
  camera: {
    activeFloor: MezzanineFloor;
    activePreset: MezzaninePresetId;
    isCinematicTour: boolean;
  };
  mezzanine: {
    equippedDeviceId: string | null;
    selectedCandidateId: string;
    selectedSubPartId: string | null;
    hologramScale: HologramScale;
    hologramZoom: number;
    hologramYawOffset: number;
    autoRotateHologram: boolean;
    orbitalRingsVisible: boolean;
    showFloatingPanels: boolean;
    show3DLabels: boolean;
    screenMode: '3d' | 'telemetry';
  };
  diagnostics: {
    connectionState: 'CONNECTED' | 'DISCONNECTED' | 'FLASHING';
    waveformFrequencyHz: number;
    voltageReading: number;
    serialLogs: SerialLogEntry[];
    actuatorActive: boolean;
    limitSwitchTripped: boolean;
    paRoutedZones: string[];
    pbxTrunkOnline: boolean;
    pbxActiveExtensions: number;
    ciscoVlanHealthPct: number;
    floor1Alerts: Floor1AlertItem[];
    firmwareVersion: string;
    verifyPassed: boolean;
  };
  graphics: {
    wallTheme: MezzanineWallTheme;
    qualityPreset: 'high' | 'balanced';
  };
  drawerOpen: boolean;
  activeDrawerTab: MezzanineDrawerTab;

  // Actions
  setCameraPreset: (preset: MezzaninePresetId) => void;
  setActiveFloor: (floor: MezzanineFloor) => void;
  setCinematicTour: (playing: boolean) => void;
  selectCandidate: (moduleId: string) => void;
  selectSubPart: (subPartId: string | null) => void;
  equipDevice: (moduleId?: string) => void;
  disconnectDevice: () => void;
  setHologramScale: (scale: HologramScale) => void;
  cycleHologramScale: () => void;
  setHologramZoom: (zoom: number) => void;
  nudgeHologramYaw: (deltaRad: number) => void;
  resetHologramView: () => void;
  toggleAutoRotateHologram: () => void;
  toggleOrbitalRings: () => void;
  toggleFloatingPanels: () => void;
  toggle3DLabels: () => void;
  toggleWallTheme: () => void;
  setDrawerOpen: (open: boolean, tab?: MezzanineDrawerTab) => void;
  setActiveDrawerTab: (tab: MezzanineDrawerTab) => void;
  toggleActuator: (active?: boolean) => void;
  togglePaZone: (zoneCode: string) => void;
  togglePbxTrunk: () => void;
  runSerialCommand: (rawCmd: string) => void;
  verifyScript: () => void;
  uploadFirmware: () => void;
  triggerFloor1Alert: (
    source: Floor1AlertItem['source'],
    severity: Floor1AlertItem['severity'],
    message_id: string,
    message_en: string
  ) => void;
  clearFloor1Alerts: () => void;
  syncPasFromFloor1: (zones: string[], mode: string) => void;
}

function nowTimeStr(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

let logSeq = 10;
function makeLog(text: string, tone: SerialLogEntry['tone'] = 'info'): SerialLogEntry {
  logSeq += 1;
  return { id: `log-${logSeq}`, ts: nowTimeStr(), text, tone };
}

const DEFAULT_MODULE = MEZZANINE_MODULES[0];

export const useMezzanineStore = create<MezzanineStoreState>((set, get) => ({
  camera: {
    activeFloor: 'L1',
    activePreset: 'l2_overview',
    isCinematicTour: true,
  },
  mezzanine: {
    equippedDeviceId: DEFAULT_MODULE.id,
    selectedCandidateId: DEFAULT_MODULE.id,
    selectedSubPartId: DEFAULT_MODULE.subParts[0]?.id ?? null,
    hologramScale: 1.0,
    hologramZoom: 1.0,
    hologramYawOffset: 0,
    autoRotateHologram: true,
    orbitalRingsVisible: true,
    showFloatingPanels: true,
    show3DLabels: true,
    screenMode: '3d',
  },
  diagnostics: {
    connectionState: 'CONNECTED',
    waveformFrequencyHz: DEFAULT_MODULE.frequencyHz,
    voltageReading: DEFAULT_MODULE.nominalVoltageV,
    serialLogs: [
      makeLog('HOLOGRAM PROJECTOR OS v2.5 · AIRPORT TECH READY', 'ok'),
      makeLog(`EQUIPPED ${DEFAULT_MODULE.code} (${DEFAULT_MODULE.protocol})`, 'info'),
      makeLog('CLI: help | equip 1..8 | scale 1.5 | disconnect | relay 1 on | adc 0 24 | verify | upload', 'info'),
    ],
    actuatorActive: false,
    limitSwitchTripped: false,
    paRoutedZones: ['CONCOURSE', 'LOBBY'],
    pbxTrunkOnline: true,
    pbxActiveExtensions: 24,
    ciscoVlanHealthPct: 99.8,
    floor1Alerts: [
      {
        id: 'init-ok',
        source: 'CISCO',
        severity: 'OK',
        message_id: 'VLAN 10/20/30 · Sinkronisasi Lantai 1 ↔ Proyektor Mezanin Normal',
        message_en: 'VLAN 10/20/30 · L1 ↔ Mezzanine Hologram Telemetry Normal',
        ts: nowTimeStr(),
      },
    ],
    firmwareVersion: 'v4.2.1-ELBAN',
    verifyPassed: false,
  },
  graphics: {
    wallTheme: 'cyberpunk',
    qualityPreset: 'high',
  },
  drawerOpen: false,
  activeDrawerTab: 'inventory',

  setCameraPreset: (preset) =>
    set((s) => ({
      camera: {
        ...s.camera,
        activePreset: preset,
        activeFloor: preset === 'l1_videotron' ? 'L1' : 'L2',
      },
    })),

  setActiveFloor: (floor) =>
    set((s) => ({
      camera: {
        ...s.camera,
        activeFloor: floor,
        activePreset:
          floor === 'L1'
            ? 'l1_videotron'
            : s.camera.activeFloor === 'L2'
              ? s.camera.activePreset
              : 'l2_overview',
      },
    })),

  setCinematicTour: (playing) =>
    set((s) => ({
      camera: { ...s.camera, isCinematicTour: playing },
    })),

  selectCandidate: (moduleId) => {
    const mod = MEZZANINE_MODULE_MAP[moduleId];
    if (!mod) return;
    set((s) => ({
      mezzanine: {
        ...s.mezzanine,
        selectedCandidateId: moduleId,
        selectedSubPartId: mod.subParts[0]?.id ?? null,
      },
    }));
  },

  selectSubPart: (subPartId) =>
    set((s) => ({
      mezzanine: { ...s.mezzanine, selectedSubPartId: subPartId },
    })),

  equipDevice: (moduleId) => {
    const targetId = moduleId ?? get().mezzanine.selectedCandidateId;
    const mod = MEZZANINE_MODULE_MAP[targetId];
    if (!mod) return;
    set((s) => ({
      mezzanine: {
        ...s.mezzanine,
        selectedCandidateId: mod.id,
        equippedDeviceId: mod.id,
        selectedSubPartId: mod.subParts[0]?.id ?? null,
        hologramScale: s.mezzanine.hologramScale === 0 ? 1.0 : s.mezzanine.hologramScale,
      },
      diagnostics: {
        ...s.diagnostics,
        connectionState: 'CONNECTED',
        waveformFrequencyHz: mod.frequencyHz,
        voltageReading: mod.nominalVoltageV,
        serialLogs: [
          ...s.diagnostics.serialLogs.slice(-18),
          makeLog(`EQUIP > ${mod.code} [${mod.protocol}] PROJECTED ON PAD`, 'ok'),
        ],
      },
    }));
  },

  disconnectDevice: () =>
    set((s) => ({
      mezzanine: {
        ...s.mezzanine,
        equippedDeviceId: null,
        selectedSubPartId: null,
      },
      diagnostics: {
        ...s.diagnostics,
        connectionState: 'DISCONNECTED',
        waveformFrequencyHz: 0,
        voltageReading: 0,
        serialLogs: [
          ...s.diagnostics.serialLogs.slice(-18),
          makeLog('DISCONNECT > HOLOGRAM PAD IDLE · DIAGNOSTIC BUS ISOLATED', 'warn'),
        ],
      },
    })),

  setHologramScale: (scale) =>
    set((s) => ({
      mezzanine: { ...s.mezzanine, hologramScale: scale },
    })),

  cycleHologramScale: () =>
    set((s) => {
      const order: HologramScale[] = [1.0, 1.5, 0.5, 0];
      const idx = order.indexOf(s.mezzanine.hologramScale);
      const next = order[(idx + 1) % order.length];
      return {
        mezzanine: { ...s.mezzanine, hologramScale: next },
      };
    }),

  setHologramZoom: (zoom) =>
    set((s) => ({
      mezzanine: {
        ...s.mezzanine,
        hologramZoom: Math.max(0.75, Math.min(1.65, Number(zoom.toFixed(2)))),
      },
    })),

  nudgeHologramYaw: (deltaRad) =>
    set((s) => ({
      mezzanine: {
        ...s.mezzanine,
        autoRotateHologram: false,
        hologramYawOffset: s.mezzanine.hologramYawOffset + deltaRad,
      },
    })),

  resetHologramView: () =>
    set((s) => ({
      mezzanine: {
        ...s.mezzanine,
        hologramScale: 1.0,
        hologramZoom: 1.0,
        hologramYawOffset: 0,
        autoRotateHologram: true,
        orbitalRingsVisible: true,
      },
    })),

  toggleAutoRotateHologram: () =>
    set((s) => ({
      mezzanine: { ...s.mezzanine, autoRotateHologram: !s.mezzanine.autoRotateHologram },
    })),

  toggleOrbitalRings: () =>
    set((s) => ({
      mezzanine: { ...s.mezzanine, orbitalRingsVisible: !s.mezzanine.orbitalRingsVisible },
    })),

  toggleFloatingPanels: () =>
    set((s) => ({
      mezzanine: { ...s.mezzanine, showFloatingPanels: !s.mezzanine.showFloatingPanels },
    })),

  toggle3DLabels: () =>
    set((s) => ({
      mezzanine: { ...s.mezzanine, show3DLabels: !s.mezzanine.show3DLabels },
    })),

  toggleWallTheme: () =>
    set((s) => ({
      graphics: {
        ...s.graphics,
        wallTheme: s.graphics.wallTheme === 'cyberpunk' ? 'standard' : 'cyberpunk',
      },
    })),

  setDrawerOpen: (open, tab) =>
    set((s) => ({
      drawerOpen: open,
      activeDrawerTab: tab ?? s.activeDrawerTab,
    })),

  setActiveDrawerTab: (tab) => set({ activeDrawerTab: tab }),

  toggleActuator: (active) =>
    set((s) => {
      const next = active ?? !s.diagnostics.actuatorActive;
      return {
        diagnostics: {
          ...s.diagnostics,
          actuatorActive: next,
          limitSwitchTripped: next,
          serialLogs: [
            ...s.diagnostics.serialLogs.slice(-18),
            makeLog(
              next
                ? 'HOLO-IO > RELAY_CH1=HIGH · PROTEKSI / INTERLOCK AKTIF'
                : 'HOLO-IO > RELAY_CH1=LOW · INTERLOCK NORMAL (STANDBY)',
              next ? 'ok' : 'info'
            ),
          ],
        },
      };
    }),

  togglePaZone: (zoneCode) =>
    set((s) => {
      const exists = s.diagnostics.paRoutedZones.includes(zoneCode);
      const next = exists
        ? s.diagnostics.paRoutedZones.filter((z) => z !== zoneCode)
        : [...s.diagnostics.paRoutedZones, zoneCode];
      return {
        diagnostics: {
          ...s.diagnostics,
          paRoutedZones: next,
          serialLogs: [
            ...s.diagnostics.serialLogs.slice(-18),
            makeLog(`PAS-DSP > ROUTE ZONA [${next.join(', ') || 'NONE'}]`, 'info'),
          ],
        },
      };
    }),

  togglePbxTrunk: () =>
    set((s) => {
      const next = !s.diagnostics.pbxTrunkOnline;
      return {
        diagnostics: {
          ...s.diagnostics,
          pbxTrunkOnline: next,
          pbxActiveExtensions: next ? 24 : 0,
          serialLogs: [
            ...s.diagnostics.serialLogs.slice(-18),
            makeLog(
              next
                ? 'IP-PBX > SIP/E1 TRUNK ONLINE (24 EXT AKTIF)'
                : 'IP-PBX > SIP TRUNK FAILOVER / ISOLATED',
              next ? 'ok' : 'warn'
            ),
          ],
        },
      };
    }),

  runSerialCommand: (rawCmd) => {
    const cmd = rawCmd.trim();
    if (!cmd) return;
    const lower = cmd.toLowerCase();
    const state = get();
    const logs = [...state.diagnostics.serialLogs, makeLog(`CLI > ${cmd}`, 'cmd')];

    if (lower === 'clear' || lower === 'cls') {
      set((s) => ({
        diagnostics: {
          ...s.diagnostics,
          serialLogs: [makeLog('CONSOLE BUFFER CLEARED', 'info')],
        },
      }));
      return;
    }

    if (lower === 'help') {
      logs.push(
        makeLog(
          'CMDS: equip <1..8> | disconnect | scale <0.5|1|1.5|0> | rings | labels | relay 1 on/off | adc 0 <v> | verify | upload | alarm | status',
          'info'
        )
      );
      set((s) => ({ diagnostics: { ...s.diagnostics, serialLogs: logs.slice(-20) } }));
      return;
    }

    if (lower.startsWith('equip')) {
      const arg = lower.replace('equip', '').trim();
      const idx = parseInt(arg, 10);
      const target =
        Number.isFinite(idx) && idx >= 1 && idx <= MEZZANINE_MODULES.length
          ? MEZZANINE_MODULES[idx - 1]
          : MEZZANINE_MODULES.find(
              (m) =>
                m.id.toLowerCase().includes(arg) ||
                m.code.toLowerCase().includes(arg) ||
                m.name_en.toLowerCase().includes(arg) ||
                m.name_id.toLowerCase().includes(arg)
            );
      if (target) {
        get().equipDevice(target.id);
        return;
      }
      logs.push(makeLog(`ERR: Perangkat "${arg}" tidak ditemukan. Gunakan equip 1..8.`, 'warn'));
      set((s) => ({ diagnostics: { ...s.diagnostics, serialLogs: logs.slice(-20) } }));
      return;
    }

    if (lower === 'disconnect' || lower === 'unequip') {
      get().disconnectDevice();
      return;
    }

    if (lower.startsWith('scale')) {
      const val = parseFloat(lower.replace('scale', '').trim());
      if (val === 0 || val === 0.5 || val === 1 || val === 1.5) {
        logs.push(makeLog(`HOLO > Skala proyeksi diatur ke ${val === 0 ? 'OFF' : `${val}x`}`, 'ok'));
        set((s) => ({
          mezzanine: { ...s.mezzanine, hologramScale: val as HologramScale },
          diagnostics: { ...s.diagnostics, serialLogs: logs.slice(-20) },
        }));
      } else {
        get().cycleHologramScale();
      }
      return;
    }

    if (lower === 'rings') {
      get().toggleOrbitalRings();
      return;
    }

    if (lower === 'labels') {
      get().toggle3DLabels();
      return;
    }

    if (lower === 'relay 1 on' || lower === 'relay on') {
      logs.push(makeLog('OK: RELAY_CH1=HIGH -> INTERLOCK & STATUS AKTIF PADA HOLOGRAM', 'ok'));
      set((s) => ({
        diagnostics: {
          ...s.diagnostics,
          actuatorActive: true,
          limitSwitchTripped: true,
          serialLogs: logs.slice(-20),
        },
      }));
      return;
    }

    if (lower === 'relay 1 off' || lower === 'relay off') {
      logs.push(makeLog('OK: RELAY_CH1=LOW -> INTERLOCK KEMBALI NORMAL', 'info'));
      set((s) => ({
        diagnostics: {
          ...s.diagnostics,
          actuatorActive: false,
          limitSwitchTripped: false,
          serialLogs: logs.slice(-20),
        },
      }));
      return;
    }

    if (lower.startsWith('adc 0')) {
      const val = parseFloat(lower.replace('adc 0', '').trim());
      const voltage = Number.isFinite(val) ? Math.max(0, Math.min(48, Number(val.toFixed(2)))) : 24.0;
      const freq = Math.max(4, Math.round(voltage * 2.2));
      logs.push(makeLog(`ADC0 TELEMETRY = ${voltage.toFixed(2)}V · CARRIER=${freq}Hz`, 'ok'));
      set((s) => ({
        diagnostics: {
          ...s.diagnostics,
          voltageReading: voltage,
          waveformFrequencyHz: freq,
          connectionState: s.mezzanine.equippedDeviceId ? 'CONNECTED' : s.diagnostics.connectionState,
          serialLogs: logs.slice(-20),
        },
      }));
      return;
    }

    if (lower === 'ide' || lower === 'verify') {
      logs.push(makeLog('VERIFY > Diagnostik modul & CRC-32 telemetry PASSED (0 errors)', 'ok'));
      set((s) => ({
        diagnostics: { ...s.diagnostics, verifyPassed: true, serialLogs: logs.slice(-20) },
      }));
      return;
    }

    if (lower === 'upload') {
      const nextVer = state.diagnostics.firmwareVersion === 'v4.2.1-ELBAN' ? 'v4.2.2-ELBAN' : 'v4.2.1-ELBAN';
      logs.push(makeLog(`FLASH > Flashing ${nextVer} ke modul hologram... 100% DONE`, 'ok'));
      set((s) => ({
        diagnostics: {
          ...s.diagnostics,
          firmwareVersion: nextVer,
          verifyPassed: true,
          connectionState: 'FLASHING',
          serialLogs: logs.slice(-20),
        },
      }));
      window.setTimeout(() => {
        set((s) => ({
          diagnostics: {
            ...s.diagnostics,
            connectionState: s.mezzanine.equippedDeviceId ? 'CONNECTED' : 'DISCONNECTED',
          },
        }));
      }, 1100);
      return;
    }

    if (lower === 'alarm') {
      logs.push(makeLog('ALERT > TEST ALARM DIINJEKSI KE PROYEKTOR HOLOGRAM', 'warn'));
      set((s) => ({
        diagnostics: {
          ...s.diagnostics,
          floor1Alerts: [
            {
              id: `cli-${Date.now()}`,
              source: 'MCFA',
              severity: 'ALARM',
              message_id: 'CLI Test: Simulasi Trigger Alarm Sistem Bandara L1 ↔ L2',
              message_en: 'CLI Test: Airport System Alarm Interlock Trigger L1 ↔ L2',
              ts: nowTimeStr(),
            },
            ...s.diagnostics.floor1Alerts.slice(0, 4),
          ],
          serialLogs: logs.slice(-20),
        },
      }));
      return;
    }

    if (lower === 'status') {
      const eq = state.mezzanine.equippedDeviceId
        ? MEZZANINE_MODULE_MAP[state.mezzanine.equippedDeviceId]?.code
        : 'IDLE';
      logs.push(
        makeLog(
          `STATUS: EQUIP=${eq} · SCALE=${state.mezzanine.hologramScale}x · V=${state.diagnostics.voltageReading}V · F=${state.diagnostics.waveformFrequencyHz}Hz`,
          'info'
        )
      );
      set((s) => ({ diagnostics: { ...s.diagnostics, serialLogs: logs.slice(-20) } }));
      return;
    }

    logs.push(makeLog(`ERR: Unknown command "${cmd}". Type "help".`, 'warn'));
    set((s) => ({ diagnostics: { ...s.diagnostics, serialLogs: logs.slice(-20) } }));
  },

  verifyScript: () => get().runSerialCommand('verify'),
  uploadFirmware: () => get().runSerialCommand('upload'),

  triggerFloor1Alert: (source, severity, message_id, message_en) =>
    set((s) => ({
      diagnostics: {
        ...s.diagnostics,
        ciscoVlanHealthPct: source === 'CISCO' && severity === 'ALARM' ? 76.4 : 99.8,
        floor1Alerts: [
          {
            id: `alert-${Date.now()}`,
            source,
            severity,
            message_id,
            message_en,
            ts: nowTimeStr(),
          },
          ...s.diagnostics.floor1Alerts.slice(0, 4),
        ],
        serialLogs: [
          ...s.diagnostics.serialLogs.slice(-18),
          makeLog(`SYNC [${source}] ${severity}: ${message_en}`, severity === 'ALARM' ? 'warn' : 'info'),
        ],
      },
    })),

  clearFloor1Alerts: () =>
    set((s) => ({
      diagnostics: {
        ...s.diagnostics,
        ciscoVlanHealthPct: 99.8,
        floor1Alerts: [
          {
            id: `clear-${Date.now()}`,
            source: 'CISCO',
            severity: 'OK',
            message_id: 'Seluruh peralatan Airport Technology dalam status nominal (Normal)',
            message_en: 'All Airport Technology equipment telemetry nominal',
            ts: nowTimeStr(),
          },
        ],
        serialLogs: [
          ...s.diagnostics.serialLogs.slice(-18),
          makeLog('DIAG > Seluruh alarm L1/L2 direset ke status NORMAL', 'ok'),
        ],
      },
    })),

  syncPasFromFloor1: (zones, mode) =>
    set((s) => {
      const upperZones = zones.map((z) => z.toUpperCase());
      const nextZones = upperZones.length > 0 ? upperZones : ['CONCOURSE', 'LOBBY'];
      const alerts =
        mode === 'emergency'
          ? [
              {
                id: `pas-emg-${Date.now()}`,
                source: 'PAS' as const,
                severity: 'ALARM' as const,
                message_id: 'PAS DARURAT AKTIF dari Lantai 1 (Siaran Semua Zona)',
                message_en: 'EMERGENCY PAS OVERRIDE active from Floor 1',
                ts: nowTimeStr(),
              },
              ...s.diagnostics.floor1Alerts.slice(0, 4),
            ]
          : s.diagnostics.floor1Alerts;
      return {
        diagnostics: {
          ...s.diagnostics,
          paRoutedZones: nextZones,
          floor1Alerts: alerts,
        },
      };
    }),
}));
