import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  Check,
  Cpu,
  Eye,
  EyeOff,
  Layers,
  Monitor,
  Palette,
  PhoneCall,
  PowerOff,
  Radio,
  RotateCcw,
  Send,
  Sparkles,
  Terminal,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { MEZZANINE_MODULE_MAP, MEZZANINE_MODULES } from '../data/mezzanineCatalog';
import {
  MezzanineDrawerTab,
  MezzaninePresetId,
  useMezzanineStore,
} from '../store/useMezzanineStore';
import { Language } from '../types/elban';

interface MezzanineCommandHUDProps {
  lang: Language;
  onSelectPreset: (presetId: MezzaninePresetId) => void;
}

const PRESET_BUTTONS: Array<{
  id: MezzaninePresetId;
  label_id: string;
  label_en: string;
}> = [
  { id: 'l1_videotron', label_id: 'Lantai 1 (Videotron)', label_en: 'Floor 1 (Videotron)' },
  { id: 'l2_overview', label_id: 'Lantai 2 [Overview]', label_en: 'Floor 2 [Overview]' },
  { id: 'l2_left_panel', label_id: 'Left Panel', label_en: 'Left Panel' },
  { id: 'l2_center_showcase', label_id: 'Center Showcase', label_en: 'Center Showcase' },
  { id: 'l2_right_diagnostics', label_id: 'Right Diagnostics', label_en: 'Right Diagnostics' },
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
  onSelectPreset,
}) => {
  const {
    camera,
    mezzanine,
    diagnostics,
    graphics,
    drawerOpen,
    activeDrawerTab,
    selectCandidate,
    equipDevice,
    disconnectDevice,
    cycleHologramScale,
    toggle3DLabels,
    toggleFloatingPanels,
    toggleWallTheme,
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

      // Grid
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
    { id: 'inventory', label_id: 'Inventori', label_en: 'Inventory', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'diagnostics', label_id: 'Sinyal', label_en: 'Signal', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'serial', label_id: 'Serial CLI', label_en: 'Serial CLI', icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'supervisor', label_id: 'Supervisor', label_en: 'Supervisor', icon: <Monitor className="w-3.5 h-3.5" /> },
  ];

  const hasActiveAlarm = diagnostics.floor1Alerts.some((a) => a.severity === 'ALARM');

  return (
    <div className="fixed top-20 right-4 z-20 flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)]">
      {/* Compact Floor / Mezzanine POV Switcher & Quick Toggles */}
      <div className="bg-[#323232]/96 border border-[#4A4A4A] rounded-xl shadow-2xl p-2 flex flex-col gap-1.5 max-w-[min(430px,92vw)]">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-3.5 h-3.5 text-[#FFDB00] shrink-0" />
            <span className="font-mono-tech text-[10px] font-bold tracking-wider text-[#FFDB00] truncate">
              {camera.activeFloor === 'L2'
                ? 'LANTAI 2 · MEZANINE COMMAND DECK'
                : 'LANTAI 1 · TERMINAL LEVEL'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(!drawerOpen)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
              drawerOpen
                ? 'bg-[#FFDB00] text-[#242424]'
                : hasActiveAlarm
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-[#262626] text-[#F5F3EE] hover:bg-[#3D3D3D] border border-[#4A4A4A]'
            }`}
          >
            <Wrench className="w-3 h-3" />
            <span>{drawerOpen ? (lang === 'id' ? 'Tutup Konsol' : 'Close Deck') : lang === 'id' ? 'Konsol L2' : 'L2 Console'}</span>
          </button>
        </div>

        {/* Camera Preset Pills (FR-MZ-01) */}
        <div className="flex flex-wrap items-center gap-1">
          {PRESET_BUTTONS.map((btn) => {
            const active = camera.activePreset === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => onSelectPreset(btn.id)}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#FFDB00] text-[#242424] font-bold'
                    : 'bg-[#242424] text-[#D6D3CB] hover:bg-[#3D3D3D] border border-[#454545]'
                }`}
              >
                {lang === 'id' ? btn.label_id : btn.label_en}
              </button>
            );
          })}
        </div>

        {/* Quick 3D Environment Toggles */}
        <div className="flex flex-wrap items-center gap-1 pt-0.5 border-t border-[#454545]">
          <button
            type="button"
            onClick={cycleHologramScale}
            title={lang === 'id' ? 'Siklus skala proyektor hologram (Shortcut: Z)' : 'Cycle hologram scale (Shortcut: Z)'}
            className="px-2 py-1 rounded-md text-[11px] font-mono-tech font-semibold bg-[#242424] hover:bg-[#3D3D3D] text-cyan-300 border border-cyan-500/35 flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span>
              Holo: {mezzanine.hologramScale === 0 ? 'OFF' : `${mezzanine.hologramScale.toFixed(1)}x`} (Z)
            </span>
          </button>

          <button
            type="button"
            onClick={toggle3DLabels}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer border ${
              mezzanine.show3DLabels
                ? 'bg-[#FFDB00]/15 text-[#FFDB00] border-[#FFDB00]/45'
                : 'bg-[#242424] text-[#9E9B93] border-[#454545]'
            }`}
          >
            {mezzanine.show3DLabels ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>Label 3D: {mezzanine.show3DLabels ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={toggleWallTheme}
            className="px-2 py-1 rounded-md text-[11px] font-semibold bg-[#242424] hover:bg-[#3D3D3D] text-pink-300 border border-pink-500/35 flex items-center gap-1 cursor-pointer"
          >
            <Palette className="w-3 h-3" />
            <span>
              Dinding: {graphics.wallTheme === 'cyberpunk' ? 'Cyberpunk' : 'Standar'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleFloatingPanels}
            className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer border ${
              mezzanine.showFloatingPanels
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                : 'bg-[#242424] text-[#9E9B93] border-[#454545]'
            }`}
          >
            HUD 3D: {mezzanine.showFloatingPanels ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Expandable Mezzanine Command Drawer */}
      {drawerOpen && (
        <div className="w-[410px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-14rem)] bg-[#282828]/98 border border-[#4A4A4A] rounded-xl shadow-2xl flex flex-col overflow-hidden text-[#F5F3EE]">
          {/* Drawer Header + Tabs */}
          <div className="bg-[#202020] px-3 py-2.5 border-b border-[#454545] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="font-mono-tech text-[10px] text-cyan-300 truncate">
                MZ-DECK · {equippedMod ? `${equippedMod.code} LINKED` : 'BUS DISCONNECTED'}
              </div>
              <div className="font-charm text-base font-bold text-white truncate">
                <span className="marker-highlight-underline">
                  {lang === 'id' ? 'Stasiun Komando Mezanine' : 'Mezzanine Command Station'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="p-1.5 rounded-lg bg-[#323232] hover:bg-[#3D3D3D] border border-[#4A4A4A] text-[#FFDB00] cursor-pointer shrink-0"
              aria-label="Close drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1 p-1.5 bg-[#242424] border-b border-[#454545] shrink-0">
            {tabs.map((t) => {
              const active = activeDrawerTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveDrawerTab(t.id)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#FFDB00] text-[#242424] font-bold'
                      : 'bg-[#323232] text-[#D6D3CB] hover:bg-[#3D3D3D]'
                  }`}
                >
                  {t.icon}
                  <span className="truncate">{lang === 'id' ? t.label_id : t.label_en}</span>
                </button>
              );
            })}
          </div>

          {/* Drawer Content Body */}
          <div className="p-3 overflow-y-auto elban-scroll space-y-3">
            {/* TAB 1: LEFT PANEL INVENTORY */}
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
                              ? 'bg-[#3A3A3A] border-cyan-400'
                              : 'bg-[#202020] border-[#454545] hover:bg-[#323232]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono-tech">
                          <span style={{ color: mod.accentHex }} className="font-bold">
                            {mod.code}
                          </span>
                          {isEquipped && (
                            <span className="text-[#FFDB00] font-bold">EQUIP</span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-white mt-0.5 line-clamp-2 leading-snug">
                          {lang === 'id' ? mod.name_id : mod.name_en}
                        </div>
                        <div className="text-[10px] font-mono-tech text-[#A8A59E] mt-1 truncate">
                          {mod.voltage}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Module Specs & Equip Action */}
                <div className="rounded-lg bg-[#202020] border border-[#454545] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-xs font-bold text-cyan-300">
                      {candidateMod.code} · {candidateMod.protocol}
                    </span>
                    <span className="text-[10px] font-mono-tech text-[#FFDB00]">
                      {candidateMod.frequencyHz} Hz
                    </span>
                  </div>
                  <p className="text-xs text-[#D6D3CB] leading-relaxed">
                    {lang === 'id' ? candidateMod.summary_id : candidateMod.summary_en}
                  </p>
                  <div className="text-[11px] font-mono-tech text-[#A8A59E]">
                    {candidateMod.connectors.join(' · ')}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => equipDevice(candidateMod.id)}
                      className="flex-1 py-2 px-3 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] text-xs font-bold cursor-pointer transition-colors"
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

            {/* TAB 2: RIGHT PANEL SIGNAL & SCHEMATIC DIAGNOSTICS */}
            {activeDrawerTab === 'diagnostics' && (
              <>
                <div className="flex items-center justify-between text-xs font-mono-tech bg-[#202020] border border-[#454545] px-2.5 py-2 rounded-lg">
                  <span
                    className={
                      diagnostics.connectionState === 'DISCONNECTED'
                        ? 'text-red-400 font-bold'
                        : 'text-emerald-400 font-bold'
                    }
                  >
                    {diagnostics.connectionState}
                  </span>
                  <span className="text-cyan-300">
                    V = {diagnostics.voltageReading.toFixed(2)} V
                  </span>
                  <span className="text-[#FFDB00]">
                    F = {diagnostics.waveformFrequencyHz} Hz
                  </span>
                </div>

                <div className="rounded-lg overflow-hidden border border-[#454545] bg-[#090d16]">
                  <canvas
                    ref={scopeCanvasRef}
                    width={360}
                    height={136}
                    className="w-full h-[136px] block"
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
                          className="px-2 py-1.5 rounded bg-[#202020] border border-[#454545] text-[11px] font-mono-tech text-cyan-200 flex items-center gap-1.5"
                        >
                          <span className="text-[#FFDB00] font-bold">{i + 1}.</span>
                          <span className="truncate">{blk}</span>
                        </div>
                      )
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => equipDevice(candidateMod.id)}
                    className="flex-1 py-2 px-3 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] text-xs font-bold cursor-pointer"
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

            {/* TAB 3: MZ-EQ-03 SERIAL CLI & MZ-EQ-01 ACTUATOR */}
            {activeDrawerTab === 'serial' && (
              <>
                <div className="flex items-center justify-between gap-2 bg-[#202020] border border-[#454545] rounded-lg px-2.5 py-2">
                  <div>
                    <div className="font-mono-tech text-[10px] text-pink-300 font-bold">
                      MZ-EQ-01 · ACTUATOR & LIMIT SW1
                    </div>
                    <div className="text-xs font-semibold text-white">
                      {diagnostics.actuatorActive
                        ? lang === 'id'
                          ? 'Aktuator Aktif (Limit Switch Tertutup)'
                          : 'Actuator Engaged (Limit SW1 Closed)'
                        : lang === 'id'
                          ? 'Posisi Siaga (Home)'
                          : 'Standby Position (Home)'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleActuator()}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      diagnostics.actuatorActive
                        ? 'bg-pink-600 text-white'
                        : 'bg-[#323232] text-[#F5F3EE] hover:bg-[#3D3D3D] border border-[#4A4A4A]'
                    }`}
                  >
                    {diagnostics.actuatorActive ? 'Retract' : 'Engage'}
                  </button>
                </div>

                {/* Firmware IDE Verify & Upload */}
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-mono-tech text-[11px] text-emerald-400 font-bold">
                    FW: {diagnostics.firmwareVersion}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={verifyScript}
                      className="px-2.5 py-1 rounded bg-[#202020] hover:bg-[#3D3D3D] border border-cyan-500/45 text-cyan-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Verify</span>
                    </button>
                    <button
                      type="button"
                      onClick={uploadFirmware}
                      className="px-2.5 py-1 rounded bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload</span>
                    </button>
                  </div>
                </div>

                {/* Terminal Log Output */}
                <div className="bg-[#090d16] border border-[#454545] rounded-lg p-2.5 h-40 overflow-y-auto elban-scroll font-mono-tech text-[11px] space-y-1">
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

                {/* Quick Command Presets */}
                <div className="flex flex-wrap gap-1">
                  {['help', 'relay 1 on', 'relay 1 off', 'adc 0 3.8', 'status', 'clear'].map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => runSerialCommand(cmd)}
                      className="px-2 py-0.5 rounded bg-[#202020] hover:bg-[#3D3D3D] border border-[#454545] font-mono-tech text-[10px] text-cyan-200 cursor-pointer"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>

                {/* CLI Prompt Input */}
                <form onSubmit={handleSendCli} className="flex items-center gap-1.5">
                  <div className="flex-1 flex items-center bg-[#181818] border border-[#4A4A4A] rounded-lg px-2.5 py-1.5">
                    <span className="font-mono-tech text-xs text-[#FFDB00] mr-1.5 shrink-0">
                      SERIAL &gt;
                    </span>
                    <input
                      type="text"
                      value={cliInput}
                      onChange={(e) => setCliInput(e.target.value)}
                      placeholder="relay 1 on"
                      className="w-full bg-transparent text-xs font-mono-tech text-white outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="p-2 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] cursor-pointer shrink-0"
                    aria-label="Send serial command"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </>
            )}

            {/* TAB 4: MZ-EQ-02 PA/IP-PBX & MZ-EQ-04 VMS/FIDS/FLOOR-1 SYNC */}
            {activeDrawerTab === 'supervisor' && (
              <>
                {/* MZ-EQ-02 PA & IP-PBX */}
                <div className="rounded-lg bg-[#202020] border border-[#454545] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech text-[11px] font-bold text-amber-300 flex items-center gap-1">
                      <Radio className="w-3.5 h-3.5" />
                      MZ-EQ-02 · PA & IP-PBX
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
                              ? 'bg-amber-400 text-[#242424]'
                              : 'bg-[#2C2C2C] text-[#BDBAB2] hover:bg-[#3D3D3D]'
                          }`}
                        >
                          {z}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* MZ-EQ-04 VMS / Floor 1 Sync Simulator (FR-MZ-06) */}
                <div className="rounded-lg bg-[#202020] border border-[#454545] p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tech text-[11px] font-bold text-cyan-300 flex items-center gap-1">
                      <Cpu className="w-3.5 h-3.5" />
                      MZ-EQ-04 · SINKRONISASI L1 ↔ L2
                    </span>
                    <span className="font-mono-tech text-[10px] text-emerald-400">
                      VLAN {diagnostics.ciscoVlanHealthPct.toFixed(1)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        triggerFloor1Alert(
                          'WTMD',
                          'ALARM',
                          'SCP Zona 2: Deteksi Logam Tinggi pada Gate WTMD',
                          'SCP Zone 2: High Metal Trigger at WTMD Gate'
                        )
                      }
                      className="px-2 py-1.5 rounded bg-red-950/60 hover:bg-red-900/70 border border-red-500/45 text-[11px] font-semibold text-red-200 flex items-center gap-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>Trigger WTMD</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        triggerFloor1Alert(
                          'MCFA',
                          'ALARM',
                          'Area Terbatas: Loop SLC Fire Alarm Notifier Aktif',
                          'Restricted Area: MCFA Notifier Fire Loop Trigger'
                        )
                      }
                      className="px-2 py-1.5 rounded bg-red-950/60 hover:bg-red-900/70 border border-red-500/45 text-[11px] font-semibold text-red-200 flex items-center gap-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>Trigger MCFA</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        triggerFloor1Alert(
                          'CISCO',
                          'ALARM',
                          'Ruang Server: Port Gi1/0/24 VLAN 20 Link Down',
                          'Server Room: Port Gi1/0/24 VLAN 20 Link Down'
                        )
                      }
                      className="px-2 py-1.5 rounded bg-amber-950/60 hover:bg-amber-900/70 border border-amber-500/45 text-[11px] font-semibold text-amber-200 flex items-center gap-1 cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>Switch Down</span>
                    </button>

                    <button
                      type="button"
                      onClick={clearFloor1Alerts}
                      className="px-2 py-1.5 rounded bg-[#323232] hover:bg-[#3D3D3D] border border-[#4A4A4A] text-[11px] font-semibold text-emerald-300 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Normal</span>
                    </button>
                  </div>

                  {/* Active Alert Feed */}
                  <div className="space-y-1 max-h-28 overflow-y-auto elban-scroll">
                    {diagnostics.floor1Alerts.map((al) => (
                      <div
                        key={al.id}
                        className={`px-2 py-1.5 rounded border text-[11px] ${
                          al.severity === 'ALARM'
                            ? 'bg-red-950/45 border-red-500/50 text-red-200'
                            : 'bg-[#282828] border-[#454545] text-[#D6D3CB]'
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
