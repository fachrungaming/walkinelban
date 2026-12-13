import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Cable,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FastForward,
  Laptop,
  Layers,
  Monitor,
  MousePointerClick,
  PictureInPicture2,
  Server,
  Sparkles,
  X,
} from 'lucide-react';
import { DirectoryView } from './components/DirectoryView';
import { EquipmentInspectorModal } from './components/EquipmentInspectorModal';
import { MezzanineCommandHUD } from './components/MezzanineCommandHUD';
import { PasControllerPanel } from './components/PasControllerPanel';
import { ServerRackDigitalTwinModal } from './components/ServerRackDigitalTwinModal';
import { TOCEvaluationModal } from './components/TOCEvaluationModal';
import { LIGHT_CIRCUIT_META, TopHeader } from './components/TopHeader';
import { VoiceCommandBar } from './components/VoiceCommandBar';
import { WindowsVideotronModal } from './components/WindowsVideotronModal';
import { MEZZANINE_MODULE_MAP } from './data/mezzanineCatalog';
import { useMezzanineStore } from './store/useMezzanineStore';
import {
  COMPONENT_MAP,
  SUBSYSTEM_LAYER_LABELS,
  SUBSYSTEM_LAYERS,
  SYSTEM_MAP,
} from './data/curriculum';
import { ZONE_MAP } from './data/zones';
import { AirportSceneController, FloorLevel } from './three/AirportScene';
import {
  AssessmentAttempt,
  ElectronicComponent,
  HoverTelemetryData,
  Language,
  LearningProgressState,
  LightCircuitId,
  LightCircuitState,
  MezzanineChairId,
  SubsystemLayer,
  SystemId,
  TimeOfDayMode,
  ZoneId,
} from './types/elban';
import {
  createDefaultWindowsState,
  createLayoutWindows,
  MILESTONE_CAMERAS,
  WindowsDesktopState,
} from './types/windowsVideotron';
import {
  PasBroadcastMode,
  playLogbookConfirm,
  playSwitchClick,
  stopPasBroadcast,
} from './utils/audioSynth';
import { useVoiceCommands } from './hooks/useVoiceCommands';
import { ParsedVoiceIntent, VoiceIntentId } from './utils/voiceCommandEngine';

const STORAGE_KEY = 'walkin_elban_progress_v1';

const DEFAULT_PROGRESS: LearningProgressState = {
  loggedComponentIds: [],
  completedSimulations: [],
  totalXp: 0,
  lastVisitedZoneId: 'lobby',
};

