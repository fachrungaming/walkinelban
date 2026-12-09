import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Cable,
  Camera,
  ExternalLink,
  Eye,
  Globe,
  Home,
  Laptop,
  LayoutGrid,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  MoreVertical,
  PictureInPicture2,
  Plane,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Star,
  Video,
  X,
} from 'lucide-react';
import { drawMilestoneCameraPov } from '../three/windowsVideotronCanvas';
import { HoverTelemetryData, Language, TimeOfDayMode } from '../types/elban';
import {
  AirportCategory,
  AirportRegionCorridor,
  ChromeTabId,
  createLayoutWindows,
  INDONESIA_AIRPORTS,
  INDONESIA_ISLAND_POLYGONS,
  INDONESIA_PIONEER_DOTS,
  INDONESIA_PROVINCE_LINES,
  IndonesiaAirportMarker,
  MILESTONE_CAMERAS,
  MilestoneCameraFeed,
  MilestoneFilter,
  MilestoneRenderContext,
  WindowsAppId,
  WindowsDesktopState,
  WindowsLayoutPreset,
} from '../types/windowsVideotron';

interface WindowsVideotronModalProps {
  lang: Language;
  state: WindowsDesktopState;
  onChangeState: React.Dispatch<React.SetStateAction<WindowsDesktopState>>;
  timeOfDay?: TimeOfDayMode;
  activeLayerFilter?: string;
  pasActive?: boolean;
  switchesOnCount?: number;
  consoleSource?: HoverTelemetryData['consoleTarget'];
  active3DCamId?: string | null;
  onJumpToCameraPov?: (camId: string) => void;
  onClose: () => void;
}

const MilestonePovCanvas: React.FC<{
  cameraFeed: MilestoneCameraFeed;
  renderCtx?: MilestoneRenderContext;
}> = ({ cameraFeed, renderCtx }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderCtxRef = useRef<MilestoneRenderContext | undefined>(renderCtx);
  renderCtxRef.current = renderCtx;

  useEffect(() => {
    const startMs = performance.now();
    const renderFrame = () => {
      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      const elapsedSec = (performance.now() - startMs) / 1000;
      drawMilestoneCameraPov(
        ctx,
        cameraFeed,
        0,
        0,
        c.width,
        c.height,
        elapsedSec,
        renderCtxRef.current
      );
    };
    renderFrame();
    const id = window.setInterval(renderFrame, 120);
    return () => window.clearInterval(id);
  }, [cameraFeed]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    drawMilestoneCameraPov(
      ctx,
      cameraFeed,
      0,
      0,
      c.width,
      c.height,
      (performance.now() % 60000) / 1000,
      renderCtx
    );
  }, [cameraFeed, renderCtx]);

  return (
    <canvas
      ref={canvasRef}
      width={560}
      height={315}
      className="w-full h-full object-cover block rounded"
    />
  );
};

