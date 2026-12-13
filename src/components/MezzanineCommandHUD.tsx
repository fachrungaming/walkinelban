import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  Check,
  Compass,
  Cpu,
  Eye,
  EyeOff,
  Layers,
  Orbit,
  PhoneCall,
  PowerOff,
  Radio,
  RotateCcw,
  RotateCw,
  Send,
  Sparkles,
  Terminal,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { MEZZANINE_MODULE_MAP, MEZZANINE_MODULES } from '../data/mezzanineCatalog';
import {
  HologramScale,
  MezzanineDrawerTab,
  MezzaninePresetId,
  useMezzanineStore,
} from '../store/useMezzanineStore';
import { Language } from '../types/elban';

interface MezzanineCommandHUDProps {
  lang: Language;
  hologramFocusMode: boolean;
  onSelectPreset: (presetId: MezzaninePresetId) => void;
  onExitFocus?: () => void;
  onActivateVoice?: () => void;
}

const PRESET_BUTTONS: Array<{
  id: MezzaninePresetId;
  label_id: string;
  label_en: string;
}> = [
  { id: 'l2_overview', label_id: 'Overview Pad', label_en: 'Pad Overview' },
  { id: 'l2_left_panel', label_id: 'Left Panel', label_en: 'Left Panel' },
  { id: 'l2_center_showcase', label_id: 'Center Showcase', label_en: 'Center Showcase' },
  { id: 'l2_right_diagnostics', label_id: 'Right Diagnostics', label_en: 'Right Diagnostics' },
];

const SCALE_OPTIONS: Array<{ value: HologramScale; label: string }> = [
  { value: 0.5, label: '0.5x' },
  { value: 1.0, label: '1.0x' },
  { value: 1.5, label: '1.5x' },
  { value: 0, label: 'OFF' },
];

const PA_ZONE_CODES = [
  'LOBBY',
  'SCP',
  'CONCOURSE',
  'BAGGAGE',
  'RESTRICTED',
  'SERVER',
  'PERIMETER',
  'TOC',
];