function loadSavedProgress(): LearningProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<LearningProgressState>;
    return {
      loggedComponentIds: Array.isArray(parsed.loggedComponentIds) ? parsed.loggedComponentIds : [],
      completedSimulations: Array.isArray(parsed.completedSimulations) ? parsed.completedSimulations : [],
      totalXp: typeof parsed.totalXp === 'number' ? parsed.totalXp : 0,
      lastVisitedZoneId: parsed.lastVisitedZoneId ?? 'lobby',
      lastAssessment: parsed.lastAssessment,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>('id');
  const [viewMode, setViewMode] = useState<'3d' | 'directory'>('3d');
  const [currentZoneId, setCurrentZoneId] = useState<ZoneId>('lobby');
  const [activeFloor, setActiveFloor] = useState<FloorLevel>('L1');
  const [introPlaying, setIntroPlaying] = useState(true);
  const [introTourZoneId, setIntroTourZoneId] = useState<ZoneId>('lobby');
  const [progress, setProgress] = useState<LearningProgressState>(loadSavedProgress);
  const [hoverTelemetry, setHoverTelemetry] = useState<HoverTelemetryData | null>(null);
  const [activeLayerFilter, setActiveLayerFilter] = useState<SubsystemLayer | 'ALL'>('ALL');
  const [dockExpanded, setDockExpanded] = useState(true);
  const [zoneToast, setZoneToast] = useState<string | null>(null);
  const [webglFallback, setWebglFallback] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDayMode>('day');
  const [lightCircuits, setLightCircuits] = useState<LightCircuitState>({
    lobby_concourse: true,
    scp_baggage: true,
    restricted_server: true,
    toc: true,
    exterior: true,
  });

  // Active modals
  const [inspectedTarget, setInspectedTarget] = useState<{
    systemId: SystemId;
    componentId?: string;
  } | null>(null);
  const [tocModalOpen, setTocModalOpen] = useState(false);
  const [serverRackModalOpen, setServerRackModalOpen] = useState(false);
  const [windowsModalOpen, setWindowsModalOpen] = useState(false);
  const [windowsDisplayMode, setWindowsDisplayMode] = useState<'side' | 'full'>('side');
  const [windowsState, setWindowsState] = useState<WindowsDesktopState>(createDefaultWindowsState);
  const [windowsConsoleSource, setWindowsConsoleSource] =
    useState<HoverTelemetryData['consoleTarget']>('main-laptop');
  const [videotronFocusMode, setVideotronFocusMode] = useState(false);
  const [hologramFocusMode, setHologramFocusMode] = useState(false);
  const [hologramHudOpen, setHologramHudOpen] = useState(false);
  const [seatedChairId, setSeatedChairId] = useState<MezzanineChairId | null>(null);
  const [activeCameraPovId, setActiveCameraPovId] = useState<string | null>(null);
  const [cameraPovDrawerOpen, setCameraPovDrawerOpen] = useState(false);
  const [cameraPovZoom, setCameraPovZoom] = useState<number>(1.0);
  const [pasActive, setPasActive] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourStageLabel, setTourStageLabel] = useState<{ id: string; en: string } | null>(null);
  const [pasExternalExpandSignal, setPasExternalExpandSignal] = useState(0);

  const switchesOnCount = Object.values(lightCircuits).filter(Boolean).length;

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const sceneCtrlRef = useRef<AirportSceneController | null>(null);
  const langRef = useRef<Language>(lang);
  langRef.current = lang;
  const toastTimerRef = useRef<number | null>(null);
  const hologramFocusModeRef = useRef(false);
  const hologramHudOpenRef = useRef(false);
  const voiceStartListeningRef = useRef<() => void>(() => {});

  // Persist progress to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }
  }, [progress]);

  const showZoneToast = useCallback((zoneId: ZoneId) => {
    const zone = ZONE_MAP[zoneId];
    if (!zone) return;
    setZoneToast(langRef.current === 'id' ? zone.toastMessage_id : zone.toastMessage_en);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setZoneToast(null), 5000);
  }, []);

  // Mount persistent 3D Airport Scene once
  useEffect(() => {
    if (!canvasHostRef.current) return;
    try {
      const ctrl = new AirportSceneController(canvasHostRef.current, {
        onZoneChange: (zoneId) => {
          setCurrentZoneId(zoneId);
          setProgress((prev) => ({ ...prev, lastVisitedZoneId: zoneId }));
          showZoneToast(zoneId);
        },
        onFloorChange: (floor) => {
          setActiveFloor(floor);
        },
        onSeatedChairChange: (chairId) => {
          setSeatedChairId(chairId);
        },
        onCameraPovChange: (camId) => {
          setActiveCameraPovId(camId);
          setCameraPovZoom(1.0);
        },
        onVideotronFocusChange: (focused) => {
          setVideotronFocusMode(focused);
        },
        onHologramFocusChange: (focused) => {
          const wasFocused = hologramFocusModeRef.current;
          hologramFocusModeRef.current = focused;
          setHologramFocusMode(focused);
          if (focused) {
            setHologramHudOpen(true);
            hologramHudOpenRef.current = true;
            if (!wasFocused) {
              voiceStartListeningRef.current();
            }
          }
        },
        onOpenHologramHud: () => {
          const wasOpen = hologramFocusModeRef.current || hologramHudOpenRef.current;
          setHologramHudOpen(true);
          hologramHudOpenRef.current = true;
          useMezzanineStore.getState().setDrawerOpen(true);
          if (!wasOpen) {
            voiceStartListeningRef.current();
          }
        },
        onIntroStateChange: (playing) => {
          setIntroPlaying(playing);
        },
        onIntroZoneChange: (zoneId) => {
          setIntroTourZoneId(zoneId);
        },
        onTourStateChange: (touring, labelId, labelEn) => {
          setTourActive(touring);
          setTourStageLabel(touring && labelId && labelEn ? { id: labelId, en: labelEn } : null);
        },
        onHoverTelemetry: (data) => {
          setHoverTelemetry(data);
        },
        onSelectSystem: (systemId, componentId) => {
          setHoverTelemetry(null);
          setInspectedTarget({ systemId, componentId });
        },
        onOpenTocModal: () => {
          setHoverTelemetry(null);
          setTocModalOpen(true);
        },
        onOpenServerRackTwin: () => {
          setHoverTelemetry(null);
          setServerRackModalOpen(true);
        },
        onWindowsStatePatch: (patch) => {
          setWindowsState((prev) => ({ ...prev, ...patch }));
        },
        onOpenWindowsVideotron: (target) => {
          setHoverTelemetry(null);
          const src = target ?? 'main-laptop';
          setWindowsConsoleSource(src);
          setWindowsDisplayMode('side');
          if (src === 'left-laptop') {
            setWindowsState((prev) => ({
              ...prev,
              layoutPreset: 'focus-chrome',
              activeApp: 'chrome',
              chromeTab: 'telemetry',
              windows: createLayoutWindows('focus-chrome'),
            }));
          } else if (src === 'right-laptop') {
            setWindowsState((prev) => ({
              ...prev,
              layoutPreset: 'focus-map',
              activeApp: 'map',
              windows: createLayoutWindows('focus-map'),
            }));
          }
          setWindowsModalOpen(true);
        },
        onToggleLightCircuit: (circuitId) => {
          setLightCircuits((prev) => {
            const nextVal = !prev[circuitId];
            playSwitchClick(nextVal);
            return { ...prev, [circuitId]: nextVal };
          });
        },
        onContextLost: () => {
          setWebglFallback(true);
        },
      });
      sceneCtrlRef.current = ctrl;
      return () => {
        stopPasBroadcast();
        ctrl.dispose();
        sceneCtrlRef.current = null;
      };
    } catch {
      setWebglFallback(true);
    }
  }, [showZoneToast]);

  // Sync subsystem 3D layer filter
  useEffect(() => {
    sceneCtrlRef.current?.setSubsystemLayerFilter(activeLayerFilter);
  }, [activeLayerFilter]);

  // Sync Day / Night Mode to 3D Scene
  useEffect(() => {
    sceneCtrlRef.current?.setTimeOfDay(timeOfDay);
  }, [timeOfDay]);

  // Sync 5-Circuit Room Light Switches to 3D Scene
  useEffect(() => {
    sceneCtrlRef.current?.setLightCircuits(lightCircuits);
  }, [lightCircuits]);

  // Sync Mezzanine Laptop Windows Desktop state live to 3D Back-Wall Videotron & Laptop Screen
  useEffect(() => {
    sceneCtrlRef.current?.setWindowsDesktopState(windowsState);
  }, [windowsState]);

  const handleToggleTimeOfDay = useCallback(() => {
    setTimeOfDay((prev) => {
      const next: TimeOfDayMode = prev === 'day' ? 'night' : 'day';
      playSwitchClick(next === 'night');
      return next;
    });
  }, []);

  const handleToggleLightCircuit = useCallback((circuitId: LightCircuitId) => {
    setLightCircuits((prev) => {
      const nextVal = !prev[circuitId];
      playSwitchClick(nextVal);
      return { ...prev, [circuitId]: nextVal };
    });
  }, []);

  const handleSetAllLights = useCallback((on: boolean) => {
    playSwitchClick(on);
    setLightCircuits({
      lobby_concourse: on,
      scp_baggage: on,
      restricted_server: on,
      toc: on,
      exterior: on,
    });
  }, []);

  const handleSelectFloor = useCallback((floor: FloorLevel) => {
    setViewMode('3d');
    setInspectedTarget(null);
    setActiveFloor(floor);
    sceneCtrlRef.current?.setFloorLevel(floor);
  }, []);

  const dispatchVoiceIntent = useCallback(
    (intentId: VoiceIntentId, _parsed: ParsedVoiceIntent) => {
      setViewMode('3d');
      setHoverTelemetry(null);

      switch (intentId) {
        case 'LIGHT_ON':
          setTimeOfDay('day');
          handleSetAllLights(true);
          break;
        case 'LIGHT_OFF':
          setTimeOfDay('night');
          handleSetAllLights(false);
          break;
        case 'FLOOR_2':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          sceneCtrlRef.current?.rideElevator('L2');
          break;
        case 'FLOOR_1':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          sceneCtrlRef.current?.rideElevator('L1');
          break;
        case 'TOUR_START':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          sceneCtrlRef.current?.startCinematicTour();
          break;
        case 'TOUR_STOP':
          sceneCtrlRef.current?.stopCinematicTour(true);
          break;
        case 'GOTO_XRAY':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          setCurrentZoneId('scp');
          sceneCtrlRef.current?.focusEquipmentSystem('sys-xray');
          showZoneToast('scp');
          break;
        case 'GOTO_FIDS':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          setCurrentZoneId('concourse');
          sceneCtrlRef.current?.focusEquipmentSystem('sys-fids-pas');
          showZoneToast('concourse');
          break;
        case 'GOTO_SERVER':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          setCurrentZoneId('server');
          sceneCtrlRef.current?.teleportToZone('server');
          showZoneToast('server');
          break;
        case 'GOTO_PAS':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          setCurrentZoneId('concourse');
          sceneCtrlRef.current?.focusEquipmentSystem('sys-pas');
          setPasExternalExpandSignal((n) => n + 1);
          showZoneToast('concourse');
          break;
        case 'GOTO_VIDEOTRON':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          sceneCtrlRef.current?.focusVideotronScreen();
          break;
        case 'GOTO_CONSOLE':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          sceneCtrlRef.current?.focusMezzanineConsole(true);
          break;
        case 'GOTO_BAGGAGE':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          setCurrentZoneId('baggage');
          sceneCtrlRef.current?.teleportToZone('baggage');
          showZoneToast('baggage');
          break;
        case 'GOTO_TOC':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          setCurrentZoneId('toc');
          sceneCtrlRef.current?.teleportToZone('toc');
          showZoneToast('toc');
          break;
        case 'OPEN_WINDOWS_CHROME':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsConsoleSource('main-laptop');
          setWindowsDisplayMode('side');
          setWindowsState((prev) => ({
            ...prev,
            activeApp: 'chrome',
            layoutPreset: 'focus-chrome',
            windows: createLayoutWindows('focus-chrome'),
          }));
          sceneCtrlRef.current?.setVideotronLinkHighlight(true);
          setWindowsModalOpen(true);
          break;
        case 'OPEN_WINDOWS_MAP':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsConsoleSource('main-laptop');
          setWindowsDisplayMode('side');
          setWindowsState((prev) => ({
            ...prev,
            activeApp: 'map',
            layoutPreset: 'focus-map',
            windows: createLayoutWindows('focus-map'),
          }));
          sceneCtrlRef.current?.setVideotronLinkHighlight(true);
          setWindowsModalOpen(true);
          break;
        case 'OPEN_WINDOWS_MILESTONE':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsConsoleSource('main-laptop');
          setWindowsDisplayMode('side');
          setWindowsState((prev) => ({
            ...prev,
            activeApp: 'milestone',
            layoutPreset: 'focus-milestone',
            windows: createLayoutWindows('focus-milestone'),
          }));
          sceneCtrlRef.current?.setVideotronLinkHighlight(true);
          setWindowsModalOpen(true);
          break;
        case 'HOLOGRAM_FOCUS':
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          setHologramHudOpen(true);
          useMezzanineStore.getState().setDrawerOpen(true, 'inventory');
          sceneCtrlRef.current?.focusHologramStation('l2_overview');
          voiceStartListeningRef.current();
          break;
        case 'HOLOGRAM_EXIT':
          setHologramHudOpen(false);
          useMezzanineStore.getState().setDrawerOpen(false);
          sceneCtrlRef.current?.exitHologramFocus();
          break;
        case 'HOLOGRAM_SCALE':
          setHologramHudOpen(true);
          useMezzanineStore.getState().cycleHologramScale();
          break;
        case 'HOLOGRAM_LABELS_TOGGLE':
          setHologramHudOpen(true);
          useMezzanineStore.getState().toggle3DLabels();
          break;
        case 'HOLOGRAM_DISCONNECT':
          setHologramHudOpen(true);
          useMezzanineStore.getState().disconnectDevice();
          break;
        case 'HOLOGRAM_EQUIP_XRAY':
        case 'HOLOGRAM_EQUIP_WTMD':
        case 'HOLOGRAM_EQUIP_PAS':
        case 'HOLOGRAM_EQUIP_PABX':
        case 'HOLOGRAM_EQUIP_FIDS':
        case 'HOLOGRAM_EQUIP_CCTV':
        case 'HOLOGRAM_EQUIP_SWITCH':
        case 'HOLOGRAM_EQUIP_UPS': {
          const modMap: Record<string, string> = {
            HOLOGRAM_EQUIP_XRAY: 'mz-mod-xray',
            HOLOGRAM_EQUIP_WTMD: 'mz-mod-wtmd',
            HOLOGRAM_EQUIP_PAS: 'mz-mod-pas',
            HOLOGRAM_EQUIP_PABX: 'mz-mod-pbx',
            HOLOGRAM_EQUIP_FIDS: 'mz-mod-fids',
            HOLOGRAM_EQUIP_CCTV: 'mz-mod-cctv',
            HOLOGRAM_EQUIP_SWITCH: 'mz-mod-cisco',
            HOLOGRAM_EQUIP_UPS: 'mz-mod-ups',
          };
          setInspectedTarget(null);
          setTocModalOpen(false);
          setServerRackModalOpen(false);
          setWindowsModalOpen(false);
          setHologramHudOpen(true);
          useMezzanineStore.getState().equipDevice(modMap[intentId]);
          useMezzanineStore.getState().setDrawerOpen(true, 'inventory');
          sceneCtrlRef.current?.focusHologramStation('l2_center_showcase');
          break;
        }
      }
    },
    [handleSetAllLights, showZoneToast]
  );

  const isHologramVoiceActive = hologramFocusMode || hologramHudOpen;
  hologramFocusModeRef.current = hologramFocusMode;
  hologramHudOpenRef.current = hologramHudOpen;

  const voice = useVoiceCommands({
    lang,
    hologramActive: isHologramVoiceActive,
    onExecuteIntent: dispatchVoiceIntent,
  });
  voiceStartListeningRef.current = voice.startListening;

  // Keyboard shortcuts: 'H' toggle bottom dock, 'N' toggle Day/Night Mode, 'V' toggle Voice Sensor, '1'/'2'/'M' switch floor
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockExpanded((v) => !v);
      } else if (e.key === 'n' || e.key === 'N') {
        handleToggleTimeOfDay();
      } else if (e.key === 'v' || e.key === 'V') {
        voice.toggleListening();
      } else if (e.key === '1') {
        handleSelectFloor('L1');
      } else if (e.key === '2') {
        handleSelectFloor('L2');
      } else if (e.key === 'm' || e.key === 'M') {
        setActiveFloor((prev) => {
          const next: FloorLevel = prev === 'L1' ? 'L2' : 'L1';
          sceneCtrlRef.current?.setFloorLevel(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleToggleTimeOfDay, handleSelectFloor, voice.toggleListening]);

  const handleSelectZone = useCallback(
    (zoneId: ZoneId) => {
      setViewMode('3d');
      setInspectedTarget(null);
      setActiveFloor('L1');
      setCurrentZoneId(zoneId);
      sceneCtrlRef.current?.teleportToZone(zoneId);
      showZoneToast(zoneId);
      if (zoneId === 'toc') {
        window.setTimeout(() => setTocModalOpen(true), 650);
      }
    },
    [showZoneToast]
  );

  const handleLogComponent = useCallback((componentId: string) => {
    const comp = COMPONENT_MAP[componentId];
    if (!comp) return;
    playLogbookConfirm();
    setProgress((prev) => {
      if (prev.loggedComponentIds.includes(componentId)) return prev;
      return {
        ...prev,
        loggedComponentIds: [...prev.loggedComponentIds, componentId],
        totalXp: prev.totalXp + comp.xpReward,
      };
    });
  }, []);

  const handleSimulationCompleted = useCallback((systemId: SystemId) => {
    setProgress((prev) => {
      if (prev.completedSimulations.includes(systemId)) return prev;
      return {
        ...prev,
        completedSimulations: [...prev.completedSimulations, systemId],
        totalXp: prev.totalXp + 15,
      };
    });
  }, []);

  const handlePasBroadcastStateChange = useCallback(
    (activeZones: ZoneId[], mode: PasBroadcastMode | 'idle') => {
      setPasActive(mode !== 'idle' && activeZones.length > 0);
      sceneCtrlRef.current?.setPasBroadcastState(activeZones, mode);
      useMezzanineStore.getState().syncPasFromFloor1(activeZones, mode);
    },
    []
  );

  const handleLocateComponentIn3D = useCallback(
    (component: ElectronicComponent) => {
      setViewMode('3d');
      setTocModalOpen(false);
      setInspectedTarget(null);
      setActiveFloor('L1');
      setActiveLayerFilter(component.subsystemLayer);
      if (component.zoneId === 'server' || component.zoneId === 'baggage') {
        sceneCtrlRef.current?.teleportToZone(component.zoneId);
        setCurrentZoneId(component.zoneId);
        showZoneToast(component.zoneId);
      } else {
        sceneCtrlRef.current?.focusEquipmentSystem(component.systemId);
        setCurrentZoneId(component.zoneId);
        showZoneToast(component.zoneId);
      }
    },
    [showZoneToast]
  );

  const handleAssessmentComplete = useCallback((attempt: AssessmentAttempt) => {
    setProgress((prev) => ({
      ...prev,
      totalXp: prev.totalXp + attempt.earnedXp,
      lastAssessment: attempt,
    }));
  }, []);

  const handleResetProgress = useCallback(() => {
    setProgress(DEFAULT_PROGRESS);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const hoverSystem = hoverTelemetry ? SYSTEM_MAP[hoverTelemetry.systemId] : null;
  const hoverComponent =
    hoverTelemetry?.componentId ? COMPONENT_MAP[hoverTelemetry.componentId] : null;
  const hoverIsLogged = hoverComponent
    ? progress.loggedComponentIds.includes(hoverComponent.id)
    : false;
  const hoverCameraPov = hoverTelemetry?.cameraPovId
    ? MILESTONE_CAMERAS.find((c) => c.id === hoverTelemetry.cameraPovId) ?? null
    : null;
  const activeCameraPov = activeCameraPovId
    ? MILESTONE_CAMERAS.find((c) => c.id === activeCameraPovId) ?? null
    : null;

  const handleCycleActiveCameraPov = useCallback(
    (delta: number) => {
      const curIdx = activeCameraPovId
        ? MILESTONE_CAMERAS.findIndex((c) => c.id === activeCameraPovId)
        : 0;
      const nextIdx = (curIdx + delta + MILESTONE_CAMERAS.length) % MILESTONE_CAMERAS.length;
      const nextCam = MILESTONE_CAMERAS[nextIdx];
      setViewMode('3d');
      setInspectedTarget(null);
      sceneCtrlRef.current?.jumpToCameraPov(nextCam.id);
    },
    [activeCameraPovId]
  );

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#323232] text-[#F5F3EE] select-none font-seasons">
      {/* Persistent Top Header */}
      <TopHeader
        lang={lang}
        onToggleLang={setLang}
        viewMode={viewMode}
        onSetViewMode={(mode) => {
          setViewMode(mode);
          setHoverTelemetry(null);
        }}
        currentZoneId={currentZoneId}
        onSelectZone={handleSelectZone}
        timeOfDay={timeOfDay}
        onToggleTimeOfDay={handleToggleTimeOfDay}
        lightCircuits={lightCircuits}
        onToggleLightCircuit={handleToggleLightCircuit}
        onSetAllLights={handleSetAllLights}
        voiceListening={voice.listening}
        voicePanelOpen={voice.panelOpen}
        voiceSupported={voice.supported}
        voiceHasError={voice.status === 'error'}
        onToggleVoiceMic={voice.toggleListening}
        onToggleVoicePanel={() => voice.setPanelOpen((v) => !v)}
      />

      {/* Voice Command Sensor & Text Fallback Bar */}
      {!inspectedTarget && !tocModalOpen && !serverRackModalOpen && !(windowsModalOpen && windowsDisplayMode === 'full') && (
        <VoiceCommandBar
          lang={lang}
          supported={voice.supported}
          listening={voice.listening}
          micActive={voice.micActive}
          micLevel={voice.micLevel}
          transcribing={voice.transcribing}
          engineMode={voice.engineMode}
          status={voice.status}
          transcript={voice.transcript}
          lastResult={voice.lastResult}
          errorMsg={voice.errorMsg}
          panelOpen={voice.panelOpen}
          hologramActive={isHologramVoiceActive}
          onToggleListening={voice.toggleListening}
          onFlushRecordedSpeech={voice.flushRecordedSpeech}
          onClosePanel={() => {
            voice.stopListening();
            voice.setPanelOpen(false);
            voice.clearFeedback();
          }}
          onSubmitTextCommand={voice.submitTextCommand}
        />
      )}

      {/* Dedicated WebGL 3D Airport Viewport Container */}
      <div
        ref={canvasHostRef}
        className={`fixed inset-0 z-0 ${viewMode === 'directory' ? 'invisible pointer-events-none' : 'visible'}`}
      />

      {/* WebGL Context Lost / Unavailable Graceful Fallback */}
      {webglFallback && viewMode === '3d' && (
        <div className="fixed inset-0 z-10 bg-[#323232] text-[#F5F3EE] flex flex-col items-center justify-center p-6 text-center">
          <h2 className="font-charm text-2xl sm:text-3xl font-bold text-[#F5F3EE]">
            <span className="marker-highlight-full">
              {lang === 'id' ? 'Mode Direktori 2D Tersedia' : '2D Directory Fallback Available'}
            </span>
          </h2>
          <p className="text-sm text-[#D6D3CB] mt-2 max-w-md">
            {lang === 'id'
              ? 'Konteks WebGL 3D sedang tidak aktif pada perangkat ini. Anda tetap dapat mempelajari seluruh 26 komponen ElBan dan mengikuti evaluasi TOC melalui Mode Direktori.'
              : 'WebGL 3D context is unavailable on this device. You can still study all 26 ElBan components and complete the TOC assessment via Directory Mode.'}
          </p>
          <button
            type="button"
            onClick={() => setViewMode('directory')}
            className="mt-5 px-5 py-2.5 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] text-sm font-bold cursor-pointer transition-colors"
          >
            {lang === 'id' ? 'Buka Mode Direktori 2D' : 'Open 2D Directory Mode'}
          </button>
        </div>
      )}

      {/* ==================== 3D MODE HUD OVERLAYS ==================== */}
      {viewMode === '3d' && !webglFallback && (
        <>
          {/* Contextual Zone Toast (Top-Center below Header) */}
          {zoneToast &&
            !introPlaying &&
            !inspectedTarget &&
            !tocModalOpen &&
            !serverRackModalOpen &&
            !(windowsModalOpen && windowsDisplayMode === 'full') &&
            !voice.panelOpen &&
            !voice.listening &&
            voice.status === 'idle' && (
            <div className="fixed top-20 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] pointer-events-none">
              <div className="bg-[#323232]/96 text-[#F5F3EE] text-xs sm:text-sm font-medium px-4 py-2 rounded-lg border border-[#FFDB00]/45 shadow-lg text-center">
                <span key={zoneToast} className="marker-highlight-multiline">
                  {zoneToast}
                </span>
              </div>
            </div>
          )}

          {/* Contextual Server Room Quick-Launch Button for 42U Digital Twin */}
          {currentZoneId === 'server' && !introPlaying && !inspectedTarget && !tocModalOpen && !serverRackModalOpen && !windowsModalOpen && (
            <div className="fixed top-20 right-4 z-20">
              <button
                type="button"
                onClick={() => setServerRackModalOpen(true)}
                className="px-4 py-2 rounded-xl bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] text-xs sm:text-sm font-bold shadow-lg border border-[#FFDB00] flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Server className="w-4 h-4" />
                <span>
                  {lang === 'id'
                    ? 'Buka 42U Rak Server Digital Twin'
                    : 'Open 42U Server Rack Digital Twin'}
                </span>
              </button>
            </div>
          )}

          {/* Cinematic Intro Overlay with Skip Button */}
          {introPlaying && (
            <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-3 px-4 text-center">
              <div className="bg-[#323232]/95 text-[#F5F3EE] px-6 py-4 rounded-xl border border-[#FFDB00]/45 shadow-2xl max-w-xl w-full">
                <div className="font-mono-tech text-[11px] text-[#FFDB00] tracking-wider">
                  <span className="marker-highlight-underline">
                    Walk-In ElBan · Virtual Airport Site Visit
                  </span>
                </div>
                <div className="font-charm text-xl sm:text-2xl font-bold text-white mt-1.5 leading-snug">
                  <span className="marker-highlight-multiline marker-delay-1">
                    {lang === 'id'
                      ? 'Jelajahi 9 Zona Terminal & Bedah 6 Sistem Elektronika Bandara'
                      : 'Explore 9 Terminal Zones & Dissect 6 Airport Electronics Systems'}
                  </span>
                </div>
                <div className="text-sm text-[#D6D3CB] mt-2">
                  <span>{lang === 'id' ? 'Menjelajahi: ' : 'Exploring: '}</span>
                  <span
                    key={introTourZoneId}
                    className="marker-highlight font-bold"
                  >
                    {lang === 'id'
                      ? ZONE_MAP[introTourZoneId]?.name_id
                      : ZONE_MAP[introTourZoneId]?.name_en}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => sceneCtrlRef.current?.skipIntro()}
                className="px-5 py-2.5 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] text-sm font-bold shadow-lg border border-[#FFDB00] flex items-center gap-2 cursor-pointer transition-colors"
              >
                <FastForward className="w-4 h-4 text-[#242424]" />
                <span>{lang === 'id' ? 'Lewati intro' : 'Skip intro'}</span>
              </button>
            </div>
          )}

          {/* Hover Technical Telemetry Tooltip */}
          {hoverTelemetry && !inspectedTarget && !tocModalOpen && !serverRackModalOpen && !(windowsModalOpen && windowsDisplayMode === 'full') && !introPlaying && (
            <div
              className="fixed z-30 pointer-events-none bg-[#323232]/96 border border-[#FFDB00]/45 rounded-xl shadow-2xl px-3.5 py-2.5 w-64 text-[#F5F3EE]"
              style={{
                left: Math.min(hoverTelemetry.screenX + 16, window.innerWidth - 280),
                top: Math.min(hoverTelemetry.screenY + 16, window.innerHeight - 140),
              }}
            >
              {hoverCameraPov ? (
                <>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono-tech font-semibold text-[#FFDB00]">
                      {hoverCameraPov.code} · {hoverCameraPov.resolution}
                    </span>
                    <span className="font-mono-tech font-bold text-emerald-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                      ACTIVE · LIVE
                    </span>
                  </div>
                  <div className="font-charm text-base font-bold text-white mt-0.5 leading-snug">
                    <span key={`cam-${hoverCameraPov.id}`} className="marker-highlight-multiline">
                      {lang === 'id' ? hoverCameraPov.name_id : hoverCameraPov.name_en}
                    </span>
                  </div>
                  <div className="text-xs text-[#D6D3CB] mt-0.5">
                    {lang === 'id' ? hoverCameraPov.zoneLabel : hoverCameraPov.zoneLabelEn} · {hoverCameraPov.fps} FPS
                  </div>
                  <div className="text-xs text-[#FFDB00] font-semibold mt-1.5 flex items-center gap-1">
                    <MousePointerClick className="w-3.5 h-3.5 text-[#FFDB00]" />
                    <span>
                      {lang === 'id'
                        ? 'Klik kamera untuk lompat ke POV 3D'
                        : 'Click camera to jump to 3D POV'}
                    </span>
                  </div>
                </>
              ) : hoverTelemetry.gamingChairId ? (
                <>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono-tech font-semibold text-[#FFDB00]">
                      {hoverTelemetry.gamingChairId === 'center'
                        ? lang === 'id' ? 'Kursi Gaming · Tengah' : 'Gaming Chair · Center'
                        : hoverTelemetry.gamingChairId === 'left'
                          ? lang === 'id' ? 'Kursi Gaming · Kiri' : 'Gaming Chair · Left'
                          : lang === 'id' ? 'Kursi Gaming · Kanan' : 'Gaming Chair · Right'}
                    </span>
                    <span className="font-mono-tech font-bold text-emerald-400">
                      POV DUDUK
                    </span>
                  </div>
                  <div className="font-charm text-base font-bold text-white mt-0.5">
                    <span key={`chair-${hoverTelemetry.gamingChairId}`} className="marker-highlight-multiline">
                      {lang === 'id' ? 'Duduk di Kursi Operator' : 'Sit in Operator Chair'}
                    </span>
                  </div>
                  <div className="text-xs text-[#D6D3CB] mt-0.5">
                    {hoverTelemetry.gamingChairId === 'center'
                      ? lang === 'id'
                        ? 'Menghadap TUF Gaming A15 Host & Videotron'
                        : 'Facing TUF Gaming A15 Host & Videotron'
                      : hoverTelemetry.gamingChairId === 'left'
                        ? lang === 'id'
                          ? 'Menghadap TUF Gaming A15 Unit 1 (Telemetri)'
                          : 'Facing TUF Gaming A15 Unit 1 (Telemetry)'
                        : lang === 'id'
                          ? 'Menghadap TUF Gaming A15 Unit 2 (Diagnostik)'
                          : 'Facing TUF Gaming A15 Unit 2 (Diagnostics)'}
                  </div>
                  <div className="text-xs text-[#FFDB00] font-semibold mt-1.5 flex items-center gap-1">
                    <MousePointerClick className="w-3.5 h-3.5 text-[#FFDB00]" />
                    <span>
                      {lang === 'id'
                        ? 'Klik kursi untuk POV duduk'
                        : 'Click chair for seated POV'}
                    </span>
                  </div>
                </>
              ) : hoverTelemetry.isWindowsVideotron ? (
                <>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono-tech font-semibold text-[#FFDB00]">
                      {hoverTelemetry.consoleTarget === 'left-laptop'
                        ? 'TUF Gaming A15 · Unit 1'
                        : hoverTelemetry.consoleTarget === 'right-laptop'
                          ? 'TUF Gaming A15 · Unit 2'
                          : hoverTelemetry.consoleTarget === 'console'
                            ? lang === 'id' ? 'Workstation Mezanin U' : 'Mezzanine Workstation'
                            : hoverTelemetry.consoleTarget === 'main-laptop'
                              ? 'TUF Gaming A15 · Host'
                              : 'Windows Display Videotron'}
                    </span>
                    <span
                      className={`font-mono-tech font-bold ${
                        hoverTelemetry.consoleTarget === 'videotron' && !windowsState.hdmiConnected
                          ? 'text-rose-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {hoverTelemetry.consoleTarget === 'left-laptop'
                        ? 'TELEMETRI'
                        : hoverTelemetry.consoleTarget === 'right-laptop'
                          ? 'DIAGNOSTIK'
                          : windowsState.hdmiConnected
                            ? 'HDMI-1'
                            : 'NO SIGNAL'}
                    </span>
                  </div>
                  <div className="font-charm text-base font-bold text-white mt-0.5">
                    <span key={`windows-vt-${hoverTelemetry.consoleTarget ?? 'vt'}`} className="marker-highlight-multiline">
                      {hoverTelemetry.consoleTarget === 'left-laptop'
                        ? lang === 'id' ? 'Monitoring Status Lantai 1' : 'Floor 1 Telemetry Monitor'
                        : hoverTelemetry.consoleTarget === 'right-laptop'
                          ? lang === 'id' ? 'Diagnostik Jaringan & Node' : 'Network & Node Diagnostics'
                          : hoverTelemetry.consoleTarget === 'console'
                            ? lang === 'id' ? 'Meja Konsol & Kursi Gaming' : 'Command Console & Chairs'
                            : lang === 'id' ? 'TUF Gaming A15 ⇄ Videotron' : 'TUF Gaming A15 ⇄ Videotron'}
                    </span>
                  </div>
                  <div className="text-xs text-[#D6D3CB] mt-0.5">
                    {hoverTelemetry.consoleTarget === 'left-laptop'
                      ? 'Lapisan 3D · Saklar Ruangan · PAS 100V Line'
                      : hoverTelemetry.consoleTarget === 'right-laptop'
                        ? 'Fiber 10G · Milestone Ping · Detail Bandara'
                        : 'Windows 11 · Chrome · Milestone POV · Peta Indonesia'}
                  </div>
                  <div className="text-xs text-[#FFDB00] font-semibold mt-1.5 flex items-center gap-1">
                    <MousePointerClick className="w-3.5 h-3.5 text-[#FFDB00] shrink-0" />
                    <span>
                      {hoverTelemetry.uvActionLabel
                        ? hoverTelemetry.uvActionLabel
                        : hoverTelemetry.consoleTarget === 'videotron' && !videotronFocusMode
                          ? lang === 'id'
                            ? 'Klik untuk Fokus Layar Videotron'
                            : 'Click to Focus Videotron Screen'
                          : hoverTelemetry.consoleTarget === 'left-laptop' ||
                              hoverTelemetry.consoleTarget === 'right-laptop' ||
                              hoverTelemetry.consoleTarget === 'main-laptop'
                            ? lang === 'id'
                              ? 'Klik untuk buka editor layar di kanan'
                              : 'Click to open right-side screen editor'
                            : lang === 'id'
                              ? 'Klik untuk kontrol Windows & Videotron'
                              : 'Click to control Windows & Videotron'}
                    </span>
                  </div>
                </>
              ) : hoverTelemetry.isHologramStation ? (
                (() => {
                  const holoState = useMezzanineStore.getState();
                  const equipped = holoState.mezzanine.equippedDeviceId
                    ? MEZZANINE_MODULE_MAP[holoState.mezzanine.equippedDeviceId]
                    : undefined;
                  const targetLabel =
                    hoverTelemetry.hologramTarget === 'left_panel'
                      ? lang === 'id' ? 'Left Panel · Katalog Airport Tech' : 'Left Panel · Airport Tech Catalog'
                      : hoverTelemetry.hologramTarget === 'center_panel'
                        ? lang === 'id' ? 'Center Showcase · Proyeksi Utama' : 'Center Showcase · Main Projection'
                        : hoverTelemetry.hologramTarget === 'right_panel'
                          ? lang === 'id' ? 'Right Diagnostics · Sinyal & Skematik' : 'Right Diagnostics · Signal & Schematic'
                          : hoverTelemetry.hologramTarget === 'model'
                            ? lang === 'id' ? 'Model Hologram 3D Aktif' : 'Active 3D Hologram Model'
                            : lang === 'id' ? 'Proyektor Hologram Meja (L2)' : 'Tabletop Hologram Projector (L2)';
                  return (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono-tech font-semibold text-cyan-300">
                          {equipped ? equipped.code : 'STANDBY'}
                        </span>
                        <span className="font-mono-tech font-bold text-[#FFDB00]">
                          {holoState.mezzanine.hologramScale === 0
                            ? 'OFF'
                            : `${holoState.mezzanine.hologramScale.toFixed(1)}x`}
                        </span>
                      </div>
                      <div className="font-charm text-base font-bold text-white mt-0.5">
                        {targetLabel}
                      </div>
                      <div className="text-xs text-[#D6D3CB] mt-0.5">
                        {equipped
                          ? lang === 'id' ? equipped.name_id : equipped.name_en
                          : lang === 'id' ? 'Tidak ada perangkat terhubung' : 'No device equipped'}
                      </div>
                      <div className="text-xs text-[#FFDB00] font-semibold mt-1.5 flex items-center gap-1">
                        <MousePointerClick className="w-3.5 h-3.5 text-[#FFDB00]" />
                        <span>
                          {lang === 'id'
                            ? 'Klik untuk fokus & kontrol Hologram 3D'
                            : 'Click to focus & control 3D Hologram'}
                        </span>
                      </div>
                    </>
                  );
                })()
              ) : hoverTelemetry.elevatorFloorTarget ? (
                <>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-mono-tech font-semibold text-[#FFDB00]">
                      {lang === 'id' ? 'Lift Kaca Panoramik' : 'Panoramic Glass Lift'}
                    </span>
                    <span className="font-mono-tech font-bold text-[#FFDB00]">
                      {hoverTelemetry.elevatorFloorTarget === 'L2' ? 'L1 ▲ L2' : 'L2 ▼ L1'}
                    </span>
                  </div>
                  <div className="font-charm text-base font-bold text-white mt-0.5">
                    <span key={hoverTelemetry.elevatorFloorTarget} className="marker-highlight-multiline">
                      {lang === 'id' ? 'Akses Lantai 2 (Mezanin U)' : 'Floor 2 Access (U-Mezzanine)'}
                    </span>
                  </div>
                  <div className="text-xs text-[#D6D3CB] mt-1 flex items-center gap-1">
                    <MousePointerClick className="w-3.5 h-3.5 text-[#FFDB00]" />
                    <span>
                      {lang === 'id'
                        ? hoverTelemetry.elevatorFloorTarget === 'L2'
                          ? 'Klik untuk naik lift ke Mezanin'
                          : 'Klik untuk turun lift ke Lantai 1'
                        : hoverTelemetry.elevatorFloorTarget === 'L2'
                          ? 'Click to ride lift up to Mezzanine'
                          : 'Click to ride lift down to Floor 1'}
                    </span>
                  </div>
                </>
              ) : hoverTelemetry.lightSwitchCircuitId ? (
                (() => {
                  const meta = LIGHT_CIRCUIT_META.find((m) => m.id === hoverTelemetry.lightSwitchCircuitId);
                  const isOn = lightCircuits[hoverTelemetry.lightSwitchCircuitId];
                  return (
                    <>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono-tech font-semibold text-[#FFDB00]">
                          {lang === 'id' ? 'Saklar Lampu 3D' : '3D Light Switch'}
                        </span>
                        <span
                          className={`font-mono-tech font-bold ${
                            isOn ? 'text-[#FFDB00]' : 'text-[#A8A59E]'
                          }`}
                        >
                          {isOn ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <div className="font-charm text-base font-bold text-white mt-0.5">
                        <span key={hoverTelemetry.lightSwitchCircuitId} className="marker-highlight-multiline">
                          {meta ? (lang === 'id' ? meta.name_id : meta.name_en) : ''}
                        </span>
                      </div>
                      <div className="text-xs text-[#D6D3CB] mt-1 flex items-center gap-1">
                        <MousePointerClick className="w-3.5 h-3.5 text-[#FFDB00]" />
                        <span>
                          {lang === 'id'
                            ? isOn
                              ? 'Klik untuk mematikan lampu ruangan'
                              : 'Klik untuk menyalakan lampu ruangan'
                            : isOn
                              ? 'Click to switch room light OFF'
                              : 'Click to switch room light ON'}
                        </span>
                      </div>
                    </>
                  );
                })()
              ) : hoverTelemetry.isServerRackTwin ? (
                <>
                  <div className="font-mono-tech text-[11px] font-semibold text-[#FFDB00]">
                    Zona 07 · Rak Server 42U
                  </div>
                  <div className="font-charm text-base font-bold text-white mt-0.5">
                    <span key="rack-twin-hover" className="marker-highlight-multiline">
                      42U Network Rack Digital Twin
                    </span>
                  </div>
                  <div className="text-xs text-[#D6D3CB] mt-0.5">
                    MikroTik CRS326 · CCR2004 · KVM 18.5&quot; · Dell R360 · APC 3000VA · PDU
                  </div>
                  <div className="text-xs text-[#FFDB00] font-semibold mt-1.5 flex items-center gap-1">
                    <MousePointerClick className="w-3.5 h-3.5 text-[#FFDB00]" />
                    <span>
                      {lang === 'id'
                        ? 'Klik untuk membuka 42U Digital Twin'
                        : 'Click to open 42U Digital Twin'}
                    </span>
                  </div>
                </>
              ) : hoverTelemetry.isTocConsole ? (
                <>
                  <div className="font-mono-tech text-[11px] font-semibold text-[#FFDB00]">
                    Zona 09 · Ruang TOC
                  </div>
                  <div className="font-charm text-base font-bold text-white mt-0.5">
                    <span key="toc-console-hover" className="marker-highlight-multiline">
                      {lang === 'id' ? 'Meja Evaluasi & Logbook TOC' : 'TOC Evaluation & Logbook Desk'}
                    </span>
                  </div>
                  <div className="text-xs text-[#D6D3CB] mt-1 flex items-center gap-1">
                    <MousePointerClick className="w-3.5 h-3.5 text-[#FFDB00]" />
                    <span>{lang === 'id' ? 'Klik untuk membuka Uji Kompetensi' : 'Click to open Competency Test'}</span>
                  </div>
                </>
              ) : (
                hoverSystem && (
                  <>
                    <div className="flex items-center justify-between text-[11px] text-[#B8B5AE]">
                      <span className="font-mono-tech font-semibold text-[#FFDB00]">
                        {hoverSystem.code} · {hoverSystem.shortLabel}
                      </span>
                      {hoverComponent && (
                        <span className={hoverIsLogged ? 'text-emerald-400 font-semibold' : 'text-[#FFDB00] font-medium'}>
                          {hoverIsLogged
                            ? lang === 'id' ? 'Di Logbook' : 'Logged'
                            : lang === 'id' ? 'Belum dipelajari' : 'Not logged'}
                        </span>
                      )}
                    </div>
                    <div className="font-charm text-base font-bold text-white mt-0.5 leading-snug">
                      <span
                        key={hoverComponent ? hoverComponent.id : hoverSystem.id}
                        className="marker-highlight-multiline"
                      >
                        {hoverComponent
                          ? lang === 'id' ? hoverComponent.name_id : hoverComponent.name_en
                          : lang === 'id' ? hoverSystem.name_id : hoverSystem.name_en}
                      </span>
                    </div>
                    {hoverComponent && (
                      <div className="text-xs text-[#D6D3CB] mt-0.5">
                        {lang === 'id'
                          ? SUBSYSTEM_LAYER_LABELS[hoverComponent.subsystemLayer].id
                          : SUBSYSTEM_LAYER_LABELS[hoverComponent.subsystemLayer].en}
                      </div>
                    )}
                    <div className="text-xs text-[#FFDB00] font-semibold mt-1.5 flex items-center gap-1">
                      <MousePointerClick className="w-3.5 h-3.5" />
                      <span>{lang === 'id' ? 'Klik untuk inspeksi 3D & simulasi' : 'Click for 3D dissection & simulation'}</span>
                    </div>
                  </>
                )
              )}
            </div>
          )}

          {/* Unified Collapsible Bottom Control Dock (Floor Switcher + Unified 8-Camera POV + Subsystem Filter) */}
          {!introPlaying && !inspectedTarget && !tocModalOpen && !serverRackModalOpen && !(windowsModalOpen && windowsDisplayMode === 'full') && (
            <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[min(900px,94vw)]">
              {/* Active 3D Camera POV HUD Bar */}
              {activeCameraPov && (
                <div className="mb-2 bg-[#1c212b]/96 border border-[#FFDB00]/65 rounded-xl shadow-2xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-mono-tech font-bold text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                    <span>LIVE POV</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleCycleActiveCameraPov(-1)}
                      className="p-1 rounded bg-[#2c3340] hover:bg-[#3b4454] text-white cursor-pointer"
                      title={lang === 'id' ? 'Kamera Sebelumnya' : 'Previous Camera'}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono-tech font-bold text-[#FFDB00] px-1.5">
                      {activeCameraPov.code} · {lang === 'id' ? activeCameraPov.name_id : activeCameraPov.name_en}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCycleActiveCameraPov(1)}
                      className="p-1 rounded bg-[#2c3340] hover:bg-[#3b4454] text-white cursor-pointer"
                      title={lang === 'id' ? 'Kamera Berikutnya' : 'Next Camera'}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Optical PTZ Zoom Presets */}
                  <div className="flex items-center gap-1 border-l border-slate-700 pl-2">
                    <span className="font-mono-tech text-[11px] text-slate-300 mr-0.5">PTZ:</span>
                    {[1.0, 1.5, 2.0].map((z) => (
                      <button
                        key={z}
                        type="button"
                        onClick={() => {
                          setCameraPovZoom(z);
                          sceneCtrlRef.current?.setCameraPovZoom(z);
                        }}
                        className={`px-1.5 py-0.5 rounded font-mono-tech text-[11px] font-semibold cursor-pointer transition-colors ${
                          Math.abs(cameraPovZoom - z) < 0.05
                            ? 'bg-sky-400 text-slate-950 font-bold'
                            : 'bg-[#2c3340] text-slate-200 hover:bg-[#3b4454]'
                        }`}
                      >
                        {z.toFixed(1)}x
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setWindowsState((prev) => ({
                        ...prev,
                        activeApp: 'milestone',
                        layoutPreset: 'focus-milestone',
                        milestoneSoloCamId: activeCameraPov.id,
                        windows: {
                          ...prev.windows,
                          milestone: { ...prev.windows.milestone, open: true, minimized: false, x: 2, y: 3, w: 96, h: 90, zIndex: 12 },
                          chrome: { ...prev.windows.chrome, minimized: true, zIndex: 5 },
                          map: { ...prev.windows.map, minimized: true, zIndex: 5 },
                        },
                      }));
                      sceneCtrlRef.current?.setVideotronLinkHighlight(true);
                      setWindowsDisplayMode('full');
                      setWindowsModalOpen(true);
                    }}
                    className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-300 font-semibold cursor-pointer transition-colors"
                  >
                    {lang === 'id' ? 'Sinkron Milestone' : 'Sync Milestone'}
                  </button>

                  <button
                    type="button"
                    onClick={() => sceneCtrlRef.current?.exitCameraPov()}
                    className="px-2 py-1 rounded bg-[#FFDB00] hover:bg-[#E6C500] text-[#1f242d] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{lang === 'id' ? 'Mode Bebas (ESC)' : 'Free Walk (ESC)'}</span>
                  </button>
                </div>
              )}

              {/* Active 3D Videotron Direct-Focus HUD Bar */}
              {videotronFocusMode && !activeCameraPov && (
                <div className="mb-2 bg-[#1c212b]/96 border border-sky-400/65 rounded-xl shadow-2xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-mono-tech font-bold text-sky-300">
                    <Monitor className="w-3.5 h-3.5 text-sky-300" />
                    <span>{lang === 'id' ? 'FOKUS VIDEOTRON 3D' : '3D VIDEOTRON FOCUS'}</span>
                  </div>

                  <div className="flex items-center gap-1 border-l border-slate-700 pl-2">
                    {(
                      [
                        { id: 'overview', label: '3-Grid' },
                        { id: 'focus-chrome', label: 'Chrome' },
                        { id: 'focus-milestone', label: 'Milestone' },
                        { id: 'focus-map', label: lang === 'id' ? 'Peta' : 'Map' },
                        { id: 'pip', label: 'PiP' },
                      ] as const
                    ).map((preset) => {
                      const active = windowsState.layoutPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            setWindowsState((prev) => ({
                              ...prev,
                              layoutPreset: preset.id,
                              activeApp:
                                preset.id === 'focus-chrome'
                                  ? 'chrome'
                                  : preset.id === 'focus-milestone'
                                    ? 'milestone'
                                    : preset.id === 'focus-map'
                                      ? 'map'
                                      : prev.activeApp,
                              windows: createLayoutWindows(preset.id),
                            }))
                          }
                          className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors flex items-center gap-1 ${
                            active
                              ? 'bg-[#FFDB00] text-[#1f242d] font-bold'
                              : 'bg-[#2c3340] text-slate-200 hover:bg-[#3b4454]'
                          }`}
                        >
                          {preset.id === 'pip' && <PictureInPicture2 className="w-3 h-3" />}
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setWindowsState((prev) => ({
                        ...prev,
                        hdmiConnected: !prev.hdmiConnected,
                      }))
                    }
                    className={`px-2 py-1 rounded border font-mono-tech font-semibold cursor-pointer transition-colors flex items-center gap-1 ${
                      windowsState.hdmiConnected
                        ? 'bg-emerald-500/20 hover:bg-emerald-500/35 border-emerald-400/50 text-emerald-300'
                        : 'bg-rose-500/25 hover:bg-rose-500/40 border-rose-400/60 text-rose-200'
                    }`}
                  >
                    <Cable className="w-3.5 h-3.5" />
                    <span>
                      {windowsState.hdmiConnected
                        ? 'HDMI-1 ON'
                        : 'HDMI-1 OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setWindowsConsoleSource('videotron');
                      sceneCtrlRef.current?.setVideotronLinkHighlight(true);
                      setWindowsDisplayMode('full');
                      setWindowsModalOpen(true);
                    }}
                    className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 font-semibold cursor-pointer transition-colors flex items-center gap-1"
                  >
                    <Laptop className="w-3.5 h-3.5" />
                    <span>{lang === 'id' ? 'Desktop Penuh' : 'Full Desktop'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => sceneCtrlRef.current?.exitVideotronFocus()}
                    className="px-2 py-1 rounded bg-[#FFDB00] hover:bg-[#E6C500] text-[#1f242d] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{lang === 'id' ? 'Keluar Fokus (ESC)' : 'Exit Focus (ESC)'}</span>
                  </button>
                </div>
              )}

              {/* Quick 8-Camera Unified POV Selector Popover */}
              {cameraPovDrawerOpen && (
                <div className="mb-2 bg-[#232730]/98 border border-[#FFDB00]/45 rounded-xl shadow-2xl p-2.5 w-full max-w-[760px]">
                  <div className="flex items-center justify-between mb-2 px-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#FFDB00]">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                      <Camera className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'id'
                          ? '8/8 Kamera Aktif (LIVE) — Pilih POV 3D Instan'
                          : '8/8 Cameras Active (LIVE) — Instant 3D POV'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCameraPovDrawerOpen(false)}
                      className="p-1 rounded hover:bg-slate-700 text-slate-300 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {MILESTONE_CAMERAS.map((cam) => {
                      const isActive = activeCameraPovId === cam.id;
                      const zoneTag =
                        cam.locationType === 'OUTDOOR'
                          ? lang === 'id' ? 'LUAR' : 'EXT'
                          : cam.locationType === 'INDOOR_L1'
                            ? 'L1'
                            : 'L2';
                      return (
                        <button
                          key={cam.id}
                          type="button"
                          onClick={() => {
                            setViewMode('3d');
                            setInspectedTarget(null);
                            setCameraPovDrawerOpen(false);
                            sceneCtrlRef.current?.jumpToCameraPov(cam.id);
                          }}
                          className={`p-2 rounded-lg text-left border cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-[#FFDB00] text-[#1f242d] border-[#FFDB00]'
                              : 'bg-[#171a21] hover:bg-[#2c3240] text-slate-100 border-slate-700/80'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono-tech font-bold">
                            <span className={isActive ? 'text-[#1f242d]' : 'text-[#FFDB00]'}>
                              {cam.code} · {zoneTag}
                            </span>
                            <span className={`flex items-center gap-1 ${isActive ? 'text-emerald-900' : 'text-emerald-400'}`}>
                              <span className={`w-1.5 h-1.5 rounded-full inline-block ${isActive ? 'bg-emerald-900' : 'bg-emerald-400'}`} />
                              LIVE
                            </span>
                          </div>
                          <div className="text-[11px] font-semibold mt-0.5 truncate">
                            {lang === 'id' ? cam.name_id : cam.name_en}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mb-1.5 flex flex-wrap items-center justify-center gap-1.5">
                <div
                  className="inline-flex items-center p-0.5 rounded-md bg-[#323232]/95 border border-[#4A4A4A] shadow-md"
                  role="group"
                  aria-label={lang === 'id' ? 'Pilih Lantai' : 'Select Floor'}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectFloor('L1')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors ${
                      activeFloor === 'L1'
                        ? 'bg-[#FFDB00] text-[#242424] font-bold'
                        : 'text-[#E6E3DC] hover:bg-[#3D3D3D]'
                    }`}
                  >
                    {lang === 'id' ? 'Lantai 1' : 'Floor 1'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectFloor('L2')}
                    className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition-colors ${
                      activeFloor === 'L2'
                        ? 'bg-[#FFDB00] text-[#242424] font-bold'
                        : 'text-[#E6E3DC] hover:bg-[#3D3D3D]'
                    }`}
                  >
                    {lang === 'id' ? 'Lantai 2 · Mezanin' : 'Floor 2 · Mezzanine'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setViewMode('3d');
                    setInspectedTarget(null);
                    sceneCtrlRef.current?.rideElevator();
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#323232]/95 hover:bg-[#3D3D3D] border border-[#FFDB00]/45 text-xs font-semibold text-[#FFDB00] shadow-md flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>
                    {activeFloor === 'L1'
                      ? lang === 'id' ? 'Naik Lift ke L2' : 'Ride Lift to L2'
                      : lang === 'id' ? 'Turun Lift ke L1' : 'Ride Lift to L1'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCameraPovDrawerOpen((v) => !v)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-semibold shadow-md flex items-center gap-1.5 cursor-pointer transition-colors ${
                    cameraPovDrawerOpen || activeCameraPovId
                      ? 'bg-emerald-500 text-[#0f172a] border-emerald-400 font-bold'
                      : 'bg-[#323232]/95 hover:bg-[#3D3D3D] border-emerald-400/50 text-emerald-300'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'id' ? 'POV Kamera (8 LIVE)' : 'Camera POV (8 LIVE)'}
                  </span>
                </button>

                {activeFloor === 'L2' && (
                  <>
                    {seatedChairId && (
                      <button
                        type="button"
                        onClick={() => sceneCtrlRef.current?.standUpFromChair()}
                        className="px-2.5 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-[#0f172a] text-xs font-bold shadow-md flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>
                          {lang === 'id'
                            ? `Berdiri dari Kursi ${seatedChairId === 'center' ? 'Tengah' : seatedChairId === 'left' ? 'Kiri' : 'Kanan'} (Esc)`
                            : `Stand Up · ${seatedChairId === 'center' ? 'Center' : seatedChairId === 'left' ? 'Left' : 'Right'} Chair (Esc)`}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('3d');
                        setInspectedTarget(null);
                        sceneCtrlRef.current?.focusMezzanineConsole(true);
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#323232]/95 hover:bg-[#3D3D3D] border border-sky-400/50 text-xs font-semibold text-sky-300 shadow-md flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'id' ? 'Fokus Konsol Mezanin' : 'Focus Mezzanine Console'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('3d');
                        setInspectedTarget(null);
                        if (videotronFocusMode) {
                          sceneCtrlRef.current?.exitVideotronFocus();
                        } else {
                          sceneCtrlRef.current?.focusVideotronScreen();
                        }
                      }}
                      className={`px-2.5 py-1 rounded-md border text-xs font-semibold shadow-md flex items-center gap-1.5 cursor-pointer transition-colors ${
                        videotronFocusMode
                          ? 'bg-sky-400 text-[#0f172a] border-sky-300 font-bold'
                          : 'bg-[#323232]/95 hover:bg-[#3D3D3D] border-sky-400/50 text-sky-200'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>
                        {videotronFocusMode
                          ? lang === 'id' ? 'Keluar Fokus Layar' : 'Exit Screen Focus'
                          : lang === 'id' ? 'Fokus Layar Videotron' : 'Focus Videotron Screen'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHoverTelemetry(null);
                        setWindowsConsoleSource('main-laptop');
                        setWindowsDisplayMode('side');
                        sceneCtrlRef.current?.setVideotronLinkHighlight(true);
                        setWindowsModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] text-xs font-bold shadow-md flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      <Laptop className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'id' ? 'Kontrol Laptop & Videotron' : 'Laptop & Videotron'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHoverTelemetry(null);
                        setViewMode('3d');
                        setInspectedTarget(null);
                        if (hologramFocusMode) {
                          sceneCtrlRef.current?.exitHologramFocus();
                        } else {
                          setHologramHudOpen(true);
                          useMezzanineStore.getState().setDrawerOpen(true, 'inventory');
                          sceneCtrlRef.current?.focusHologramStation('l2_overview');
                          voice.startListening();
                        }
                      }}
                      className={`px-2.5 py-1 rounded-md border text-xs font-bold shadow-md flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        hologramFocusMode
                          ? 'bg-cyan-400 text-[#0f172a] border-cyan-300'
                          : 'bg-[#1c212b] hover:bg-[#2a3242] border-cyan-400/55 text-cyan-300'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {hologramFocusMode
                          ? lang === 'id' ? 'Keluar Hologram' : 'Exit Hologram'
                          : lang === 'id' ? 'Proyektor Hologram 3D' : '3D Hologram Projector'}
                      </span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => setDockExpanded((v) => !v)}
                  className="px-3 py-1 rounded-md bg-[#323232]/95 hover:bg-[#3D3D3D] border border-[#4A4A4A] text-xs font-semibold text-[#F5F3EE] shadow-md flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {dockExpanded ? <ChevronDown className="w-3.5 h-3.5 text-[#FFDB00]" /> : <ChevronUp className="w-3.5 h-3.5 text-[#FFDB00]" />}
                  <span>
                    {dockExpanded
                      ? lang === 'id' ? 'Sembunyikan Kontrol (H)' : 'Hide Controls (H)'
                      : lang === 'id' ? 'Tampilkan Filter Subsistem (H)' : 'Show Subsystem Filter (H)'}
                  </span>
                </button>
              </div>

              {dockExpanded && (
                <div className="bg-[#323232]/96 border border-[#4A4A4A] rounded-xl shadow-2xl px-3.5 py-2.5 flex flex-col gap-2 w-full">
                  {/* Subsystem Layer Filter Bar */}
                  <div className="flex items-center gap-1.5 overflow-x-auto elban-scroll">
                    <span className="text-xs font-semibold text-[#D6D3CB] flex items-center gap-1 mr-1 whitespace-nowrap shrink-0">
                      <Layers className="w-3.5 h-3.5 text-[#FFDB00]" />
                      <span>{lang === 'id' ? 'Lapisan 3D:' : '3D Layer:'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveLayerFilter('ALL')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        activeLayerFilter === 'ALL'
                          ? 'bg-[#FFDB00] text-[#242424] font-bold'
                          : 'bg-[#262626] text-[#E6E3DC] hover:bg-[#3D3D3D]'
                      }`}
                    >
                      {lang === 'id' ? 'Semua' : 'All'}
                    </button>
                    {SUBSYSTEM_LAYERS.map((layer) => {
                      const active = activeLayerFilter === layer;
                      return (
                        <button
                          key={layer}
                          type="button"
                          onClick={() => setActiveLayerFilter(layer)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#FFDB00] text-[#242424] font-bold'
                              : 'bg-[#262626] text-[#E6E3DC] hover:bg-[#3D3D3D]'
                          }`}
                        >
                          {lang === 'id' ? SUBSYSTEM_LAYER_LABELS[layer].id : SUBSYSTEM_LAYER_LABELS[layer].en}
                        </button>
                      );
                    })}
                  </div>

                  {/* First-Person Navigation Hint */}
                  <div className="text-xs text-[#C4C1B9] text-center border-t border-[#454545] pt-1.5 truncate">
                    {activeCameraPov
                      ? lang === 'id'
                        ? 'POV Kamera CCTV Aktif · Scroll untuk zoom optik · Tekan ESC atau W A S D untuk kembali ke mode bebas'
                        : 'Live Camera POV Active · Scroll for optical zoom · Press ESC or W A S D to return to free mode'
                      : videotronFocusMode
                        ? lang === 'id'
                          ? 'Mode Fokus Videotron · Klik langsung tombol/pin/tab pada layar 3D · Scroll zoom · ESC / W A S D untuk keluar'
                          : 'Videotron Focus Mode · Click buttons/pins/tabs directly on 3D screen · Scroll zoom · ESC / W A S D to exit'
                        : seatedChairId
                          ? lang === 'id'
                            ? 'POV Duduk · Geser mouse untuk menoleh · Klik laptop untuk kontrol Windows · Tekan W A S D / Esc untuk berdiri'
                            : 'Seated POV · Drag to look around · Click laptop to control Windows · Press W A S D / Esc to stand up'
                          : activeFloor === 'L2'
                            ? lang === 'id'
                              ? 'Lantai 2 (Mezanin U) · W A S D untuk jalan · Klik Kursi untuk duduk · Klik Kamera/Laptop/Videotron untuk kontrol'
                              : 'Floor 2 (U-Mezzanine) · W A S D to walk · Click Chair to sit · Click Camera/Laptop/Videotron to control'
                            : lang === 'id'
                              ? 'Geser untuk menoleh · W A S D atau scroll untuk jalan · Klik Kamera CCTV untuk POV · Tekan 1/2 ganti lantai'
                              : 'Drag to look around · W A S D or scroll to walk · Click CCTV Camera for POV · Press 1/2 to switch floor'}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Active Voice-Triggered Multi-Floor Cinematic Tour Banner */}
          {tourActive && !introPlaying && !inspectedTarget && !tocModalOpen && !serverRackModalOpen && !(windowsModalOpen && windowsDisplayMode === 'full') && (
            <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-25 bg-[#1c212b]/96 border border-[#FFDB00]/70 rounded-xl shadow-2xl px-4 py-2.5 flex flex-wrap items-center justify-center gap-3 text-xs max-w-[92vw]">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                <span className="font-mono-tech font-bold text-[#FFDB00]">
                  {lang === 'id' ? 'TUR KELILING OTOMATIS' : 'CINEMATIC TOUR'}
                </span>
              </div>
              {tourStageLabel && (
                <span className="text-[#F5F3EE] font-semibold">
                  {lang === 'id' ? tourStageLabel.id : tourStageLabel.en}
                </span>
              )}
              <button
                type="button"
                onClick={() => sceneCtrlRef.current?.stopCinematicTour(true)}
                className="px-3 py-1 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#1f242d] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Hentikan Tur (ESC)' : 'Stop Tour (ESC)'}</span>
              </button>
            </div>
          )}

          {/* Bottom-Left Collapsible PAS Zone Audio Matrix Controller */}
          {!introPlaying && !inspectedTarget && !tocModalOpen && !serverRackModalOpen && !(windowsModalOpen && windowsDisplayMode === 'full') && (
            <PasControllerPanel
              lang={lang}
              currentZoneId={currentZoneId}
              onTeleportZone={handleSelectZone}
              onBroadcastStateChange={handlePasBroadcastStateChange}
              onSimulationCompleted={() => handleSimulationCompleted('sys-pas')}
              externalExpandSignal={pasExternalExpandSignal}
            />
          )}

          {/* Floor 2 Airport Technology 3D Hologram Projector 3-Panel HUD */}
          {(activeFloor === 'L2' || hologramFocusMode || hologramHudOpen) &&
            !introPlaying &&
            !inspectedTarget &&
            !tocModalOpen &&
            !serverRackModalOpen &&
            !windowsModalOpen && (
              <MezzanineCommandHUD
                lang={lang}
                hologramFocusMode={hologramFocusMode}
                onActivateVoice={voice.startListening}
                onSelectPreset={(presetId) => {
                  setViewMode('3d');
                  setInspectedTarget(null);
                  setHologramHudOpen(true);
                  sceneCtrlRef.current?.focusHologramStation(presetId);
                  if (presetId !== 'l1_videotron') {
                    voice.startListening();
                  }
                }}
                onExitFocus={() => {
                  sceneCtrlRef.current?.exitHologramFocus();
                }}
              />
            )}

        </>
      )}

      {/* ==================== 2D TECHNICAL DIRECTORY VIEW ==================== */}
      {viewMode === 'directory' && (
        <DirectoryView
          lang={lang}
          loggedComponentIds={progress.loggedComponentIds}
          onBackTo3D={() => setViewMode('3d')}
          onInspectComponent={(systemId, componentId) =>
            setInspectedTarget({ systemId, componentId })
          }
          onLocateIn3D={handleLocateComponentIn3D}
          onQuickLogComponent={handleLogComponent}
        />
      )}

      {/* ==================== 3D EQUIPMENT INSPECTOR MODAL ==================== */}
      {inspectedTarget && (
        <EquipmentInspectorModal
          systemId={inspectedTarget.systemId}
          initialComponentId={inspectedTarget.componentId}
          lang={lang}
          loggedComponentIds={progress.loggedComponentIds}
          onLogComponent={handleLogComponent}
          onSimulationCompleted={handleSimulationCompleted}
          onClose={() => setInspectedTarget(null)}
        />
      )}

      {/* ==================== 42U SERVER RACK DIGITAL TWIN MODAL ==================== */}
      {serverRackModalOpen && (
        <ServerRackDigitalTwinModal
          lang={lang}
          isNightMode={timeOfDay === 'night'}
          loggedComponentIds={progress.loggedComponentIds}
          onLogComponent={handleLogComponent}
          onOpenLegacyEquipment={(systemId, componentId) =>
            setInspectedTarget({ systemId, componentId })
          }
          onClose={() => setServerRackModalOpen(false)}
        />
      )}

      {/* ==================== TOC 3-STEP EVALUATION MODAL ==================== */}
      {tocModalOpen && (
        <TOCEvaluationModal
          lang={lang}
          loggedComponentIds={progress.loggedComponentIds}
          totalXp={progress.totalXp}
          onJumpToComponentIn3D={handleLocateComponentIn3D}
          onAssessmentComplete={handleAssessmentComplete}
          onResetProgress={handleResetProgress}
          onClose={() => setTocModalOpen(false)}
        />
      )}

      {/* ==================== LAPTOP MEZANIN & BACK-WALL VIDEOTRON CONSOLE ==================== */}
      {windowsModalOpen && (
        <WindowsVideotronModal
          lang={lang}
          state={windowsState}
          onChangeState={setWindowsState}
          timeOfDay={timeOfDay}
          activeLayerFilter={activeLayerFilter}
          pasActive={pasActive}
          switchesOnCount={switchesOnCount}
          consoleSource={windowsConsoleSource}
          active3DCamId={activeCameraPovId}
          displayMode={windowsDisplayMode}
          onChangeDisplayMode={setWindowsDisplayMode}
          onJumpToCameraPov={(camId) => {
            setWindowsModalOpen(false);
            setCameraPovDrawerOpen(false);
            sceneCtrlRef.current?.setVideotronLinkHighlight(false);
            sceneCtrlRef.current?.jumpToCameraPov(camId);
          }}
          onClose={() => {
            setWindowsModalOpen(false);
            sceneCtrlRef.current?.setVideotronLinkHighlight(false);
          }}
        />
      )}
    </div>
  );
}