export const WindowsVideotronModal: React.FC<WindowsVideotronModalProps> = ({
  lang,
  state,
  onChangeState,
  timeOfDay = 'day',
  activeLayerFilter = 'ALL',
  pasActive = false,
  switchesOnCount = 5,
  consoleSource = 'main-laptop',
  active3DCamId = null,
  onJumpToCameraPov,
  onClose,
}) => {
  const milestoneRenderCtx: MilestoneRenderContext = useMemo(
    () => ({
      isNight: timeOfDay === 'night',
      activeLayer: activeLayerFilter,
      pasActive,
      switchesOnCount,
      hdmiConnected: state.hdmiConnected,
      active3DCamId,
      ptzZoom: state.milestoneSoloCamId ? state.milestoneZoom : 1,
      ptzPanX: state.milestoneSoloCamId ? state.milestonePanX : 0,
      ptzPanY: state.milestoneSoloCamId ? state.milestonePanY : 0,
    }),
    [
      timeOfDay,
      activeLayerFilter,
      pasActive,
      switchesOnCount,
      state.hdmiConnected,
      active3DCamId,
      state.milestoneSoloCamId,
      state.milestoneZoom,
      state.milestonePanX,
      state.milestonePanY,
    ]
  );
  const desktopRef = useRef<HTMLDivElement>(null);
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('id-ID', { hour12: false })
  );
  const [hoveredAirport, setHoveredAirport] = useState<{
    ap: IndonesiaAirportMarker;
    xPct: number;
    yPct: number;
  } | null>(null);
  const [mapDrawerOpen, setMapDrawerOpen] = useState(true);
  const [dragState, setDragState] = useState<{
    appId: WindowsAppId;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [mapDrag, setMapDrag] = useState<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  type ChromeHistoryEntry = {
    tab: ChromeTabId;
    query: string;
    url: string;
  };
  const [chromeHistory, setChromeHistory] = useState<ChromeHistoryEntry[]>(() => [
    {
      tab: state.chromeTab,
      query: state.chromeQuery,
      url: state.chromeUrl || 'https://www.google.com/',
    },
  ]);
  const [chromeHistoryIdx, setChromeHistoryIdx] = useState(0);
  const [chromeReloadTick, setChromeReloadTick] = useState(0);
  const [bookmarkedUrls, setBookmarkedUrls] = useState<Record<string, boolean>>({
    'https://www.google.com/': true,
  });

  const resolvedChromeUrl = useMemo(() => {
    if (state.chromeTab === 'google') {
      if (state.chromeQuery.trim()) {
        return `https://www.google.com/search?q=${encodeURIComponent(state.chromeQuery.trim())}`;
      }
      return state.chromeUrl || 'https://www.google.com/';
    }
    if (state.chromeTab === 'portal') return 'https://elban.upg-airport.internal/portal';
    if (state.chromeTab === 'telemetry') return 'https://elban.upg-airport.internal/lantai-1/telemetry';
    return 'https://elban.upg-airport.internal/sop-mezanin';
  }, [state.chromeTab, state.chromeQuery, state.chromeUrl]);

  const [omniboxInput, setOmniboxInput] = useState(resolvedChromeUrl);

  useEffect(() => {
    setOmniboxInput(resolvedChromeUrl);
  }, [resolvedChromeUrl]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(new Date().toLocaleTimeString('id-ID', { hour12: false }));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const applyChromeEntry = (entry: ChromeHistoryEntry, pushHistory = true) => {
    onChangeState((prev) => ({
      ...prev,
      activeApp: 'chrome',
      chromeTab: entry.tab,
      chromeQuery: entry.query,
      chromeUrl: entry.url,
    }));
    if (pushHistory) {
      setChromeHistory((prev) => {
        const sliced = prev.slice(0, chromeHistoryIdx + 1);
        const last = sliced[sliced.length - 1];
        if (
          last &&
          last.tab === entry.tab &&
          last.query === entry.query &&
          last.url === entry.url
        ) {
          return sliced;
        }
        const next = [...sliced, entry];
        setChromeHistoryIdx(next.length - 1);
        return next;
      });
    }
  };

  const navigateChrome = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      applyChromeEntry({ tab: 'google', query: '', url: 'https://www.google.com/' });
      return;
    }

    const lower = trimmed.toLowerCase();
    if (lower.includes('elban.upg-airport.internal/lantai-1/telemetry')) {
      applyChromeEntry({
        tab: 'telemetry',
        query: '',
        url: 'https://elban.upg-airport.internal/lantai-1/telemetry',
      });
      return;
    }
    if (lower.includes('elban.upg-airport.internal/sop-mezanin')) {
      applyChromeEntry({
        tab: 'sop',
        query: '',
        url: 'https://elban.upg-airport.internal/sop-mezanin',
      });
      return;
    }
    if (lower.includes('elban.upg-airport.internal/portal')) {
      applyChromeEntry({
        tab: 'portal',
        query: '',
        url: 'https://elban.upg-airport.internal/portal',
      });
      return;
    }

    // Detect direct URL vs search query
    const looksLikeUrl =
      /^https?:\/\//i.test(trimmed) ||
      (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed) && !/\s/.test(trimmed));

    if (looksLikeUrl) {
      const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      try {
        const parsed = new URL(normalized);
        if (parsed.hostname === 'www.google.com' || parsed.hostname === 'google.com') {
          const q = parsed.searchParams.get('q')?.trim() ?? '';
          if (q) {
            applyChromeEntry({
              tab: 'google',
              query: q,
              url: `https://www.google.com/search?q=${encodeURIComponent(q)}`,
            });
            return;
          }
          if (parsed.pathname === '/' || parsed.pathname === '/webhp') {
            applyChromeEntry({ tab: 'google', query: '', url: 'https://www.google.com/' });
            return;
          }
        }
        applyChromeEntry({ tab: 'google', query: '', url: parsed.toString() });
        return;
      } catch {
        // Fall through to Google search when URL parsing fails
      }
    }

    applyChromeEntry({
      tab: 'google',
      query: trimmed,
      url: `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`,
    });
  };

  const focusWindow = (appId: WindowsAppId) => {
    onChangeState((prev) => {
      const maxZ = Math.max(
        prev.windows.chrome.zIndex,
        prev.windows.milestone.zIndex,
        prev.windows.map.zIndex
      );
      return {
        ...prev,
        activeApp: appId,
        windows: {
          ...prev.windows,
          [appId]: {
            ...prev.windows[appId],
            open: true,
            minimized: false,
            zIndex: maxZ + 1,
          },
        },
      };
    });
  };

  const handleTaskbarToggle = (appId: WindowsAppId) => {
    onChangeState((prev) => {
      const cur = prev.windows[appId];
      const maxZ = Math.max(
        prev.windows.chrome.zIndex,
        prev.windows.milestone.zIndex,
        prev.windows.map.zIndex
      );
      if (cur.open && !cur.minimized && prev.activeApp === appId) {
        return {
          ...prev,
          windows: {
            ...prev.windows,
            [appId]: { ...cur, minimized: true },
          },
        };
      }
      return {
        ...prev,
        activeApp: appId,
        windows: {
          ...prev.windows,
          [appId]: {
            ...cur,
            open: true,
            minimized: false,
            zIndex: maxZ + 1,
          },
        },
      };
    });
  };

  const applyPreset = (preset: WindowsLayoutPreset) => {
    const activeByPreset: Record<WindowsLayoutPreset, WindowsAppId> = {
      overview: 'milestone',
      'focus-chrome': 'chrome',
      'focus-milestone': 'milestone',
      'focus-map': 'map',
      pip: 'map',
    };
    onChangeState((prev) => ({
      ...prev,
      layoutPreset: preset,
      activeApp: activeByPreset[preset],
      windows: createLayoutWindows(preset),
    }));
  };

  useEffect(() => {
    if (!dragState) return;
    const onMove = (e: PointerEvent) => {
      const container = desktopRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const dxPct = ((e.clientX - dragState.startX) / Math.max(1, rect.width)) * 100;
      const dyPct = ((e.clientY - dragState.startY) / Math.max(1, rect.height)) * 100;
      onChangeState((prev) => {
        const w = prev.windows[dragState.appId];
        const nextX = Math.max(0, Math.min(100 - w.w, dragState.origX + dxPct));
        const nextY = Math.max(0, Math.min(92 - w.h, dragState.origY + dyPct));
        return {
          ...prev,
          windows: {
            ...prev.windows,
            [dragState.appId]: { ...w, x: nextX, y: nextY, maximized: false },
          },
        };
      });
    };
    const onUp = () => setDragState(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragState, onChangeState]);

  useEffect(() => {
    if (!mapDrag) return;
    const onMove = (e: PointerEvent) => {
      const dx = ((e.clientX - mapDrag.startX) / 520) * 100;
      const dy = ((e.clientY - mapDrag.startY) / 300) * 100;
      onChangeState((prev) => ({
        ...prev,
        mapPanX: Math.max(-45, Math.min(45, mapDrag.origPanX + dx)),
        mapPanY: Math.max(-40, Math.min(40, mapDrag.origPanY + dy)),
      }));
    };
    const onUp = () => setMapDrag(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [mapDrag, onChangeState]);

  const visibleMilestoneCams = useMemo(() => {
    if (state.milestoneSoloCamId) {
      return MILESTONE_CAMERAS.filter((c) => c.id === state.milestoneSoloCamId);
    }
    if (state.milestoneFilter === 'ALL') return MILESTONE_CAMERAS;
    return MILESTONE_CAMERAS.filter((c) => c.locationType === state.milestoneFilter);
  }, [state.milestoneFilter, state.milestoneSoloCamId]);

  const selectedAirport = useMemo(
    () =>
      INDONESIA_AIRPORTS.find((a) => a.iata === state.selectedAirportIata) ??
      INDONESIA_AIRPORTS[0],
    [state.selectedAirportIata]
  );

  // Project lon [94..142], lat [+6.5..-11.5] onto SVG 1000 x 440
  const projectMapPoint = (lon: number, lat: number): [number, number] => {
    const nx = (lon - 94) / 48;
    const ny = (6.5 - lat) / 18;
    const x =
      500 + (nx - 0.5) * 920 * state.mapZoom + (state.mapPanX / 100) * 1000;
    const y =
      220 + (ny - 0.5) * 380 * state.mapZoom + (state.mapPanY / 100) * 440;
    return [x, y];
  };

  const upgAirport =
    INDONESIA_AIRPORTS.find((a) => a.iata === 'UPG') ?? INDONESIA_AIRPORTS[0];
  const [upgX, upgY] = projectMapPoint(upgAirport.lon, upgAirport.lat);

  const renderWindowChromeContent = () => {
    const tabs: Array<{ id: ChromeTabId; label: string; url: string }> = [
      {
        id: 'google',
        label: state.chromeQuery.trim()
          ? `${state.chromeQuery.trim()} - Google`
          : 'Google',
        url: state.chromeQuery.trim()
          ? `https://www.google.com/search?q=${encodeURIComponent(state.chromeQuery.trim())}`
          : state.chromeUrl || 'https://www.google.com/',
      },
      {
        id: 'portal',
        label: lang === 'id' ? 'Portal ELBAN UPG' : 'UPG ELBAN Portal',
        url: 'https://elban.upg-airport.internal/portal',
      },
      {
        id: 'telemetry',
        label: lang === 'id' ? 'Status Lantai 1' : 'Floor 1 Telemetry',
        url: 'https://elban.upg-airport.internal/lantai-1/telemetry',
      },
      {
        id: 'sop',
        label: lang === 'id' ? 'SOP Pengawasan' : 'Supervision SOP',
        url: 'https://elban.upg-airport.internal/sop-mezanin',
      },
    ];

    const canGoBack = chromeHistoryIdx > 0;
    const canGoForward = chromeHistoryIdx < chromeHistory.length - 1;
    const isGoogleTab = state.chromeTab === 'google';

    const iframeSrc = (() => {
      if (state.chromeQuery.trim()) {
        return `https://www.google.com/search?igu=1&q=${encodeURIComponent(state.chromeQuery.trim())}`;
      }
      const raw = state.chromeUrl || 'https://www.google.com/';
      try {
        const u = new URL(raw);
        if (u.hostname === 'www.google.com' || u.hostname === 'google.com') {
          if (u.pathname === '/' || u.pathname === '/webhp') {
            return 'https://www.google.com/webhp?igu=1';
          }
          u.searchParams.set('igu', '1');
          return u.toString();
        }
        return raw;
      } catch {
        return 'https://www.google.com/webhp?igu=1';
      }
    })();

    const isStarred = Boolean(bookmarkedUrls[resolvedChromeUrl]);

    const pasLabel = pasActive
      ? lang === 'id' ? 'Siaran PAS Aktif' : 'PAS Broadcast Live'
      : lang === 'id' ? 'Standby Normal' : 'Standby Normal';

    const cards =
      state.chromeTab === 'portal'
        ? [
            { title: 'SCP X-Ray & WTMD', sub: '2 Unit Aktif · Normal', border: 'border-l-sky-400' },
            { title: 'CCTV & Radar PIDS', sub: '8 POV LIVE + 1 Radar', border: 'border-l-emerald-400' },
            { title: 'FIDS / BIDS / PAS', sub: `PAS: ${pasLabel}`, border: 'border-l-amber-400' },
            {
              title: lang === 'id' ? 'Filter Lapisan 3D' : '3D Subsystem Layer',
              sub: `${lang === 'id' ? 'Aktif' : 'Active'}: ${activeLayerFilter}`,
              border: 'border-l-violet-400',
            },
          ]
        : state.chromeTab === 'telemetry'
          ? [
              {
                title: lang === 'id' ? 'Saklar Lampu Lantai 1 & Ext' : 'Floor 1 & Ext Light Switches',
                sub: `${switchesOnCount}/5 ${lang === 'id' ? 'Sirkuit Menyala' : 'Circuits ON'}`,
                border: switchesOnCount > 0 ? 'border-l-emerald-400' : 'border-l-rose-400',
              },
              { title: 'Jaringan Fiber Ring', sub: '10 Gbps · Latensi 0.4ms', border: 'border-l-sky-400' },
              {
                title: lang === 'id' ? 'Mode Pencahayaan 3D' : '3D Lighting Mode',
                sub: timeOfDay === 'night' ? 'Malam · Floodlight & LED ON' : 'Siang · Pencahayaan Alami',
                border: 'border-l-amber-400',
              },
              {
                title: 'Koneksi Videotron HDMI-1',
                sub: state.hdmiConnected
                  ? lang === 'id' ? 'Terhubung · 60Hz Sync' : 'Connected · 60Hz Sync'
                  : lang === 'id' ? 'Terputus · NO SIGNAL di Dinding' : 'Disconnected · NO SIGNAL',
                border: state.hdmiConnected ? 'border-l-emerald-400' : 'border-l-rose-400',
              },
            ]
          : [
              { title: '1. Pantau POV Milestone', sub: 'Kamera Luar & Dalam Gedung', border: 'border-l-sky-400' },
              { title: '2. Cek Peta Nusantara', sub: '16 Bandara Hub Terhubung', border: 'border-l-emerald-400' },
              { title: '3. Sinkron Laptop Mezanin', sub: 'HDMI-1 Mirror ke Videotron', border: 'border-l-amber-400' },
              { title: '4. Evaluasi TOC Lantai 1', sub: 'Logbook & Uji Kompetensi', border: 'border-l-violet-400' },
            ];

    return (
      <div className="flex flex-col h-full bg-[#202124] text-slate-100 text-xs">
        {/* Authentic Chrome Tab Strip */}
        <div className="bg-[#202124] px-2 pt-1.5 flex items-center gap-1 overflow-x-auto">
          {tabs.map((tb) => {
            const active = state.chromeTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() =>
                  applyChromeEntry({
                    tab: tb.id,
                    query: tb.id === 'google' ? state.chromeQuery : '',
                    url: tb.url,
                  })
                }
                className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-t-lg text-[11px] font-medium cursor-pointer transition-colors shrink-0 max-w-[190px] ${
                  active
                    ? 'bg-[#35363a] text-white shadow-sm'
                    : 'bg-transparent text-[#9aa0a6] hover:bg-[#2a2b2f] hover:text-slate-200'
                }`}
              >
                {tb.id === 'google' ? (
                  <span className="w-3.5 h-3.5 rounded-full bg-white flex items-center justify-center shrink-0">
                    <span className="text-[9px] font-black leading-none text-[#4285f4]">G</span>
                  </span>
                ) : (
                  <Globe className="w-3 h-3 text-sky-400 shrink-0" />
                )}
                <span className="truncate">{tb.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() =>
              applyChromeEntry({
                tab: 'google',
                query: '',
                url: 'https://www.google.com/',
              })
            }
            title={lang === 'id' ? 'Tab Baru (Google)' : 'New Tab (Google)'}
            className="w-6 h-6 rounded-full hover:bg-[#35363a] flex items-center justify-center text-[#9aa0a6] hover:text-white cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Authentic Chrome Toolbar & Omnibox */}
        <div className="bg-[#35363a] px-2 py-1.5 flex items-center gap-1.5 border-b border-[#202124]">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={() => {
              if (!canGoBack) return;
              const nextIdx = chromeHistoryIdx - 1;
              setChromeHistoryIdx(nextIdx);
              applyChromeEntry(chromeHistory[nextIdx], false);
            }}
            title="Back"
            className="w-7 h-7 rounded-full hover:bg-[#47494e] disabled:opacity-35 disabled:hover:bg-transparent flex items-center justify-center text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={() => {
              if (!canGoForward) return;
              const nextIdx = chromeHistoryIdx + 1;
              setChromeHistoryIdx(nextIdx);
              applyChromeEntry(chromeHistory[nextIdx], false);
            }}
            title="Forward"
            className="w-7 h-7 rounded-full hover:bg-[#47494e] disabled:opacity-35 disabled:hover:bg-transparent flex items-center justify-center text-slate-200 cursor-pointer"
          >
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setChromeReloadTick((t) => t + 1)}
            title="Reload"
            className="w-7 h-7 rounded-full hover:bg-[#47494e] flex items-center justify-center text-slate-200 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              applyChromeEntry({
                tab: 'google',
                query: '',
                url: 'https://www.google.com/',
              })
            }
            title="Home (https://www.google.com/)"
            className="w-7 h-7 rounded-full hover:bg-[#47494e] flex items-center justify-center text-slate-200 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigateChrome(omniboxInput);
            }}
            className="flex-1 flex items-center gap-2 bg-[#202124] border border-transparent focus-within:border-[#8ab4f8] rounded-full px-3 py-1 min-w-0"
          >
            {isGoogleTab ? (
              <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
            ) : (
              <Search className="w-3 h-3 text-sky-400 shrink-0" />
            )}
            <input
              type="text"
              value={omniboxInput}
              onChange={(e) => setOmniboxInput(e.target.value)}
              placeholder={
                lang === 'id'
                  ? 'Telusuri di Google atau ketik URL...'
                  : 'Search Google or type a URL...'
              }
              aria-label="Chrome Omnibox"
              className="flex-1 bg-transparent text-[#e8eaed] placeholder-[#9aa0a6] text-[11px] font-mono-tech outline-none min-w-0"
            />
            <button
              type="button"
              onClick={() =>
                setBookmarkedUrls((prev) => ({
                  ...prev,
                  [resolvedChromeUrl]: !prev[resolvedChromeUrl],
                }))
              }
              title={lang === 'id' ? 'Tandai tab ini' : 'Bookmark this tab'}
              className="text-[#9aa0a6] hover:text-[#fbbc05] cursor-pointer shrink-0"
            >
              <Star
                className={`w-3.5 h-3.5 ${isStarred ? 'fill-[#8ab4f8] text-[#8ab4f8]' : ''}`}
              />
            </button>
          </form>

          {isGoogleTab && (
            <a
              href={resolvedChromeUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={
                lang === 'id'
                  ? 'Buka halaman Google di tab browser'
                  : 'Open Google page in new browser tab'
              }
              className="px-2 py-1 rounded-full bg-[#28292d] hover:bg-[#47494e] text-[#8ab4f8] text-[10px] font-medium flex items-center gap-1 shrink-0"
            >
              <ExternalLink className="w-3 h-3" />
              <span className="hidden sm:inline">google.com</span>
            </a>
          )}
          <button
            type="button"
            onClick={() =>
              applyChromeEntry({
                tab: 'google',
                query: '',
                url: 'https://www.google.com/',
              })
            }
            title="Chrome Menu"
            className="w-6 h-7 rounded-full hover:bg-[#47494e] flex items-center justify-center text-[#9aa0a6] hover:text-white cursor-pointer shrink-0"
          >
            <MoreVertical className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Chrome Bookmarks Bar */}
        <div className="bg-[#2b2d31] px-3 py-1 flex items-center gap-2 border-b border-[#202124] overflow-x-auto text-[11px]">
          {[
            {
              label: 'Google',
              isGoogle: true,
              action: () =>
                applyChromeEntry({
                  tab: 'google',
                  query: '',
                  url: 'https://www.google.com/',
                }),
            },
            {
              label: lang === 'id' ? 'Bandara Indonesia' : 'Indonesia Airports',
              isGoogle: true,
              action: () => navigateChrome('Bandara Sultan Hasanuddin Makassar UPG'),
            },
            {
              label: lang === 'id' ? 'Berita Penerbangan' : 'Aviation News',
              isGoogle: true,
              action: () => navigateChrome('Berita Penerbangan Bandara Indonesia'),
            },
            {
              label: 'Portal ELBAN UPG',
              isGoogle: false,
              action: () =>
                applyChromeEntry({
                  tab: 'portal',
                  query: '',
                  url: 'https://elban.upg-airport.internal/portal',
                }),
            },
            {
              label: 'Status Lantai 1',
              isGoogle: false,
              action: () =>
                applyChromeEntry({
                  tab: 'telemetry',
                  query: '',
                  url: 'https://elban.upg-airport.internal/lantai-1/telemetry',
                }),
            },
          ].map((bm) => (
            <button
              key={bm.label}
              type="button"
              onClick={bm.action}
              className="px-2 py-0.5 rounded hover:bg-[#3c3f45] text-[#bdc1c6] hover:text-white flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  bm.isGoogle ? 'bg-[#4285f4]' : 'bg-sky-400'
                }`}
              />
              <span>{bm.label}</span>
            </button>
          ))}
        </div>

        {/* Viewport Body: Real https://www.google.com/ vs Internal ELBAN Portal Tabs */}
        {isGoogleTab ? (
          <div className="relative flex-1 bg-white flex flex-col min-h-0">
            <iframe
              key={`${chromeReloadTick}|${iframeSrc}`}
              src={iframeSrc}
              title="Google Chrome — https://www.google.com/"
              className={`w-full h-full border-0 bg-white flex-1 ${
                dragState ? 'pointer-events-none' : ''
              }`}
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        ) : (
          <div className="flex-1 p-3 overflow-y-auto elban-scroll bg-[#0b1324]">
            <div className="text-[#FFDB00] font-bold text-xs tracking-wide uppercase mb-2.5">
              {state.chromeTab === 'portal'
                ? 'Bandara Sultan Hasanuddin (UPG) · Portal Operasional ELBAN'
                : state.chromeTab === 'telemetry'
                  ? 'Monitoring Real-Time 6 Sistem Lantai 1'
                  : 'Prosedur Pengawasan Laptop Mezanin ↔ Videotron'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {cards.map((c) => (
                <div
                  key={c.title}
                  className={`bg-[#152238] border border-slate-700/80 border-l-4 ${c.border} rounded-md p-2.5`}
                >
                  <div className="font-bold text-slate-100 text-xs">{c.title}</div>
                  <div className="font-mono-tech text-[11px] text-slate-400 mt-0.5">
                    {c.sub}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderMilestoneContent = () => {
    const filters: Array<{ id: MilestoneFilter; label: string }> = [
      { id: 'ALL', label: lang === 'id' ? 'Semua (8)' : 'All (8)' },
      { id: 'OUTDOOR', label: lang === 'id' ? 'Luar (2)' : 'Outdoor (2)' },
      { id: 'INDOOR_L1', label: lang === 'id' ? 'Lantai 1 (3)' : 'Floor 1 (3)' },
      { id: 'INDOOR_L2', label: lang === 'id' ? 'Mezanin L2 (3)' : 'Mezzanine L2 (3)' },
    ];

    const soloCam = state.milestoneSoloCamId
      ? MILESTONE_CAMERAS.find((c) => c.id === state.milestoneSoloCamId) ?? null
      : null;

    const cycleSoloCam = (delta: number) => {
      if (!soloCam) return;
      const curIdx = MILESTONE_CAMERAS.findIndex((c) => c.id === soloCam.id);
      const nextIdx = (curIdx + delta + MILESTONE_CAMERAS.length) % MILESTONE_CAMERAS.length;
      const nextCam = MILESTONE_CAMERAS[nextIdx];
      onChangeState((prev) => ({
        ...prev,
        activeApp: 'milestone',
        milestoneSoloCamId: nextCam.id,
        milestoneZoom: 1.0,
        milestonePanX: 0,
        milestonePanY: 0,
      }));
    };

    return (
      <div className="flex flex-col h-full bg-[#090d16] text-slate-100">
        <div className="bg-[#111827] px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800">
          <div className="flex items-center gap-1.5 font-mono-tech text-[11px] font-bold text-sky-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block shrink-0" />
            <Video className="w-3.5 h-3.5" />
            <span>
              {lang === 'id'
                ? 'MILESTONE XPROTECT · 8/8 KAMERA LIVE'
                : 'MILESTONE XPROTECT · 8/8 LIVE CAMERAS'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {filters.map((f) => {
              const active = !state.milestoneSoloCamId && state.milestoneFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() =>
                    onChangeState((prev) => ({
                      ...prev,
                      activeApp: 'milestone',
                      milestoneFilter: f.id,
                      milestoneSoloCamId: null,
                      milestoneZoom: 1.0,
                      milestonePanX: 0,
                      milestonePanY: 0,
                    }))
                  }
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#FFDB00] text-[#1f242d] font-bold'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
            {state.milestoneSoloCamId && (
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    milestoneSoloCamId: null,
                    milestoneZoom: 1.0,
                    milestonePanX: 0,
                    milestonePanY: 0,
                  }))
                }
                className="px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-500 text-slate-950 cursor-pointer"
              >
                {lang === 'id' ? 'Grid Semua (8)' : 'Show Grid (8)'}
              </button>
            )}
          </div>
        </div>

        {/* PTZ & 3D POV Sync Bar when inspecting a single camera */}
        {soloCam && (
          <div className="bg-[#0f172a] px-2.5 py-1.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => cycleSoloCam(-1)}
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title={lang === 'id' ? 'Kamera Sebelumnya' : 'Previous Camera'}
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <span className="font-mono-tech font-bold text-[#FFDB00] truncate">
                {soloCam.code} · {lang === 'id' ? soloCam.name_id : soloCam.name_en}
              </span>
              <button
                type="button"
                onClick={() => cycleSoloCam(1)}
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title={lang === 'id' ? 'Kamera Berikutnya' : 'Next Camera'}
              >
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {/* PTZ Zoom */}
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    milestoneZoom: Math.max(0.8, Number((prev.milestoneZoom - 0.25).toFixed(2))),
                  }))
                }
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="PTZ Zoom Out"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="font-mono-tech text-sky-300 px-1">
                PTZ {state.milestoneZoom.toFixed(1)}x
              </span>
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    milestoneZoom: Math.min(2.5, Number((prev.milestoneZoom + 0.25).toFixed(2))),
                  }))
                }
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="PTZ Zoom In"
              >
                <Plus className="w-3 h-3" />
              </button>

              {/* PTZ Pan */}
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    milestonePanX: Math.max(-45, prev.milestonePanX - 10),
                  }))
                }
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Pan Left"
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    milestonePanY: Math.max(-35, prev.milestonePanY - 8),
                  }))
                }
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Tilt Up"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    milestonePanY: Math.min(35, prev.milestonePanY + 8),
                  }))
                }
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Tilt Down"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    milestonePanX: Math.min(45, prev.milestonePanX + 10),
                  }))
                }
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Pan Right"
              >
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    milestoneZoom: 1.0,
                    milestonePanX: 0,
                    milestonePanY: 0,
                  }))
                }
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title={lang === 'id' ? 'Reset PTZ' : 'Reset PTZ'}
              >
                <RotateCcw className="w-3 h-3" />
              </button>

              {onJumpToCameraPov && (
                <button
                  type="button"
                  onClick={() => onJumpToCameraPov(soloCam.id)}
                  className="ml-1 px-2.5 py-1 rounded bg-[#FFDB00] hover:bg-[#E6C500] text-[#1f242d] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Loncat ke POV 3D' : 'Jump to 3D POV'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div
          className={`flex-1 p-2 grid gap-1.5 min-h-0 overflow-y-auto elban-scroll ${
            visibleMilestoneCams.length === 1
              ? 'grid-cols-1'
              : visibleMilestoneCams.length === 2
                ? 'grid-cols-1 sm:grid-cols-2'
                : visibleMilestoneCams.length === 3
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : 'grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {visibleMilestoneCams.map((cam) => {
            const isSolo = state.milestoneSoloCamId === cam.id;
            const isSynced3D = active3DCamId === cam.id;
            const tileCtx: MilestoneRenderContext = isSolo
              ? milestoneRenderCtx
              : {
                  ...milestoneRenderCtx,
                  ptzZoom: 1,
                  ptzPanX: 0,
                  ptzPanY: 0,
                };
            return (
              <div
                key={cam.id}
                role="button"
                tabIndex={0}
                onClick={() =>
                  onChangeState((prev) => ({
                    ...prev,
                    activeApp: 'milestone',
                    milestoneSoloCamId: prev.milestoneSoloCamId === cam.id ? null : cam.id,
                    milestoneZoom: 1.0,
                    milestonePanX: 0,
                    milestonePanY: 0,
                  }))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onChangeState((prev) => ({
                      ...prev,
                      activeApp: 'milestone',
                      milestoneSoloCamId: prev.milestoneSoloCamId === cam.id ? null : cam.id,
                      milestoneZoom: 1.0,
                      milestonePanX: 0,
                      milestonePanY: 0,
                    }));
                  }
                }}
                title={
                  isSolo
                    ? lang === 'id'
                      ? 'Klik untuk kembali ke tampilan grid 8 kamera'
                      : 'Click to return to 8-camera grid'
                    : lang === 'id'
                      ? 'Klik untuk perbesar POV & PTZ kamera ini'
                      : 'Click to solo & PTZ this camera POV'
                }
                className={`group relative w-full h-full min-h-[100px] bg-slate-950 rounded overflow-hidden cursor-pointer text-left border transition-colors ${
                  isSynced3D
                    ? 'border-[#FFDB00] ring-1 ring-[#FFDB00]/60'
                    : 'border-slate-700/80 hover:border-sky-400'
                }`}
              >
                <MilestonePovCanvas cameraFeed={cam} renderCtx={tileCtx} />
                {onJumpToCameraPov && !isSolo && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onJumpToCameraPov(cam.id);
                    }}
                    title={lang === 'id' ? 'Lihat POV 3D Kamera Ini' : 'Jump to 3D Camera POV'}
                    className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[#1a1d24]/90 hover:bg-[#FFDB00] text-[#FFDB00] hover:text-[#1f242d] border border-[#FFDB00]/60 font-mono-tech text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Eye className="w-3 h-3" />
                    <span>POV 3D</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderMapContent = () => {
    const categories: Array<{ id: 'ALL' | AirportCategory; label: string; symbol: 'all' | 'hub' | 'dom' | 'per' }> = [
      { id: 'ALL', label: lang === 'id' ? 'SEMUA (21)' : 'ALL (21)', symbol: 'all' },
      { id: 'HUB', label: lang === 'id' ? 'BANDARA INTERNASIONAL (HUB)' : 'INTERNATIONAL HUB', symbol: 'hub' },
      { id: 'DOMESTIK', label: lang === 'id' ? 'BANDARA DOMESTIK' : 'DOMESTIC AIRPORT', symbol: 'dom' },
      { id: 'PERINTIS', label: lang === 'id' ? 'BANDARA PERINTIS / LOKAL' : 'PIONEER / REGIONAL', symbol: 'per' },
    ];
    const corridors: Array<{ id: 'ALL' | AirportRegionCorridor; label: string; count?: number }> = [
      { id: 'ALL', label: lang === 'id' ? 'SEMUA' : 'ALL' },
      { id: 'BARAT', label: 'BARAT', count: 325 },
      { id: 'TENGAH', label: 'TENGAH', count: 325 },
      { id: 'TIMUR', label: 'TIMUR', count: 235 },
    ];

    const matchesFilter = (ap: IndonesiaAirportMarker) => {
      const catOk = state.mapCategoryFilter === 'ALL' || ap.category === state.mapCategoryFilter;
      const regOk = state.mapRegionFilter === 'ALL' || ap.corridor === state.mapRegionFilter;
      return catOk && regOk;
    };

    const maxTraffic = Math.max(...selectedAirport.trafficSeries, 100);

    // Multi-hub golden flight corridor connections matching the reference command map
    const hubByIata = new Map(INDONESIA_AIRPORTS.map((a) => [a.iata, a]));
    const corridorLinks: Array<[string, string]> = [
      ['KNO', 'BTH'], ['KNO', 'CGK'], ['KNO', 'BPN'], ['KNO', 'PDG'],
      ['CGK', 'PKU'], ['CGK', 'PLM'], ['CGK', 'PNK'], ['CGK', 'SUB'],
      ['CGK', 'DPS'], ['CGK', 'BPN'], ['CGK', 'UPG'], ['SUB', 'BPN'],
      ['SUB', 'UPG'], ['SUB', 'DPS'], ['DPS', 'UPG'], ['DPS', 'LOP'],
      ['BPN', 'UPG'], ['BPN', 'TRK'], ['UPG', 'MDC'], ['UPG', 'AMQ'],
      ['UPG', 'SOQ'], ['UPG', 'DJJ'], ['UPG', 'KOE'],
    ];

    const lonLabels = [95, 100, 105, 111, 115, 122, 125, 130, 135, 141];
    const latLabels: Array<{ lat: number; txt: string }> = [
      { lat: 6, txt: '6°N' },
      { lat: 2, txt: '2°N' },
      { lat: 0, txt: '0°' },
      { lat: -4, txt: '4°S' },
      { lat: -8, txt: '8°S' },
      { lat: -11, txt: '11°S' },
    ];

    return (
      <div className="flex flex-col h-full bg-[#04111e] text-slate-100 select-none">
        {/* Top Reference Command Banner + Interactive Corridor & Zoom Controls */}
        <div className="bg-[#06192c] px-2.5 py-1.5 border-b border-cyan-400/40 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5 font-mono-tech text-[11px] sm:text-xs font-extrabold tracking-wider text-cyan-300 truncate">
              <MapPin className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span className="truncate">
                SISTEM MONITORING JARINGAN BANDARA INDONESIA
              </span>
            </div>
            <div className="font-mono-tech text-[9.5px] text-cyan-200/75 tracking-wide truncate">
              WALK-IN ELBAN · 38 PROVINSI · 298 BANDARA TERKONEKSI · ONLINE 100%
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {corridors.map((c) => {
              const act = state.mapRegionFilter === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onChangeState((prev) => ({
                      ...prev,
                      activeApp: 'map',
                      mapRegionFilter: c.id,
                    }))
                  }
                  className={`px-1.5 py-0.5 rounded font-mono-tech text-[10px] font-bold cursor-pointer transition-colors border ${
                    act
                      ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                      : 'bg-[#092238] text-cyan-200 border-cyan-500/30 hover:bg-[#0f3352]'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}

            <span className="w-px h-4 bg-cyan-500/30 mx-0.5" />

            <button
              type="button"
              onClick={() =>
                onChangeState((prev) => ({
                  ...prev,
                  activeApp: 'map',
                  mapZoom: Math.max(0.8, Number((prev.mapZoom - 0.25).toFixed(2))),
                }))
              }
              className="p-1 rounded bg-[#092238] hover:bg-[#0f3352] border border-cyan-500/30 text-cyan-200 cursor-pointer"
              title="Zoom Out"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="font-mono-tech text-[10.5px] text-cyan-200 px-1">
              {state.mapZoom.toFixed(1)}x
            </span>
            <button
              type="button"
              onClick={() =>
                onChangeState((prev) => ({
                  ...prev,
                  activeApp: 'map',
                  mapZoom: Math.min(2.5, Number((prev.mapZoom + 0.25).toFixed(2))),
                }))
              }
              className="p-1 rounded bg-[#092238] hover:bg-[#0f3352] border border-cyan-500/30 text-cyan-200 cursor-pointer"
              title="Zoom In"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeState((prev) => ({
                  ...prev,
                  activeApp: 'map',
                  mapZoom: 1.0,
                  mapPanX: 0,
                  mapPanY: 0,
                  mapCategoryFilter: 'ALL',
                  mapRegionFilter: 'ALL',
                }))
              }
              className="p-1 rounded bg-[#092238] hover:bg-[#0f3352] border border-cyan-500/30 text-cyan-200 cursor-pointer"
              title="Reset Peta"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => setMapDrawerOpen((v) => !v)}
              className={`px-2 py-0.5 rounded font-mono-tech text-[10px] font-bold cursor-pointer border ${
                mapDrawerOpen
                  ? 'bg-[#FFDB00] text-slate-950 border-[#FFDB00]'
                  : 'bg-[#092238] text-cyan-200 border-cyan-500/30 hover:bg-[#0f3352]'
              }`}
            >
              {lang === 'id' ? 'Detail' : 'Telemetry'}
            </button>
          </div>
        </div>

        <div className="relative flex-1 flex min-h-0 overflow-hidden">
          <div
            className="relative flex-1 overflow-hidden cursor-grab active:cursor-grabbing select-none bg-[radial-gradient(ellipse_at_50%_48%,rgba(14,74,110,0.38)_0%,rgba(4,17,30,0.98)_74%)]"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('button')) return;
              setMapDrag({
                startX: e.clientX,
                startY: e.clientY,
                origPanX: state.mapPanX,
                origPanY: state.mapPanY,
              });
            }}
          >
            <svg
              viewBox="0 0 1000 440"
              className="w-full h-full block"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <filter id="indo-cyan-glow" x="-10%" y="-10%" width="120%" height="120%">
                  <feGaussianBlur stdDeviation="2.2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <filter id="amber-pin-glow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="2.4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Coordinate Graticule + Axis Labels */}
              {lonLabels.map((lon) => {
                const [gx] = projectMapPoint(lon, 0);
                return (
                  <g key={`lon-${lon}`}>
                    <line
                      x1={gx}
                      y1={14}
                      x2={gx}
                      y2={428}
                      stroke="rgba(34,211,238,0.13)"
                      strokeWidth={0.9}
                    />
                    <text
                      x={gx}
                      y={11}
                      textAnchor="middle"
                      fill="rgba(125,211,252,0.55)"
                      fontSize={8.5}
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {lon}°E
                    </text>
                  </g>
                );
              })}
              {latLabels.map(({ lat, txt }) => {
                const [, gy] = projectMapPoint(118, lat);
                return (
                  <g key={`lat-${txt}`}>
                    <line
                      x1={22}
                      y1={gy}
                      x2={980}
                      y2={gy}
                      stroke="rgba(34,211,238,0.13)"
                      strokeWidth={0.9}
                    />
                    <text
                      x={6}
                      y={gy + 3}
                      fill="rgba(125,211,252,0.55)"
                      fontSize={8.5}
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {txt}
                    </text>
                  </g>
                );
              })}

              {/* Glowing Cyan Archipelago Islands */}
              {INDONESIA_ISLAND_POLYGONS.map((poly, idx) => {
                const pts = poly
                  .map(([lon, lat]) => projectMapPoint(lon, lat).join(','))
                  .join(' ');
                return (
                  <polygon
                    key={`isl-${idx}`}
                    points={pts}
                    fill="#0b2f44"
                    fillOpacity={0.86}
                    stroke="#22d3ee"
                    strokeWidth={1.35}
                    filter="url(#indo-cyan-glow)"
                  />
                );
              })}

              {/* Interior Provincial Boundary Lines */}
              {INDONESIA_PROVINCE_LINES.map((line, idx) => {
                const pts = line
                  .map(([lon, lat]) => projectMapPoint(lon, lat).join(','))
                  .join(' ');
                return (
                  <polyline
                    key={`prov-${idx}`}
                    points={pts}
                    fill="none"
                    stroke="rgba(103,232,249,0.32)"
                    strokeWidth={0.8}
                  />
                );
              })}

              {/* Regional / Local Pioneer Cyan Dots */}
              {INDONESIA_PIONEER_DOTS.map(([lon, lat], idx) => {
                const [dx, dy] = projectMapPoint(lon, lat);
                return (
                  <circle
                    key={`pdot-${idx}`}
                    cx={dx}
                    cy={dy}
                    r={1.9}
                    fill="#38bdf8"
                    opacity={0.75}
                  />
                );
              })}

              {/* Multi-Hub Golden Flight Corridor Arcs */}
              {corridorLinks.map(([fromCode, toCode]) => {
                const a = hubByIata.get(fromCode);
                const b = hubByIata.get(toCode);
                if (!a || !b) return null;
                const [ax, ay] = projectMapPoint(a.lon, a.lat);
                const [bx, by] = projectMapPoint(b.lon, b.lat);
                const mx = (ax + bx) * 0.5;
                const arch = Math.min(44, Math.hypot(bx - ax, by - ay) * 0.22);
                const my = Math.min(ay, by) - arch;
                const activeArc = matchesFilter(a) && matchesFilter(b);
                return (
                  <path
                    key={`arc-${fromCode}-${toCode}`}
                    d={`M ${ax} ${ay} Q ${mx} ${my} ${bx} ${by}`}
                    fill="none"
                    stroke={activeArc ? 'rgba(251,191,36,0.52)' : 'rgba(148,163,184,0.12)'}
                    strokeWidth={1.35}
                  />
                );
              })}

              {/* Fallback Hub Arcs from UPG for non-listed airports */}
              {INDONESIA_AIRPORTS.filter(
                (a) =>
                  a.iata !== 'UPG' &&
                  !corridorLinks.some(
                    ([f, t]) => (f === 'UPG' && t === a.iata) || (t === 'UPG' && f === a.iata)
                  )
              ).map((ap) => {
                const [ax, ay] = projectMapPoint(ap.lon, ap.lat);
                const mx = (upgX + ax) * 0.5;
                const my = Math.min(upgY, ay) - 20;
                const matched = matchesFilter(ap);
                return (
                  <path
                    key={`upg-arc-${ap.iata}`}
                    d={`M ${upgX} ${upgY} Q ${mx} ${my} ${ax} ${ay}`}
                    fill="none"
                    stroke={matched ? 'rgba(251,191,36,0.34)' : 'rgba(148,163,184,0.1)'}
                    strokeWidth={1.1}
                    strokeDasharray="4 4"
                  />
                );
              })}

              {/* 3-Tier Interactive Airport Markers */}
              {INDONESIA_AIRPORTS.map((ap) => {
                const [ax, ay] = projectMapPoint(ap.lon, ap.lat);
                const isSel = ap.iata === state.selectedAirportIata;
                const matched = matchesFilter(ap);
                const labelBelow = ['YIA', 'DPS', 'KOE', 'PLM', 'UPG'].includes(ap.iata);

                return (
                  <g
                    key={ap.iata}
                    className="cursor-pointer"
                    opacity={matched || isSel ? 1 : 0.22}
                    onMouseEnter={() =>
                      setHoveredAirport({
                        ap,
                        xPct: (ax / 1000) * 100,
                        yPct: (ay / 440) * 100,
                      })
                    }
                    onMouseLeave={() =>
                      setHoveredAirport((cur) => (cur?.ap.iata === ap.iata ? null : cur))
                    }
                    onClick={() =>
                      onChangeState((prev) => ({
                        ...prev,
                        activeApp: 'map',
                        selectedAirportIata: ap.iata,
                      }))
                    }
                  >
                    {isSel && (
                      <circle
                        cx={ax}
                        cy={ay}
                        r={13}
                        fill="rgba(251,191,36,0.12)"
                        stroke="#FFDB00"
                        strokeWidth={1.8}
                      />
                    )}

                    {ap.category === 'HUB' ? (
                      <g filter="url(#amber-pin-glow)">
                        <circle
                          cx={ax}
                          cy={ay}
                          r={isSel ? 8.5 : 7}
                          fill="rgba(251,191,36,0.22)"
                          stroke="#fbbf24"
                          strokeWidth={1.4}
                        />
                        <line x1={ax - 4.2} y1={ay} x2={ax + 4.2} y2={ay} stroke="#fde68a" strokeWidth={2} />
                        <line x1={ax} y1={ay - 4.2} x2={ax} y2={ay + 4.2} stroke="#fde68a" strokeWidth={2} />
                      </g>
                    ) : ap.category === 'DOMESTIK' ? (
                      <g filter="url(#amber-pin-glow)">
                        <circle
                          cx={ax}
                          cy={ay}
                          r={isSel ? 6.5 : 4.5}
                          fill="rgba(245,158,11,0.28)"
                        />
                        <circle
                          cx={ax}
                          cy={ay}
                          r={isSel ? 4.4 : 3.2}
                          fill="#fbbf24"
                          stroke="#fef3c7"
                          strokeWidth={0.8}
                        />
                      </g>
                    ) : (
                      <circle
                        cx={ax}
                        cy={ay}
                        r={isSel ? 5 : 3.4}
                        fill="#38bdf8"
                        stroke="#bae6fd"
                        strokeWidth={0.9}
                      />
                    )}

                    <text
                      x={ax + 8}
                      y={labelBelow ? ay + 11 : ay - 2}
                      fill={isSel ? '#FFDB00' : '#f1f5f9'}
                      fontSize={isSel ? 12.5 : ap.category === 'HUB' ? 11 : 9.5}
                      fontWeight={isSel || ap.category === 'HUB' ? 800 : 700}
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {ap.iata}
                    </text>
                    {(ap.category === 'HUB' || isSel) && (
                      <text
                        x={ax + 8}
                        y={labelBelow ? ay + 20 : ay + 7}
                        fill={isSel ? '#fde68a' : '#7dd3fc'}
                        fontSize={7.8}
                        fontWeight={600}
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {ap.city.toUpperCase()}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {/* Top-Right Reference Widget: SEBARAN BANDARA REGIONAL + Mini Radar */}
            <div className="hidden md:flex flex-col gap-1.5 absolute top-2 right-2 w-48 bg-[#051829]/88 border border-cyan-400/45 rounded-lg p-2 pointer-events-auto">
              <div className="font-mono-tech text-[9.5px] font-bold text-cyan-300 tracking-wider border-b border-cyan-500/25 pb-1">
                SEBARAN BANDARA REGIONAL
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 flex flex-col gap-1">
                  {corridors
                    .filter((c) => c.count)
                    .map((c) => {
                      const act = state.mapRegionFilter === c.id;
                      const pct = c.id === 'TIMUR' ? 68 : 92;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            onChangeState((prev) => ({
                              ...prev,
                              activeApp: 'map',
                              mapRegionFilter: prev.mapRegionFilter === c.id ? 'ALL' : c.id,
                            }))
                          }
                          className="text-left group cursor-pointer"
                        >
                          <div className="flex items-center justify-between font-mono-tech text-[8.5px]">
                            <span className={act ? 'text-[#FFDB00] font-bold' : 'text-cyan-100'}>
                              {c.label}
                            </span>
                            <span className="text-cyan-300 font-bold">{c.count}</span>
                          </div>
                          <div className="h-1.5 bg-[#0a253d] rounded-sm overflow-hidden mt-0.5 flex items-center">
                            <div
                              className={`h-full ${act ? 'bg-[#FFDB00]' : 'bg-cyan-400'}`}
                              style={{ width: `${pct}%` }}
                            />
                            <span className="w-1 h-full bg-amber-400 shrink-0" />
                          </div>
                        </button>
                      );
                    })}
                </div>
                {/* Tactical Circular Radar SVG */}
                <svg viewBox="0 0 64 64" className="w-12 h-12 shrink-0">
                  <circle cx="32" cy="32" r="28" fill="#061d31" stroke="rgba(34,211,238,0.45)" strokeWidth="1.2" />
                  <circle cx="32" cy="32" r="19" fill="none" stroke="rgba(34,211,238,0.25)" strokeWidth="0.9" />
                  <circle cx="32" cy="32" r="10" fill="none" stroke="rgba(34,211,238,0.25)" strokeWidth="0.9" />
                  <line x1="32" y1="4" x2="32" y2="60" stroke="rgba(34,211,238,0.25)" strokeWidth="0.8" />
                  <line x1="4" y1="32" x2="60" y2="32" stroke="rgba(34,211,238,0.25)" strokeWidth="0.8" />
                  <path d="M 32 32 L 54 15 A 28 28 0 0 1 59 34 Z" fill="rgba(34,211,238,0.24)" />
                  <circle cx="43" cy="22" r="2.2" fill="#fbbf24" />
                  <circle cx="21" cy="39" r="1.8" fill="#22d3ee" />
                </svg>
              </div>
            </div>

            {/* Bottom-Left Reference Widget: AKTIVITAS PENERBANGAN + TOTAL FLIGHTS */}
            <div className="hidden sm:flex flex-col gap-1 absolute bottom-2 left-2 w-44 bg-[#051829]/88 border border-cyan-400/45 rounded-lg p-2 pointer-events-none">
              <div className="font-mono-tech text-[9px] font-bold text-cyan-300 leading-tight">
                AKTIVITAS PENERBANGAN
                <span className="block text-[7.5px] text-cyan-200/65 font-normal">
                  AIR TRAFFIC STATUS
                </span>
              </div>
              <svg viewBox="0 0 150 38" className="w-full h-9">
                <polyline
                  points="2,32 24,25 46,27 68,16 90,21 112,12 134,15 148,6"
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="1.8"
                />
                <polygon
                  points="2,38 2,32 24,25 46,27 68,16 90,21 112,12 134,15 148,6 148,38"
                  fill="rgba(34,211,238,0.16)"
                />
                <polyline
                  points="2,36 24,33 46,29 68,26 90,28 112,22 134,24 148,18"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
              </svg>
              <div className="flex items-baseline justify-between border-t border-cyan-500/25 pt-1">
                <div>
                  <div className="font-mono-tech text-[7.5px] text-cyan-200/75">TOTAL FLIGHTS</div>
                  <div className="font-mono-tech text-sm font-black text-cyan-300 leading-none">
                    45,313
                  </div>
                </div>
                <div className="text-right font-mono-tech text-[8.5px]">
                  <div className="text-[#FFDB00] font-bold">{selectedAirport.iata}</div>
                  <div className="text-emerald-400">{selectedAirport.dailyFlights}/hr</div>
                </div>
              </div>
            </div>

            {/* Bottom-Center Reference Widget: REAL-TIME AIR TRAFFIC STREAM + Selected Hub */}
            <div className="hidden lg:flex items-center gap-2.5 absolute bottom-2 left-48 right-60 bg-[#051829]/88 border border-cyan-400/45 rounded-lg px-2.5 py-1.5">
              <div className="shrink-0">
                <div className="font-mono-tech text-[8.5px] font-bold text-cyan-300">
                  REAL-TIME AIR TRAFFIC STREAM
                </div>
                <svg viewBox="0 0 130 28" className="w-32 h-7 mt-0.5">
                  <path
                    d="M 2 18 Q 18 4 34 16 T 66 15 T 98 12 T 128 16"
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M 2 22 Q 20 12 38 20 T 74 19 T 110 15 T 128 20"
                    fill="none"
                    stroke="#0ea5e9"
                    strokeWidth="1.2"
                  />
                </svg>
              </div>
              <div className="h-9 w-px bg-cyan-500/30 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-mono-tech text-[10.5px] font-bold text-[#FFDB00] truncate">
                  {selectedAirport.iata} · {selectedAirport.name} ({selectedAirport.city})
                </div>
                <div className="font-mono-tech text-[9.5px] text-emerald-400 truncate">
                  {selectedAirport.elbanStatus} · Runway {selectedAirport.runway}
                </div>
              </div>
            </div>

            {/* Bottom-Right Reference Widget: Interactive LEGENDA PENANDA */}
            <div className="absolute bottom-2 right-2 bg-[#051829]/90 border border-cyan-400/45 rounded-lg p-2 flex flex-col gap-1 max-w-[228px]">
              <div className="font-mono-tech text-[9px] font-bold text-cyan-300 tracking-wider border-b border-cyan-500/25 pb-0.5 flex items-center justify-between gap-2">
                <span>LEGENDA PENANDA</span>
                {state.mapCategoryFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeState((prev) => ({
                        ...prev,
                        activeApp: 'map',
                        mapCategoryFilter: 'ALL',
                      }))
                    }
                    className="text-[8.5px] text-[#FFDB00] hover:underline cursor-pointer"
                  >
                    RESET
                  </button>
                )}
              </div>
              {categories
                .filter((c) => c.id !== 'ALL')
                .map((cat) => {
                  const active = state.mapCategoryFilter === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        onChangeState((prev) => ({
                          ...prev,
                          activeApp: 'map',
                          mapCategoryFilter: prev.mapCategoryFilter === cat.id ? 'ALL' : cat.id,
                        }))
                      }
                      className={`flex items-center gap-1.5 px-1.5 py-0.5 rounded text-left font-mono-tech text-[9px] font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-cyan-400/20 text-[#FFDB00] border border-cyan-400/50'
                          : 'text-cyan-100 hover:bg-cyan-500/10 border border-transparent'
                      }`}
                    >
                      {cat.symbol === 'hub' ? (
                        <span className="w-3 text-center font-black text-amber-300 leading-none">+</span>
                      ) : cat.symbol === 'dom' ? (
                        <span className="w-3 flex justify-center">
                          <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
                        </span>
                      ) : (
                        <span className="w-3 flex justify-center">
                          <span className="w-1.5 h-1.5 rounded-full bg-sky-400 inline-block" />
                        </span>
                      )}
                      <span className="truncate">{cat.label}</span>
                    </button>
                  );
                })}
            </div>

            {/* Airport Pin Hover Tooltip */}
            {hoveredAirport && (
              <div
                className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full pb-2"
                style={{
                  left: `${Math.min(82, Math.max(18, hoveredAirport.xPct))}%`,
                  top: `${Math.max(18, hoveredAirport.yPct)}%`,
                }}
              >
                <div className="bg-[#051829]/96 border border-cyan-400/75 rounded-lg px-2.5 py-1.5 shadow-xl min-w-[195px]">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tech font-bold">
                    <span className="text-[#FFDB00]">
                      {hoveredAirport.ap.iata} · {hoveredAirport.ap.category}
                    </span>
                    <span className="text-cyan-300">{hoveredAirport.ap.dailyFlights} flt/hr</span>
                  </div>
                  <div className="text-xs font-bold text-white leading-tight mt-0.5">
                    {hoveredAirport.ap.name}
                  </div>
                  <div className="text-[10px] text-cyan-100/85">
                    {hoveredAirport.ap.city} · {hoveredAirport.ap.elbanStatus}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Airport Telemetry Drawer */}
          {mapDrawerOpen && (
            <div className="w-56 sm:w-64 shrink-0 bg-[#051829] border-l border-cyan-400/35 p-2.5 flex flex-col gap-2 overflow-y-auto elban-scroll text-xs">
              <div className="flex items-start justify-between gap-1">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-1.5 py-0.5 rounded bg-[#FFDB00] text-slate-950 font-mono-tech text-[10px] font-black">
                      {selectedAirport.iata}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 font-mono-tech text-[9.5px] font-bold">
                      {selectedAirport.category}
                    </span>
                  </div>
                  <div className="font-bold text-white text-xs mt-1 leading-snug">
                    {selectedAirport.name}
                  </div>
                  <div className="text-[10.5px] text-cyan-200/75">
                    {selectedAirport.city}, {selectedAirport.region}
                  </div>
                </div>
              </div>

              {/* Daily Traffic Stats */}
              <div className="grid grid-cols-2 gap-1.5">
                <div className="bg-[#092238] rounded p-1.5 border border-cyan-500/25">
                  <div className="text-[9.5px] font-mono-tech text-cyan-200/70 flex items-center gap-1">
                    <Plane className="w-2.5 h-2.5 text-cyan-400" />
                    <span>{lang === 'id' ? 'Penerbangan' : 'Flights'}</span>
                  </div>
                  <div className="font-mono-tech text-xs font-bold text-white mt-0.5">
                    {selectedAirport.dailyFlights}/hr
                  </div>
                </div>
                <div className="bg-[#092238] rounded p-1.5 border border-cyan-500/25">
                  <div className="text-[9.5px] font-mono-tech text-cyan-200/70">
                    {lang === 'id' ? 'Penumpang' : 'Pax/Day'}
                  </div>
                  <div className="font-mono-tech text-xs font-bold text-emerald-400 mt-0.5">
                    {selectedAirport.passengersPerDay}
                  </div>
                </div>
              </div>

              {/* Air Traffic Trend Sparkline */}
              <div className="bg-[#092238] rounded p-2 border border-cyan-500/25">
                <div className="flex items-center justify-between text-[10px] font-mono-tech text-cyan-100 mb-1.5">
                  <span className="flex items-center gap-1">
                    <Activity className="w-3 h-3 text-cyan-400" />
                    <span>{lang === 'id' ? 'Trafik Harian' : 'Traffic Trend'}</span>
                  </span>
                  <span className="text-cyan-300">{selectedAirport.corridor}</span>
                </div>
                <div className="h-10 flex items-end gap-1">
                  {selectedAirport.trafficSeries.map((val, idx) => (
                    <div
                      key={idx}
                      className="flex-1 rounded-t bg-cyan-400/80"
                      style={{ height: `${Math.max(14, Math.round((val / maxTraffic) * 100))}%` }}
                      title={`${val}%`}
                    />
                  ))}
                </div>
                <div className="mt-1 text-[9.5px] font-mono-tech text-cyan-200/70">
                  Runway: {selectedAirport.runway}
                </div>
              </div>

              {/* ELBAN System Readiness Matrix */}
              <div className="bg-[#092238] rounded p-2 border border-cyan-500/25">
                <div className="text-[10px] font-mono-tech font-bold text-[#FFDB00] mb-1.5">
                  {lang === 'id' ? 'Kesiapan Sistem ELBAN' : 'ELBAN Readiness'}
                </div>
                <div className="grid grid-cols-2 gap-1 font-mono-tech text-[10px]">
                  {(
                    [
                      { key: 'fids', label: 'FIDS' },
                      { key: 'xray', label: 'X-Ray' },
                      { key: 'cctv', label: 'CCTV' },
                      { key: 'pas', label: 'PAS' },
                      { key: 'nav', label: 'Navigasi' },
                    ] as const
                  ).map((item) => {
                    const ok = selectedAirport.elbanReadiness[item.key];
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between px-1.5 py-0.5 rounded bg-[#051829]"
                      >
                        <span className="text-slate-300">{item.label}</span>
                        <span className={ok ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                          {ok ? 'OK' : 'OFF'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderWindow = (
    appId: WindowsAppId,
    title: string,
    accentClass: string,
    body: React.ReactNode
  ) => {
    const win = state.windows[appId];
    if (!win.open || win.minimized) return null;
    const isActive = state.activeApp === appId;

    return (
      <div
        key={appId}
        onPointerDown={() => focusWindow(appId)}
        style={{
          left: win.maximized ? '0.75%' : `${win.x}%`,
          top: win.maximized ? '1.5%' : `${win.y}%`,
          width: win.maximized ? '98.5%' : `${win.w}%`,
          height: win.maximized ? '96.5%' : `${win.h}%`,
          zIndex: win.zIndex,
        }}
        className={`absolute flex flex-col rounded-lg overflow-hidden shadow-2xl border transition-shadow ${
          isActive ? 'border-sky-400' : 'border-slate-700'
        } bg-[#0f172a]`}
      >
        {/* Draggable Windows Title Bar */}
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            focusWindow(appId);
            setDragState({
              appId,
              startX: e.clientX,
              startY: e.clientY,
              origX: win.x,
              origY: win.y,
            });
          }}
          className={`h-8 px-2.5 flex items-center justify-between select-none cursor-move border-b border-slate-700/80 ${
            isActive ? 'bg-[#1e293b]' : 'bg-[#162032]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${accentClass}`} />
            <span className="text-xs font-semibold text-slate-100 truncate">
              {title}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                onChangeState((prev) => ({
                  ...prev,
                  windows: {
                    ...prev.windows,
                    [appId]: { ...prev.windows[appId], minimized: true },
                  },
                }))
              }
              className="w-6 h-6 rounded hover:bg-slate-700 flex items-center justify-center text-slate-300 cursor-pointer"
              title="Minimize"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeState((prev) => ({
                  ...prev,
                  activeApp: appId,
                  windows: {
                    ...prev.windows,
                    [appId]: {
                      ...prev.windows[appId],
                      maximized: !prev.windows[appId].maximized,
                    },
                  },
                }))
              }
              className="w-6 h-6 rounded hover:bg-slate-700 flex items-center justify-center text-slate-300 cursor-pointer"
              title="Maximize / Restore"
            >
              {win.maximized ? (
                <Minimize2 className="w-3 h-3" />
              ) : (
                <Maximize2 className="w-3 h-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeState((prev) => ({
                  ...prev,
                  windows: {
                    ...prev.windows,
                    [appId]: { ...prev.windows[appId], open: false },
                  },
                }))
              }
              className="w-6 h-6 rounded hover:bg-red-600 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              title="Close"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">{body}</div>
      </div>
    );
  };

  const presetButtons: Array<{
    id: WindowsLayoutPreset;
    label: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'overview',
      label: lang === 'id' ? '3 Jendela (Overview)' : '3-Window Overview',
      icon: <LayoutGrid className="w-3.5 h-3.5" />,
    },
    {
      id: 'focus-chrome',
      label: 'Google Chrome',
      icon: <Globe className="w-3.5 h-3.5" />,
    },
    {
      id: 'focus-milestone',
      label: lang === 'id' ? 'Milestone POV (8 LIVE)' : 'Milestone POV (8 LIVE)',
      icon: <Camera className="w-3.5 h-3.5" />,
    },
    {
      id: 'focus-map',
      label: lang === 'id' ? 'Peta Indonesia' : 'Indonesia Map',
      icon: <MapPin className="w-3.5 h-3.5" />,
    },
    {
      id: 'pip',
      label: 'Mode PiP',
      icon: <PictureInPicture2 className="w-3.5 h-3.5" />,
    },
  ];

  const sourceHeaderLabel =
    consoleSource === 'left-laptop'
      ? lang === 'id'
        ? 'ASUS TUF Gaming A15 (Unit Kiri · Telemetri Lantai 1)'
        : 'ASUS TUF Gaming A15 (Left Unit · Floor 1 Telemetry)'
      : consoleSource === 'right-laptop'
        ? lang === 'id'
          ? 'ASUS TUF Gaming A15 (Unit Kanan · Diagnostik & Peta)'
          : 'ASUS TUF Gaming A15 (Right Unit · Diagnostics & Map)'
        : lang === 'id'
          ? 'ASUS TUF Gaming A15 (Windows 11) ⇄ Videotron Dinding Belakang'
          : 'ASUS TUF Gaming A15 (Windows 11) ⇄ Back-Wall Videotron';

  return (
    <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-[1280px] h-[90vh] bg-[#1a1d24] border border-[#FFDB00]/45 rounded-xl shadow-2xl flex flex-col overflow-hidden text-[#F5F3EE]">
        {/* Top Connection & Preset Control Header */}
        <div className="px-4 py-2.5 bg-[#242832] border-b border-slate-700 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-400">
              <Laptop className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>{sourceHeaderLabel}</span>
              </div>
              <div
                className={`font-mono-tech text-[11px] ${
                  state.hdmiConnected ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {state.hdmiConnected
                  ? lang === 'id'
                    ? 'Sinkronisasi Real-Time HDMI-1 · Geser atau ganti fokus jendela untuk memperbarui layar 3D'
                    : 'Real-Time HDMI-1 Sync · Drag or focus windows to update the 3D Videotron live'
                  : lang === 'id'
                    ? 'Kabel HDMI-1 Terputus · Videotron 3D menampilkan NO SIGNAL sementara Laptop tetap aktif'
                    : 'HDMI-1 Disconnected · 3D Videotron displays NO SIGNAL while Laptop stays active'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChangeState((prev) => ({ ...prev, hdmiConnected: !prev.hdmiConnected }))
              }
              className={`px-2.5 py-1.5 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                state.hdmiConnected
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                  : 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/60 text-rose-300'
              }`}
              title={
                lang === 'id'
                  ? 'Putuskan atau sambungkan ulang kabel HDMI-1 ke Videotron 3D'
                  : 'Disconnect or reconnect HDMI-1 cable to 3D Videotron'
              }
            >
              <Cable className="w-3.5 h-3.5" />
              <span>
                {state.hdmiConnected
                  ? lang === 'id' ? 'HDMI-1 Terhubung' : 'HDMI-1 Linked'
                  : lang === 'id' ? 'HDMI-1 Putus' : 'HDMI-1 Offline'}
              </span>
            </button>

            {presetButtons.map((btn) => {
              const active = state.layoutPreset === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => applyPreset(btn.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#FFDB00] text-[#1f242d] font-bold'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {btn.icon}
                  <span>{btn.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={onClose}
              className="ml-1 px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-red-600 text-slate-200 hover:text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
              <span>{lang === 'id' ? 'Tutup' : 'Close'}</span>
            </button>
          </div>
        </div>

        {/* Simulated Windows 11 Desktop Surface */}
        <div
          ref={desktopRef}
          className="relative flex-1 overflow-hidden bg-gradient-to-br from-[#071630] via-[#0b254a] to-[#061429]"
        >
          {/* Decorative Windows Bloom Glow */}
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_48%_46%,rgba(56,189,248,0.24),rgba(37,99,235,0.1)_48%,transparent_72%)]" />

          {renderWindow(
            'milestone',
            'Milestone XProtect Smart Client — 8/8 Kamera Aktif (Luar, Lantai 1, Mezanin L2)',
            'bg-sky-400',
            renderMilestoneContent()
          )}
          {renderWindow(
            'chrome',
            state.chromeTab === 'google'
              ? state.chromeQuery.trim()
                ? `${state.chromeQuery.trim()} - Penelusuran Google — Google Chrome`
                : 'Google — Google Chrome'
              : 'Google Chrome — Portal Operasional Bandara ELBAN UPG',
            'bg-amber-400',
            renderWindowChromeContent()
          )}
          {renderWindow(
            'map',
            'Peta Bandara Indonesia — Sebaran Titik Bandara Nusantara',
            'bg-emerald-400',
            renderMapContent()
          )}
        </div>

        {/* Windows 11 Bottom Taskbar */}
        <div className="h-11 px-3 bg-[#0f172a] border-t border-slate-700/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {/* Windows 11 Start Emblem */}
            <button
              type="button"
              onClick={() => applyPreset('overview')}
              title={lang === 'id' ? 'Reset Tata Letak 3 Jendela' : 'Reset 3-Window Layout'}
              className="w-8 h-8 rounded hover:bg-slate-800 flex items-center justify-center cursor-pointer"
            >
              <div className="grid grid-cols-2 gap-0.5">
                <span className="w-2 h-2 bg-sky-400 block" />
                <span className="w-2 h-2 bg-sky-400 block" />
                <span className="w-2 h-2 bg-sky-400 block" />
                <span className="w-2 h-2 bg-sky-400 block" />
              </div>
            </button>

            {(
              [
                { id: 'chrome', label: 'Google Chrome', dot: 'bg-amber-400' },
                { id: 'milestone', label: 'Milestone POV', dot: 'bg-sky-400' },
                { id: 'map', label: 'Peta Indonesia', dot: 'bg-emerald-400' },
              ] as Array<{ id: WindowsAppId; label: string; dot: string }>
            ).map((item) => {
              const w = state.windows[item.id];
              const focused = state.activeApp === item.id && w.open && !w.minimized;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTaskbarToggle(item.id)}
                  className={`relative px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                    focused
                      ? 'bg-sky-500/20 text-white border border-sky-400/50'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                onChangeState((prev) => ({ ...prev, hdmiConnected: !prev.hdmiConnected }))
              }
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded border font-mono-tech text-[11px] cursor-pointer ${
                state.hdmiConnected
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-400/50 text-rose-300'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>
                {state.hdmiConnected
                  ? 'MIRROR AKTIF · VIDEOTRON DINDING BELAKANG'
                  : 'HDMI-1 PUTUS · NO SIGNAL DI VIDEOTRON'}
              </span>
            </button>
            <div className="text-right leading-tight font-mono-tech">
              <div className="text-xs font-bold text-white">{clockText}</div>
              <div className="text-[10px] text-slate-400">WIN 11 · UPG</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