export const MezzanineCommandHUD: React.FC<MezzanineCommandHUDProps> = ({
  lang,
  hologramFocusMode,
  onSelectPreset,
  onExitFocus,
  onActivateVoice,
}) => {
  const {
    camera,
    mezzanine,
    diagnostics,
    drawerOpen,
    activeDrawerTab,
    selectCandidate,
    selectSubPart,
    equipDevice,
    disconnectDevice,
    setHologramScale,
    cycleHologramScale,
    setHologramZoom,
    nudgeHologramYaw,
    resetHologramView,
    toggleAutoRotateHologram,
    toggleOrbitalRings,
    toggle3DLabels,
    toggleFloatingPanels,
    setDrawerOpen,
    setActiveDrawerTab,
    toggleActuator,
    togglePaZone,
    togglePbxTrunk,
    runSerialCommand,
    verifyScript,
    uploadFirmware,
    triggerFloor1Alert,
    clearFloor1Alerts,
  } = useMezzanineStore();

  const [cliInput, setCliInput] = useState('');
  const [centerModeOpen, setCenterModeOpen] = useState(false);
  const scopeCanvasRef = useRef<HTMLCanvasElement>(null);

  const equippedMod = mezzanine.equippedDeviceId
    ? MEZZANINE_MODULE_MAP[mezzanine.equippedDeviceId]
    : undefined;
  const candidateMod = MEZZANINE_MODULE_MAP[mezzanine.selectedCandidateId] ?? MEZZANINE_MODULES[0];

  // Live 2D Oscilloscope waveform in Diagnostics tab
  useEffect(() => {
    if (!drawerOpen || activeDrawerTab !== 'diagnostics') return;
    const canvas = scopeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    const renderScope = (nowMs: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      for (let gx = 40; gx < w; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 30; gy < h; gy += 30) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const connected = diagnostics.connectionState !== 'DISCONNECTED' && Boolean(equippedMod);
      ctx.strokeStyle = connected ? equippedMod?.accentHex ?? '#38bdf8' : '#ef4444';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      const phase = nowMs * 0.005;
      for (let x = 0; x <= w; x += 2) {
        const t = x / w;
        let yNorm = 0;
        if (connected && equippedMod) {
          const cycles = Math.max(2, diagnostics.waveformFrequencyHz * 0.14);
          const a = t * Math.PI * 2 * cycles + phase;
          if (equippedMod.waveform === 'square') yNorm = Math.sin(a) >= 0 ? 0.72 : -0.72;
          else if (equippedMod.waveform === 'pulse') yNorm = Math.sin(a) > 0.65 ? 0.85 : -0.25;
          else if (equippedMod.waveform === 'dual_carrier')
            yNorm = Math.sin(a) * 0.56 + Math.sin(a * 3.1) * 0.34;
          else yNorm = Math.sin(a) * 0.76;
        }
        const py = h / 2 - yNorm * (h * 0.36);
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
      raf = requestAnimationFrame(renderScope);
    };

    raf = requestAnimationFrame(renderScope);
    return () => cancelAnimationFrame(raf);
  }, [drawerOpen, activeDrawerTab, diagnostics.connectionState, diagnostics.waveformFrequencyHz, equippedMod]);

  const handleSendCli = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliInput.trim()) return;
    runSerialCommand(cliInput);
    setCliInput('');
  };

  const tabs: Array<{ id: MezzanineDrawerTab; label_id: string; label_en: string; icon: React.ReactNode }> = [
    { id: 'inventory', label_id: 'Katalog', label_en: 'Catalog', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'diagnostics', label_id: 'Diagnostik', label_en: 'Diagnostics', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'serial', label_id: 'Serial CLI', label_en: 'Serial CLI', icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'supervisor', label_id: 'Simulasi', label_en: 'Simulate', icon: <Cpu className="w-3.5 h-3.5" /> },
  ];

  const hasActiveAlarm = diagnostics.floor1Alerts.some((a) => a.severity === 'ALARM');

  return (
    <div className="fixed top-20 right-4 z-20 flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)]">
      {/* Compact Hologram Projector Control Bar */}
      <div className="bg-[#1c212b] border border-[#3d4656] rounded-xl shadow-2xl p-2 flex flex-col gap-1.5 max-w-[min(450px,92vw)]">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
            <span className="font-mono-tech text-[10px] font-bold tracking-wider text-[#FFDB00] truncate">
              {equippedMod
                ? `HOLOGRAM 3D · ${equippedMod.code}`
                : 'HOLOGRAM 3D · STANDBY (IDLE)'}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {hologramFocusMode && onExitFocus && (
              <button
                type="button"
                onClick={onExitFocus}
                className="px-2 py-1 rounded-lg bg-[#2b3342] hover:bg-[#384357] border border-[#4b5565] text-[#F5F3EE] text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {lang === 'id' ? 'Keluar Fokus' : 'Exit Focus'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const nextOpen = !drawerOpen;
                setDrawerOpen(nextOpen);
                if (nextOpen) {
                  onActivateVoice?.();
                }
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                drawerOpen
                  ? 'bg-[#FFDB00] text-[#1c212b]'
                  : hasActiveAlarm
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-[#262d3b] text-[#F5F3EE] hover:bg-[#333c4e] border border-[#454f63]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>
                {drawerOpen
                  ? lang === 'id' ? 'Tutup HUD' : 'Close HUD'
                  : lang === 'id' ? 'Panel 3-HUD' : '3-Panel HUD'}
              </span>
            </button>
          </div>
        </div>

        {/* Camera Focus Presets (Left Panel / Center Showcase / Right Diagnostics) */}
        <div className="flex flex-wrap items-center gap-1">
          {PRESET_BUTTONS.map((btn) => {
            const active = hologramFocusMode && camera.activePreset === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => onSelectPreset(btn.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#FFDB00] text-[#1c212b] font-bold'
                    : 'bg-[#252c39] text-[#D6D3CB] hover:bg-[#333c4d] border border-[#3d4657]'
                }`}
              >
                {lang === 'id' ? btn.label_id : btn.label_en}
              </button>
            );
          })}
        </div>

        {/* Quick Hologram Controls */}
        <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-[#343c4b]">
          <button
            type="button"
            onClick={cycleHologramScale}
            title={lang === 'id' ? 'Siklus skala proyektor hologram (Z)' : 'Cycle hologram scale (Z)'}
            className="px-2 py-1 rounded-md text-[11px] font-mono-tech font-semibold bg-[#252c39] hover:bg-[#333c4d] text-cyan-300 border border-cyan-500/40 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span className="tabular-nums">
              Holo: {mezzanine.hologramScale === 0 ? 'OFF' : `${mezzanine.hologramScale.toFixed(1)}x`} (Z)
            </span>
          </button>

          <button
            type="button"
            onClick={toggle3DLabels}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border ${
              mezzanine.show3DLabels
                ? 'bg-[#FFDB00]/15 text-[#FFDB00] border-[#FFDB00]/45'
                : 'bg-[#252c39] text-[#9E9B93] border-[#3d4657]'
            }`}
          >
            {mezzanine.show3DLabels ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>Label 3D: {mezzanine.show3DLabels ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={toggleOrbitalRings}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer border ${
              mezzanine.orbitalRingsVisible
                ? 'bg-sky-500/15 text-sky-300 border-sky-400/45'
                : 'bg-[#252c39] text-[#9E9B93] border-[#3d4657]'
            }`}
          >
            <Orbit className="w-3 h-3" />
            <span>Orbit: {mezzanine.orbitalRingsVisible ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={toggleFloatingPanels}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer border ${
              mezzanine.showFloatingPanels
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                : 'bg-[#252c39] text-[#9E9B93] border-[#3d4657]'
            }`}
          >
            HUD 3D: {mezzanine.showFloatingPanels ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Expandable 3-Panel Floating HUD Command Drawer */}
      {drawerOpen && (
        <div className="w-[435px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-14.5rem)] bg-[#1c212b] border border-[#3d4656] rounded-xl shadow-2xl flex flex-col overflow-hidden text-[#F5F3EE]">
          {/* Header */}
          <div className="bg-[#151922] px-3.5 py-2.5 border-b border-[#343c4b] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="font-mono-tech text-[10px] text-cyan-300 truncate">
                {equippedMod
                  ? `${equippedMod.code} · ${equippedMod.category} · ${diagnostics.connectionState}`
                  : 'PROYEKTOR HOLOGRAM L2 · SIAGA (DISCONNECTED)'}
              </div>
              <div className="font-charm text-base font-bold text-white truncate">
                {lang === 'id'
                  ? 'Proyektor Hologram Airport Technology'
                  : 'Airport Technology 3D Hologram Projector'}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setCenterModeOpen((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[10px] font-mono-tech font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                  centerModeOpen
                    ? 'bg-cyan-400 text-[#151922] border-cyan-300'
                    : 'bg-[#252c39] text-cyan-300 border-[#3d4657] hover:bg-[#313a4a]'
                }`}
              >
                {lang === 'id' ? 'Kontrol 3D' : '3D Rig'}
              </button>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg bg-[#252c39] hover:bg-[#333c4d] border border-[#3d4657] text-[#FFDB00] cursor-pointer shrink-0"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Inline Center Showcase Transform Controls Strip */}
          {centerModeOpen && (
            <div className="bg-[#181d27] px-3 py-2 border-b border-[#343c4b] space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-mono-tech text-[10px] text-slate-300">
                  {lang === 'id' ? 'SKALA PROYEKSI (Z):' : 'PROJECTION SCALE (Z):'}
                </span>
                <div className="flex items-center gap-1">
                  {SCALE_OPTIONS.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setHologramScale(opt.value)}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono-tech font-bold cursor-pointer ${
                        mezzanine.hologramScale === opt.value
                          ? 'bg-[#FFDB00] text-[#1c212b]'
                          : 'bg-[#252c39] text-slate-200 hover:bg-[#333c4d]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => nudgeHologramYaw(-0.4)}
                    className="p-1.5 rounded bg-[#252c39] hover:bg-[#333c4d] border border-[#3d4657] text-slate-200 cursor-pointer"
                    title={lang === 'id' ? 'Putar Kiri' : 'Rotate Left'}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeHologramYaw(0.4)}
                    className="p-1.5 rounded bg-[#252c39] hover:bg-[#333c4d] border border-[#3d4657] text-slate-200 cursor-pointer"
                    title={lang === 'id' ? 'Putar Kanan' : 'Rotate Right'}
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={toggleAutoRotateHologram}
                    className={`px-2 py-1 rounded text-[10px] font-mono-tech font-bold cursor-pointer border ${
                      mezzanine.autoRotateHologram
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-[#252c39] text-slate-300 border-[#3d4657]'
                    }`}
                  >
                    {mezzanine.autoRotateHologram ? 'AUTO-SPIN ON' : 'MANUAL'}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setHologramZoom(mezzanine.hologramZoom - 0.15)}
                    className="p-1.5 rounded bg-[#252c39] hover:bg-[#333c4d] border border-[#3d4657] text-slate-200 cursor-pointer"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono-tech text-[11px] text-cyan-300 tabular-nums px-1">
                    {mezzanine.hologramZoom.toFixed(1)}x
                  </span>
                  <button
                    type="button"
                    onClick={() => setHologramZoom(mezzanine.hologramZoom + 0.15)}
                    className="p-1.5 rounded bg-[#252c39] hover:bg-[#333c4d] border border-[#3d4657] text-slate-200 cursor-pointer"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={resetHologramView}
                    className="p-1.5 rounded bg-[#252c39] hover:bg-[#333c4d] border border-[#3d4657] text-[#FFDB00] cursor-pointer"
                    title={lang === 'id' ? 'Reset Proyeksi' : 'Reset Projection'}
                  >
                    <Compass className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Drawer Tabs */}
          <div className="grid grid-cols-4 gap-1 p-1.5 bg-[#191e28] border-b border-[#343c4b] shrink-0">
            {tabs.map((t) => {
              const active = activeDrawerTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveDrawerTab(t.id)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#FFDB00] text-[#1c212b] font-bold'
                      : 'bg-[#252c39] text-[#D6D3CB] hover:bg-[#333c4d]'
                  }`}
                >
                  {t.icon}
                  <span className="truncate">{lang === 'id' ? t.label_id : t.label_en}</span>
                </button>
              );
            })}
          </div>

          {/* Drawer Body */}
          <div className="p-3 overflow-y-auto elban-scroll space-y-3">
            {/* TAB 1: LEFT PANEL — KATALOG PERALATAN AIRPORT TECHNOLOGY */}
            {activeDrawerTab === 'inventory' && (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  {MEZZANINE_MODULES.map((mod) => {
                    const isSelected = mezzanine.selectedCandidateId === mod.id;
                    const isEquipped = mezzanine.equippedDeviceId === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => selectCandidate(mod.id)}
                        className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                          isEquipped
                            ? 'bg-cyan-950/60 border-[#FFDB00]'
                            : isSelected
                              ? 'bg-[#2b3344] border-cyan-400'
                              : 'bg-[#171b24] border-[#333c4d] hover:bg-[#242a38]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono-tech">
                          <span style={{ color: mod.accentHex }} className="font-bold">
                            {mod.code}
                          </span>
                          {isEquipped && <span className="text-[#FFDB00] font-bold">EQUIP</span>}
                        </div>
                        <div className="text-xs font-bold text-white mt-0.5 line-clamp-2 leading-snug">
                          {lang === 'id' ? mod.name_id : mod.name_en}
                        </div>
                        <div className="text-[10px] font-mono-tech text-[#9ca3af] mt-1 truncate">
                          {lang === 'id' ? mod.category : mod.category_en}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Candidate Spec & Sub-Part Callout Inspector */}
                <div className="rounded-lg bg-[#171b24] border border-[#343c4b] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-xs font-bold text-cyan-300 truncate">
                      {candidateMod.code} · {candidateMod.protocol}
                    </span>
                    <span className="text-[10px] font-mono-tech text-[#FFDB00] tabular-nums shrink-0">
                      {candidateMod.frequencyHz} Hz
                    </span>
                  </div>
                  <p className="text-xs text-[#D6D3CB] leading-relaxed">
                    {lang === 'id' ? candidateMod.summary_id : candidateMod.summary_en}
                  </p>

                  {/* Sub-component 3D callout selector */}
                  <div className="space-y-1">
                    <div className="font-mono-tech text-[10px] text-[#9ca3af]">
                      {lang === 'id'
                        ? 'SUB-KOMPONEN & SOROTAN LABEL 3D:'
                        : 'SUB-COMPONENTS & 3D CALLOUT HIGHLIGHT:'}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {candidateMod.subParts.map((sp) => {
                        const activeSub = mezzanine.selectedSubPartId === sp.id;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => {
                              if (mezzanine.equippedDeviceId !== candidateMod.id) {
                                equipDevice(candidateMod.id);
                              }
                              selectSubPart(sp.id);
                            }}
                            className={`px-2 py-1 rounded text-[10px] font-mono-tech font-semibold cursor-pointer border transition-colors ${
                              activeSub
                                ? 'bg-[#FFDB00] text-[#1c212b] border-[#FFDB00] font-bold'
                                : 'bg-[#232936] text-cyan-200 border-[#384152] hover:bg-[#2d3546]'
                            }`}
                          >
                            {sp.code} · {lang === 'id' ? sp.name_id : sp.name_en}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => equipDevice(candidateMod.id)}
                      className="flex-1 py-2 px-3 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#1c212b] text-xs font-bold cursor-pointer transition-colors"
                    >
                      + SELECT / EQUIP
                    </button>
                    {mezzanine.equippedDeviceId && (
                      <button
                        type="button"
                        onClick={disconnectDevice}
                        className="py-2 px-3 rounded-lg bg-red-600/85 hover:bg-red-600 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        DISCONNECT
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: RIGHT DIAGNOSTICS — SIGNAL, SCHEMATIC & DISCONNECT */}
            {activeDrawerTab === 'diagnostics' && (
              <>
                <div className="flex items-center justify-between text-xs font-mono-tech bg-[#171b24] border border-[#343c4b] px-2.5 py-2 rounded-lg">
                  <span
                    className={
                      diagnostics.connectionState === 'DISCONNECTED'
                        ? 'text-red-400 font-bold'
                        : 'text-emerald-400 font-bold'
                    }
                  >
                    {diagnostics.connectionState}
                  </span>
                  <span className="text-cyan-300 tabular-nums">
                    V = {diagnostics.voltageReading.toFixed(2)} V
                  </span>
                  <span className="text-[#FFDB00] tabular-nums">
                    F = {diagnostics.waveformFrequencyHz} Hz
                  </span>
                </div>

                <div className="rounded-lg overflow-hidden border border-[#343c4b] bg-[#090d16]">
                  <canvas
                    ref={scopeCanvasRef}
                    width={380}
                    height={132}
                    className="w-full h-[132px] block"
                  />
                </div>

                {/* Schematic Flow Chain */}
                <div className="space-y-1">
                  <div className="text-[11px] font-mono-tech font-bold text-[#D6D3CB]">
                    {lang === 'id' ? 'DIAGRAM BLOK SKEMATIK:' : 'BLOCK SCHEMATIC CHAIN:'}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(equippedMod?.schematicBlocks ?? ['NO CARRIER', 'ISOLATED', 'STANDBY', 'OFFLINE']).map(
                      (blk, i) => (
                        <div
                          key={blk}
                          className="px-2 py-1.5 rounded bg-[#171b24] border border-[#343c4b] text-[11px] font-mono-tech text-cyan-200 flex items-center gap-1.5"
                        >
                          <span className="text-[#FFDB00] font-bold tabular-nums">{i + 1}.</span>
                          <span className="truncate">{blk}</span>
                        </div>
                      )
                    )}
                  </div>
                </div>

                {equippedMod && (
                  <div className="text-[11px] font-mono-tech text-[#9ca3af] bg-[#171b24] border border-[#343c4b] rounded-lg px-2.5 py-1.5">
                    {equippedMod.connectors.join(' · ')}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => equipDevice(candidateMod.id)}
                    className="flex-1 py-2 px-3 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#1c212b] text-xs font-bold cursor-pointer"
                  >
                    + SELECT / EQUIP
                  </button>
                  <button
                    type="button"
                    onClick={disconnectDevice}
                    className="py-2 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <PowerOff className="w-3.5 h-3.5" />
                    <span>DISCONNECT</span>
                  </button>
                </div>
              </>
            )}

            {/* TAB 3: SERIAL CLI & RELAY / FIRMWARE CONTROL */}
            {activeDrawerTab === 'serial' && (
              <>
                <div className="flex items-center justify-between gap-2 bg-[#171b24] border border-[#343c4b] rounded-lg px-2.5 py-2">
                  <div>
                    <div className="font-mono-tech text-[10px] text-amber-300 font-bold">
                      HOLO-IO · INTERLOCK & RELAY PROTEKSI
                    </div>
                    <div className="text-xs font-semibold text-white">
                      {diagnostics.actuatorActive
                        ? lang === 'id'
                          ? 'Relay Aktif / Mode Uji Interlock'
                          : 'Relay Engaged / Interlock Test Active'
                        : lang === 'id'
                          ? 'Relay Siaga (Kondisi Normal)'
                          : 'Relay Normal (Standby)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleActuator()}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      diagnostics.actuatorActive
                        ? 'bg-red-600 text-white'
                        : 'bg-[#252c39] text-[#F5F3EE] hover:bg-[#333c4d] border border-[#3d4657]'
                    }`}
                  >
                    {diagnostics.actuatorActive ? 'Reset Relay' : 'Trigger Relay'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono-tech text-[11px] text-emerald-400 font-bold">
                    FW: {diagnostics.firmwareVersion}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={verifyScript}
                      className="px-2.5 py-1 rounded bg-[#171b24] hover:bg-[#2a3140] border border-cyan-500/45 text-cyan-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Verify</span>
                    </button>
                    <button
                      type="button"
                      onClick={uploadFirmware}
                      className="px-2.5 py-1 rounded bg-[#FFDB00] hover:bg-[#E6C500] text-[#1c212b] text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload</span>
                    </button>
                  </div>
                </div>

                <div className="bg-[#090d16] border border-[#343c4b] rounded-lg p-2.5 h-36 overflow-y-auto elban-scroll font-mono-tech text-[11px] space-y-1">
                  {diagnostics.serialLogs.map((log) => (
                    <div
                      key={log.id}
                      className={
                        log.tone === 'ok'
                          ? 'text-emerald-400'
                          : log.tone === 'warn'
                            ? 'text-red-400'
                            : log.tone === 'cmd'
                              ? 'text-[#FFDB00]'
                              : 'text-slate-300'
                      }
                    >
                      <span className="opacity-60 mr-1.5">[{log.ts}]</span>
                      <span>{log.text}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1">
                  {['help', 'equip 1', 'equip 4', 'scale 1.5', 'relay 1 on', 'adc 0 24', 'disconnect', 'clear'].map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => runSerialCommand(cmd)}
                      className="px-2 py-0.5 rounded bg-[#171b24] hover:bg-[#2a3140] border border-[#343c4b] font-mono-tech text-[10px] text-cyan-200 cursor-pointer"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSendCli} className="flex items-center gap-1.5">
                  <div className="flex-1 flex items-center bg-[#141821] border border-[#3d4656] rounded-lg px-2.5 py-1.5">
                    <span className="font-mono-tech text-xs text-[#FFDB00] mr-1.5 shrink-0">
                      CLI &gt;
                    </span>
                    <input
                      type="text"
                      value={cliInput}
                      onChange={(e) => setCliInput(e.target.value)}
                      placeholder="equip 2 | relay 1 on | scale 1.5"
                      className="w-full bg-transparent text-xs font-mono-tech text-white outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="p-2 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#1c212b] cursor-pointer shrink-0"
                    aria-label="Send serial command"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </>
            )}

            {/* TAB 4: SIMULASI & SINKRONISASI SISTEM BANDARA */}
            {activeDrawerTab === 'supervisor' && (
              <>
                <div className="rounded-lg bg-[#171b24] border border-[#343c4b] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] font-bold text-amber-300 flex items-center gap-1">
                      <Radio className="w-3.5 h-3.5" />
                      PAS ZONA & IP-PBX TRUNK
                    </span>
                    <button
                      type="button"
                      onClick={togglePbxTrunk}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono-tech font-bold flex items-center gap-1 cursor-pointer ${
                        diagnostics.pbxTrunkOnline
                          ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                          : 'bg-red-600/30 text-red-300 border border-red-500/50'
                      }`}
                    >
                      <PhoneCall className="w-3 h-3" />
                      <span>
                        {diagnostics.pbxTrunkOnline
                          ? `SIP OK (${diagnostics.pbxActiveExtensions} Ext)`
                          : 'SIP FAILOVER'}
                      </span>
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {PA_ZONE_CODES.map((z) => {
                      const active = diagnostics.paRoutedZones.includes(z);
                      return (
                        <button
                          key={z}
                          type="button"
                          onClick={() => togglePaZone(z)}
                          className={`py-1 px-1 rounded text-[10px] font-mono-tech font-bold cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-400 text-[#1c212b]'
                              : 'bg-[#252c39] text-[#BDBAB2] hover:bg-[#333c4d]'
                          }`}
                        >
                          {z}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg bg-[#171b24] border border-[#343c4b] p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[11px] font-bold text-cyan-300 flex items-center gap-1">
                      <Cpu className="w-3.5 h-3.5" />
                      UJI TRIGGER L1 ↔ HOLOGRAM L2
                    </span>
                    <span className="font-mono-tech text-[10px] text-emerald-400 tabular-nums">
                      VLAN {diagnostics.ciscoVlanHealthPct.toFixed(1)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        equipDevice('mz-mod-wtmd');
                        triggerFloor1Alert(
                          'WTMD',
                          'ALARM',
                          'SCP Zona 2: Deteksi Logam Tinggi pada Gate WTMD',
                          'SCP Zone 2: High Metal Trigger at WTMD Gate'
                        );
                      }}
                      className="px-2 py-1.5 rounded bg-red-950/60 hover:bg-red-900/70 border border-red-500/45 text-[11px] font-semibold text-red-200 flex items-center gap-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>Trigger WTMD</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        equipDevice('mz-mod-ups');
                        triggerFloor1Alert(
                          'MCFA',
                          'ALARM',
                          'Interlock Proteksi: Alarm Kebakaran & Relay Aktif',
                          'Protection Interlock: Fire Loop & Relay Trigger'
                        );
                      }}
                      className="px-2 py-1.5 rounded bg-red-950/60 hover:bg-red-900/70 border border-red-500/45 text-[11px] font-semibold text-red-200 flex items-center gap-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>Trigger Relay</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        equipDevice('mz-mod-cisco');
                        triggerFloor1Alert(
                          'CISCO',
                          'ALARM',
                          'Core Switch: Port Gi1/0/24 SFP+ VLAN 20 Down',
                          'Core Switch: Port Gi1/0/24 SFP+ VLAN 20 Down'
                        );
                      }}
                      className="px-2 py-1.5 rounded bg-amber-950/60 hover:bg-amber-900/70 border border-amber-500/45 text-[11px] font-semibold text-amber-200 flex items-center gap-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>Switch Down</span>
                    </button>

                    <button
                      type="button"
                      onClick={clearFloor1Alerts}
                      className="px-2 py-1.5 rounded bg-[#252c39] hover:bg-[#333c4d] border border-[#3d4657] text-[11px] font-semibold text-emerald-300 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Normal</span>
                    </button>
                  </div>

                  <div className="space-y-1 max-h-28 overflow-y-auto elban-scroll">
                    {diagnostics.floor1Alerts.map((al) => (
                      <div
                        key={al.id}
                        className={`px-2 py-1.5 rounded border text-[11px] ${
                          al.severity === 'ALARM'
                            ? 'bg-red-950/45 border-red-500/50 text-red-200'
                            : 'bg-[#202632] border-[#343c4b] text-[#D6D3CB]'
                        }`}
                      >
                        <div className="font-mono-tech text-[10px] font-bold">
                          [{al.ts}] {al.source} · {al.severity}
                        </div>
                        <div>{lang === 'id' ? al.message_id : al.message_en}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
