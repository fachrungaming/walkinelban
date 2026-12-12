import {
  AirportRegionCorridor,
  createLayoutWindows,
  INDONESIA_AIRPORTS,
  INDONESIA_ISLAND_POLYGONS,
  INDONESIA_PIONEER_DOTS,
  INDONESIA_PROVINCE_LINES,
  MILESTONE_CAMERAS,
  MilestoneCameraFeed,
  MilestoneFilter,
  MilestoneRenderContext,
  WindowsAppId,
  WindowsDesktopState,
} from '../types/windowsVideotron';

export const VIDEOTRON_CANVAS_W = 2048;
export const VIDEOTRON_CANVAS_H = 1024;
const CANVAS_W = VIDEOTRON_CANVAS_W;
const CANVAS_H = VIDEOTRON_CANVAS_H;
const TASKBAR_H = 66;
const WORKSPACE_H = CANVAS_H - TASKBAR_H;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function drawMilestoneCameraPov(
  ctx: CanvasRenderingContext2D,
  cam: MilestoneCameraFeed,
  x: number,
  y: number,
  w: number,
  h: number,
  elapsedSec: number,
  renderCtx?: MilestoneRenderContext
): void {
  const isNight = renderCtx?.isNight ?? false;
  const activeLayer = renderCtx?.activeLayer ?? 'ALL';
  const pasActive = renderCtx?.pasActive ?? false;
  const isSynced3D = renderCtx?.active3DCamId === cam.id;
  const ptzZoom = Math.max(1, Math.min(2.5, renderCtx?.ptzZoom ?? 1));
  const ptzPanX = renderCtx?.ptzPanX ?? 0;
  const ptzPanY = renderCtx?.ptzPanY ?? 0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Apply simulated PTZ pan & zoom transform inside viewport
  ctx.save();
  if (ptzZoom > 1.01 || Math.abs(ptzPanX) > 0.001 || Math.abs(ptzPanY) > 0.001) {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    ctx.translate(cx - ptzPanX * w * ptzZoom, cy - ptzPanY * h * ptzZoom);
    ctx.scale(ptzZoom, ptzZoom);
    ctx.translate(-cx, -cy);
  }

  // Render distinct POV scene per camera variant (syncing with Day/Night mode)
  if (cam.sceneVariant === 'ext-facade') {
    // View looking OUTWARD (+Z) from Exterior Gate West toward Arrival Plaza, Palms, Zebra Crossing & Drop-off Road
    const sky = ctx.createLinearGradient(x, y, x, y + h * 0.42);
    sky.addColorStop(0, isNight ? '#040a18' : '#38bdf8');
    sky.addColorStop(1, isNight ? '#112240' : '#bae6fd');
    ctx.fillStyle = sky;
    ctx.fillRect(x, y, w, h * 0.42);

    if (isNight) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(x + w * 0.82, y + h * 0.2, Math.max(4, h * 0.042), 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant tropical lawn horizon
    ctx.fillStyle = isNight ? '#1e2e24' : '#647a67';
    ctx.fillRect(x, y + h * 0.42, w, h * 0.14);

    // Drop-off Asphalt Roadway + dashed lane markings
    ctx.fillStyle = isNight ? '#1e293b' : '#334155';
    ctx.fillRect(x, y + h * 0.52, w, h * 0.22);
    ctx.fillStyle = '#f8fafc';
    for (let sx = 0.08; sx < 0.92; sx += 0.16) {
      if (sx > 0.42 && sx < 0.62) continue;
      ctx.fillRect(x + w * sx, y + h * 0.62, w * 0.07, 2.5);
    }

    // Granite Arrival Forecourt Plaza in foreground
    ctx.fillStyle = isNight ? '#334155' : '#cbd5e1';
    ctx.fillRect(x, y + h * 0.74, w, h * 0.26);

    // Kerbstone & Pedestrian Zebra Crosswalk aligned toward Entrance Gate
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(x, y + h * 0.72, w, 3);
    ctx.fillStyle = '#f8fafc';
    for (let zx = -2; zx <= 2; zx++) {
      ctx.fillRect(x + w * (0.52 + zx * 0.025), y + h * 0.54, w * 0.015, h * 0.18);
    }

    // Flanking Tropical Palm Planter Islands (left & right plaza)
    [0.24, 0.8].forEach((px) => {
      ctx.fillStyle = '#6b5344';
      ctx.fillRect(x + w * px - 2, y + h * 0.46, 4, h * 0.28);
      ctx.fillStyle = isNight ? '#214d29' : '#3f7d47';
      ctx.beginPath();
      ctx.ellipse(x + w * px, y + h * 0.46, w * 0.06, h * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isNight ? '#475569' : '#c2b29b';
      ctx.fillRect(x + w * px - w * 0.03, y + h * 0.73, w * 0.06, h * 0.06);
    });

    // Moving airport shuttle along drop-off roadway
    const carX = x + (((elapsedSec * 0.14) % 1) * w * 0.8 + w * 0.1);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(carX, y + h * 0.56, w * 0.09, h * 0.06);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(carX + w * 0.08, y + h * 0.575, w * 0.015, h * 0.025);
  } else if (cam.sceneVariant === 'ext-perimeter') {
    const sky = ctx.createLinearGradient(x, y, x, y + h * 0.55);
    sky.addColorStop(0, isNight ? '#040b16' : '#60a5fa');
    sky.addColorStop(1, isNight ? '#0c2038' : '#bfdbfe');
    ctx.fillStyle = sky;
    ctx.fillRect(x, y, w, h * 0.55);

    ctx.fillStyle = isNight ? '#0f172a' : '#334155';
    ctx.fillRect(x, y + h * 0.55, w, h * 0.45);

    // Airside security fence grid
    ctx.strokeStyle = isNight ? '#475569' : '#64748b';
    ctx.lineWidth = 1;
    for (let gx = x; gx < x + w; gx += w * 0.08) {
      ctx.beginPath();
      ctx.moveTo(gx, y + h * 0.36);
      ctx.lineTo(gx, y + h * 0.65);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.38);
    ctx.lineTo(x + w, y + h * 0.38);
    ctx.moveTo(x, y + h * 0.62);
    ctx.lineTo(x + w, y + h * 0.62);
    ctx.stroke();

    // PIDS Radar sweep overlay
    const rx = x + w * 0.74;
    const ry = y + h * 0.58;
    const rr = Math.min(w, h) * 0.24;
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx, ry, rr * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    const ang = elapsedSec * 1.8;
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + Math.cos(ang) * rr, ry + Math.sin(ang) * rr);
    ctx.stroke();
    ctx.fillStyle = '#34d399';
    ctx.beginPath();
    ctx.arc(rx + rr * 0.42, ry - rr * 0.28, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (cam.sceneVariant === 'l1-baggage-concourse') {
    ctx.fillStyle = isNight ? '#0b1322' : '#1e293b';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = isNight ? '#243144' : '#475569';
    ctx.fillRect(x, y + h * 0.56, w, h * 0.44);

    // Oval Baggage Carousel + moving luggage + BIDS monitor
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = Math.max(5, h * 0.06);
    ctx.beginPath();
    ctx.ellipse(x + w * 0.36, y + h * 0.74, w * 0.22, h * 0.11, 0, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const ba = elapsedSec * 0.9 + (i * Math.PI * 2) / 3;
      const bx = x + w * 0.36 + Math.cos(ba) * w * 0.22;
      const by = y + h * 0.74 + Math.sin(ba) * h * 0.11;
      ctx.fillStyle = i === 0 ? '#1d4ed8' : i === 1 ? '#d97706' : '#0f766e';
      ctx.fillRect(bx - 7, by - 5, 14, 10);
    }

    // Overhead BIDS screen
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(x + w * 0.24, y + h * 0.36, w * 0.24, h * 0.14);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x + w * 0.26, y + h * 0.39, w * 0.2, 4);

    // Concourse FIDS gantry
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + w * 0.62, y + h * 0.3, w * 0.28, h * 0.22);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x + w * 0.64, y + h * 0.33, w * 0.24, 4);
  } else if (cam.sceneVariant === 'l1-scp-elban') {
    ctx.fillStyle = isNight ? '#0e1726' : '#1f2937';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = isNight ? '#283548' : '#475569';
    ctx.fillRect(x, y + h * 0.54, w, h * 0.46);

    // SCP X-Ray Tunnel + moving belt + WTMD Gate
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(x + w * 0.18, y + h * 0.56, w * 0.44, h * 0.22);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + w * 0.31, y + h * 0.5, w * 0.18, h * 0.28);
    const bagOffset = (elapsedSec * 0.18) % 0.36;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(x + w * (0.2 + bagOffset), y + h * 0.52, w * 0.055, h * 0.065);

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(2, w * 0.014);
    ctx.strokeRect(x + w * 0.72, y + h * 0.42, w * 0.14, h * 0.34);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(x + w * 0.74, y + h * 0.44, w * 0.1, 3);
  } else if (cam.sceneVariant === 'l1-server-panel') {
    ctx.fillStyle = isNight ? '#09101d' : '#111827';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, y + h * 0.62, w, h * 0.38);

    // 4x 42U Server & BOSCH PAS Racks with live blinking telemetry LEDs
    for (let r = 0; r < 4; r++) {
      const rx = x + w * (0.14 + r * 0.19);
      ctx.fillStyle = '#0b1120';
      ctx.fillRect(rx, y + h * 0.28, w * 0.14, h * 0.5);
      ctx.strokeStyle = r === 3 ? '#f59e0b' : '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(rx, y + h * 0.28, w * 0.14, h * 0.5);
      for (let u = 0; u < 6; u++) {
        const blink = Math.sin(elapsedSec * 4.5 + r * 2.1 + u) > 0;
        ctx.fillStyle = blink ? '#10b981' : '#38bdf8';
        ctx.fillRect(rx + w * 0.02, y + h * (0.33 + u * 0.065), w * 0.04, 3);
      }
    }
  } else if (cam.sceneVariant === 'l2-mezanin-console') {
    ctx.fillStyle = isNight ? '#0a1220' : '#1b263b';
    ctx.fillRect(x, y, w, h);
    // Mezzanine deck floor & glass railing
    ctx.fillStyle = isNight ? '#2b3648' : '#4b5563';
    ctx.fillRect(x, y + h * 0.58, w, h * 0.42);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.05, y + h * 0.52);
    ctx.lineTo(x + w * 0.95, y + h * 0.52);
    ctx.stroke();

    // 3-Segment Command Console + 3x ASUS TUF Gaming A15 + 3x Gaming Chairs
    ctx.fillStyle = '#111827';
    ctx.fillRect(x + w * 0.22, y + h * 0.56, w * 0.56, h * 0.12);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x + w * 0.22, y + h * 0.56, w * 0.56, 3);

    [0.3, 0.5, 0.7].forEach((lx) => {
      // Laptop screen
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(x + w * (lx - 0.05), y + h * 0.46, w * 0.1, h * 0.09);
      // Gaming chair backrest
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(x + w * (lx - 0.035), y + h * 0.62, w * 0.07, h * 0.18);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x + w * (lx - 0.015), y + h * 0.64, w * 0.03, h * 0.06);
    });
  } else if (cam.sceneVariant === 'l2-mezanin-wings') {
    ctx.fillStyle = isNight ? '#08101c' : '#1a2538';
    ctx.fillRect(x, y, w, h);
    // Lower L1 atrium view visible through U-Mezzanine opening
    ctx.fillStyle = isNight ? '#1e293b' : '#334155';
    ctx.fillRect(x + w * 0.22, y + h * 0.64, w * 0.56, h * 0.36);

    // U-shaped Left, Center, Right Mezzanine wings with cyan LED edge & glass railing
    ctx.fillStyle = isNight ? '#334155' : '#64748b';
    ctx.fillRect(x + w * 0.04, y + h * 0.44, w * 0.2, h * 0.44);
    ctx.fillRect(x + w * 0.76, y + h * 0.44, w * 0.2, h * 0.44);
    ctx.fillRect(x + w * 0.04, y + h * 0.44, w * 0.92, h * 0.15);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + w * 0.24, y + h * 0.44, w * 0.52, h * 0.44);
  } else {
    // l2-videotron-wall: Overhead view from front wall [0, 11.45, 16.85] over Console & Gaming Chairs toward Curved Slim LED Videotron
    ctx.fillStyle = isNight ? '#060c18' : '#111827';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, y + h * 0.68, w, h * 0.32);

    // Curved Slim LED Wall with glowing cyan frame + 3-window Windows 11 layout preview
    const vx = x + w * 0.18;
    const vy = y + h * 0.22;
    const vw = w * 0.64;
    const vh = h * 0.36;
    ctx.fillStyle = '#071630';
    drawRoundedRect(ctx, vx, vy, vw, vh, 8);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Mini Windows 11 panes inside Videotron feed
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(vx + vw * 0.04, vy + vh * 0.1, vw * 0.44, vh * 0.76);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(vx + vw * 0.52, vy + vh * 0.1, vw * 0.44, vh * 0.35);
    ctx.fillStyle = '#10b981';
    ctx.fillRect(vx + vw * 0.52, vy + vh * 0.5, vw * 0.44, vh * 0.36);

    // Mezzanine glass railing
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.06, y + h * 0.66);
    ctx.lineTo(x + w * 0.94, y + h * 0.66);
    ctx.stroke();

    // Foreground 3-Segment Command Console + 3 Gaming Chair backs seen from behind
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + w * 0.24, y + h * 0.73, w * 0.52, h * 0.1);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x + w * 0.24, y + h * 0.73, w * 0.52, 2);
    [0.34, 0.5, 0.66].forEach((cx) => {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(x + w * (cx - 0.03), y + h * 0.78, w * 0.06, h * 0.16);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x + w * (cx - 0.015), y + h * 0.8, w * 0.03, h * 0.04);
    });
  }

  // Optional PAS broadcast acoustic indicator inside indoor feeds
  if (pasActive && cam.locationType !== 'OUTDOOR') {
    const pulse = (elapsedSec * 1.4) % 1;
    ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - pulse) * 0.85})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + w - 28, y + 48, 8 + pulse * 14, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore(); // End PTZ pan/zoom clip transform

  // Synced-3D border highlight if this camera POV is currently active in the 3D scene
  if (isSynced3D) {
    ctx.strokeStyle = '#FFDB00';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  }

  // Camera HUD Header Strip inside POV tile
  ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
  ctx.fillRect(x, y, w, 28);

  const badgeCol =
    cam.locationType === 'OUTDOOR'
      ? '#f59e0b'
      : cam.locationType === 'INDOOR_L2'
        ? '#a78bfa'
        : '#38bdf8';
  const badgeText =
    cam.locationType === 'OUTDOOR'
      ? 'LUAR GD.'
      : cam.locationType === 'INDOOR_L2'
        ? 'L2 MEZANIN'
        : 'LT. 1';
  const badgeW = cam.locationType === 'INDOOR_L2' ? 76 : 62;

  ctx.fillStyle = badgeCol;
  drawRoundedRect(ctx, x + 7, y + 5, badgeW, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, x + 7 + badgeW * 0.5, y + 14);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 11px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${cam.code} · ${cam.name_id}`, x + 13 + badgeW, y + 14, Math.max(40, w - badgeW - 76));

  // Always-On ACTIVE · LIVE REC indicator
  ctx.fillStyle = Math.floor(elapsedSec * 2) % 2 === 0 ? '#10b981' : '#34d399';
  ctx.beginPath();
  ctx.arc(x + w - 42, y + 14, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('LIVE', x + w - 10, y + 14);

  // Active Day/Night & Lapisan 3D badge row (FR-CAM-05)
  const tagText = `${isNight ? 'MALAM' : 'SIANG'}${activeLayer !== 'ALL' ? ` · ${activeLayer}` : ''}${
    ptzZoom > 1.05 ? ` · ${ptzZoom.toFixed(1)}x` : ''
  }`;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  drawRoundedRect(ctx, x + 7, y + 32, Math.min(w - 14, tagText.length * 6.5 + 14), 16, 4);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 9.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(tagText, x + 14, y + 40);

  // Bottom active telemetry footer with live running timestamp
  ctx.fillStyle = 'rgba(2, 6, 23, 0.76)';
  ctx.fillRect(x, y + h - 20, w, 20);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 9.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${cam.zoneLabel} · ${cam.resolution} @ ${cam.fps}fps`, x + 8, y + h - 10, w - 76);

  const nowStr = new Date().toLocaleTimeString('id-ID', { hour12: false });
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'right';
  ctx.fillText(nowStr, x + w - 8, y + h - 10);

  ctx.restore();
}

export class WindowsVideotronRenderer {
  public readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private lastRenderFingerprint = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_W;
    this.canvas.height = CANVAS_H;
    this.ctx = this.canvas.getContext('2d')!;
  }

  private computeFingerprint(
    state: WindowsDesktopState,
    elapsedSec: number,
    renderCtx?: MilestoneRenderContext
  ): string {
    const halfSec = Math.floor(elapsedSec * 2);
    const wStr = (['chrome', 'milestone', 'map'] as WindowsAppId[])
      .map((id) => {
        const r = state.windows[id];
        return `${r.open ? 1 : 0}${r.minimized ? 1 : 0}${r.maximized ? 1 : 0}:${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)},${r.zIndex}`;
      })
      .join('|');
    return [
      halfSec,
      state.activeApp,
      state.layoutPreset,
      state.hdmiConnected ? 1 : 0,
      state.chromeTab,
      state.chromeQuery,
      state.milestoneFilter,
      state.milestoneSoloCamId ?? '',
      state.milestoneZoom.toFixed(2),
      state.milestonePanX,
      state.milestonePanY,
      state.mapZoom.toFixed(2),
      state.mapPanX,
      state.mapPanY,
      state.mapCategoryFilter,
      state.mapRegionFilter,
      state.selectedAirportIata,
      renderCtx?.isNight ? 1 : 0,
      renderCtx?.activeLayer ?? 'ALL',
      renderCtx?.pasActive ? 1 : 0,
      renderCtx?.switchesOnCount ?? 5,
      renderCtx?.active3DCamId ?? '',
      wStr,
    ].join(';');
  }

  public renderIfDirty(
    state: WindowsDesktopState,
    elapsedSec: number,
    now: Date,
    renderCtx?: MilestoneRenderContext
  ): boolean {
    const fp = this.computeFingerprint(state, elapsedSec, renderCtx);
    if (fp === this.lastRenderFingerprint) return false;
    this.lastRenderFingerprint = fp;
    this.render(state, elapsedSec, now, renderCtx);
    return true;
  }

  public render(
    state: WindowsDesktopState,
    elapsedSec: number,
    now: Date,
    renderCtx?: MilestoneRenderContext
  ): void {
    this.lastRenderFingerprint = this.computeFingerprint(state, elapsedSec, renderCtx);
    const ctx = this.ctx;
    const isNight = renderCtx?.isNight ?? false;

    // 1. Windows 11 Bloom Wallpaper Backdrop (subtly modulated between Day and Night contrast)
    const bgGrad = ctx.createLinearGradient(0, 0, CANVAS_W, WORKSPACE_H);
    bgGrad.addColorStop(0, isNight ? '#040d1f' : '#071630');
    bgGrad.addColorStop(0.5, isNight ? '#081b38' : '#0b254a');
    bgGrad.addColorStop(1, isNight ? '#040c1a' : '#061429');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CANVAS_W, WORKSPACE_H);

    // Subtle Windows Bloom Glow Circles
    const rad1 = ctx.createRadialGradient(CANVAS_W * 0.48, WORKSPACE_H * 0.45, 40, CANVAS_W * 0.48, WORKSPACE_H * 0.45, 680);
    rad1.addColorStop(0, isNight ? 'rgba(56, 189, 248, 0.28)' : 'rgba(56, 189, 248, 0.34)');
    rad1.addColorStop(0.55, 'rgba(37, 99, 235, 0.18)');
    rad1.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = rad1;
    ctx.fillRect(0, 0, CANVAS_W, WORKSPACE_H);

    // Subtle top-left Windows Desktop host indicator
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = '600 15px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const switchesTxt = `${renderCtx?.switchesOnCount ?? 5}/5 SAKLAR ON`;
    const modeTxt = isNight ? 'MODE MALAM' : 'MODE SIANG';
    ctx.fillText(
      `WINDOWS 11 PRO · DISPLAY 2 (LAPTOP MEZANIN) · ${switchesTxt} · ${modeTxt}`,
      22,
      8
    );

    // 2. Render Visible Application Windows sorted by zIndex
    const appOrder: WindowsAppId[] = (['chrome', 'milestone', 'map'] as WindowsAppId[])
      .filter((id) => state.windows[id].open && !state.windows[id].minimized)
      .sort((a, b) => state.windows[a].zIndex - state.windows[b].zIndex);

    for (const appId of appOrder) {
      const rect = state.windows[appId];
      const wx = rect.maximized ? 12 : (rect.x / 100) * CANVAS_W;
      const wy = rect.maximized ? 10 : (rect.y / 100) * WORKSPACE_H;
      const ww = rect.maximized ? CANVAS_W - 24 : (rect.w / 100) * CANVAS_W;
      const wh = rect.maximized ? WORKSPACE_H - 20 : (rect.h / 100) * WORKSPACE_H;
      const isActive = state.activeApp === appId;

      this.drawWindowFrame(appId, wx, wy, ww, wh, isActive, state, elapsedSec, renderCtx);
    }

    // 3. Windows 11 Taskbar at Bottom
    this.drawTaskbar(state, now);
  }

  private drawWindowFrame(
    appId: WindowsAppId,
    x: number,
    y: number,
    w: number,
    h: number,
    isActive: boolean,
    state: WindowsDesktopState,
    elapsedSec: number,
    renderCtx?: MilestoneRenderContext
  ): void {
    const ctx = this.ctx;
    const titleH = 44;

    ctx.save();
    // Drop shadow & rounded window shell
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#0f172a';
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Active focus border
    ctx.strokeStyle = isActive ? '#38bdf8' : '#334155';
    ctx.lineWidth = isActive ? 3 : 2;
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.stroke();

    // Clip inner window area
    drawRoundedRect(ctx, x, y, w, h, 12);
    ctx.clip();

    // Title Bar
    ctx.fillStyle = isActive ? '#1e293b' : '#162032';
    ctx.fillRect(x, y, w, titleH);
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, y + titleH - 1, w, 1);

    const titles: Record<WindowsAppId, string> = {
      chrome:
        state.chromeTab === 'google'
          ? state.chromeQuery
            ? `${state.chromeQuery} - Penelusuran Google — Google Chrome`
            : 'Google — Google Chrome'
          : 'Google Chrome — Portal Operasional Bandara ELBAN UPG',
      milestone: 'Milestone XProtect Smart Client — Live POV Luar & Dalam Gedung',
      map: 'Peta Bandara Indonesia — Sebaran Titik Bandara Nusantara',
    };
    const dotColors: Record<WindowsAppId, string> = {
      chrome: '#facc15',
      milestone: '#38bdf8',
      map: '#34d399',
    };

    ctx.fillStyle = dotColors[appId];
    ctx.beginPath();
    ctx.arc(x + 22, y + titleH * 0.5, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(titles[appId], x + 38, y + titleH * 0.5, w - 165);

    // Windows caption buttons (- □ ×)
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 18px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('—', x + w - 102, y + titleH * 0.5);
    ctx.fillText('□', x + w - 64, y + titleH * 0.5);
    ctx.fillStyle = '#f87171';
    ctx.fillText('×', x + w - 26, y + titleH * 0.5);

    // Content area
    const cx = x;
    const cy = y + titleH;
    const cw = w;
    const ch = h - titleH;

    if (appId === 'chrome') {
      this.drawChromeApp(cx, cy, cw, ch, state, renderCtx);
    } else if (appId === 'milestone') {
      this.drawMilestoneApp(cx, cy, cw, ch, state, elapsedSec, renderCtx);
    } else {
      this.drawIndonesiaMapApp(cx, cy, cw, ch, state, elapsedSec);
    }

    ctx.restore();
  }

  private drawChromeApp(
    x: number,
    y: number,
    w: number,
    h: number,
    state: WindowsDesktopState,
    renderCtx?: MilestoneRenderContext
  ): void {
    const ctx = this.ctx;
    // 1. Chrome Tab Strip
    ctx.fillStyle = '#202124';
    ctx.fillRect(x, y, w, 40);
    const tabs: Array<{ id: WindowsDesktopState['chromeTab']; label: string }> = [
      { id: 'google', label: state.chromeQuery ? `${state.chromeQuery} - Google` : 'Google' },
      { id: 'portal', label: 'Portal ELBAN UPG' },
      { id: 'telemetry', label: 'Status Lantai 1' },
      { id: 'sop', label: 'SOP Pengawasan' },
    ];
    const tabW = Math.min(185, (w - 58) / tabs.length);
    tabs.forEach((tb, idx) => {
      const tx = x + 10 + idx * (tabW + 4);
      const isSel = state.chromeTab === tb.id;
      ctx.fillStyle = isSel ? '#35363a' : '#28292d';
      drawRoundedRect(ctx, tx, y + 6, tabW, 34, 8);
      ctx.fill();

      if (tb.id === 'google') {
        // Multi-color Google 'G' dot badge
        ctx.fillStyle = '#4285f4';
        ctx.beginPath();
        ctx.arc(tx + 14, y + 23, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 9px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('G', tx + 14, y + 23.5);
      }

      ctx.fillStyle = isSel ? '#ffffff' : '#9aa0a6';
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(tb.label, tx + (tb.id === 'google' ? 25 : 10), y + 23, tabW - 30);
    });

    // '+' New Tab indicator
    ctx.fillStyle = '#9aa0a6';
    ctx.font = '700 18px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('+', x + 16 + tabs.length * (tabW + 4), y + 23);

    // 2. Chrome Navigation + Omnibox Address Bar
    ctx.fillStyle = '#35363a';
    ctx.fillRect(x, y + 40, w, 42);
    ctx.fillStyle = '#9aa0a6';
    ctx.font = '700 15px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('←  →  ↻', x + 14, y + 61);

    const omniX = x + 92;
    const omniW = Math.max(120, w - 112);
    ctx.fillStyle = '#202124';
    drawRoundedRect(ctx, omniX, y + 47, omniW, 28, 14);
    ctx.fill();

    const activeUrl =
      state.chromeTab === 'google'
        ? state.chromeQuery
          ? `https://www.google.com/search?q=${encodeURIComponent(state.chromeQuery)}`
          : state.chromeUrl || 'https://www.google.com/'
        : state.chromeTab === 'portal'
          ? 'https://elban.upg-airport.internal/portal'
          : state.chromeTab === 'telemetry'
            ? 'https://elban.upg-airport.internal/lantai-1/telemetry'
            : 'https://elban.upg-airport.internal/sop-mezanin';

    ctx.fillStyle = state.chromeTab === 'google' ? '#e8eaed' : '#38bdf8';
    ctx.font = '500 13px "IBM Plex Mono", monospace';
    ctx.fillText(activeUrl, omniX + 16, y + 61, omniW - 32);

    // 3. Slim Bookmarks Strip
    ctx.fillStyle = '#2b2d31';
    ctx.fillRect(x, y + 82, w, 26);
    ctx.fillStyle = '#bdc1c6';
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('★ Google (google.com)   ·   Bandara Indonesia   ·   Portal ELBAN UPG   ·   Status Lantai 1', x + 14, y + 95, w - 28);

    // 4. Web Viewport Body
    const bodyTop = y + 108;
    const bodyH = Math.max(40, h - 108);

    if (state.chromeTab === 'google') {
      // Authentic clean Google Search page surface (matching real https://www.google.com/)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, bodyTop, w, bodyH);

      if (state.chromeQuery.trim()) {
        // Google SERP (Search Results Page) header + result cards
        ctx.fillStyle = '#f8f9fa';
        ctx.fillRect(x, bodyTop, w, 66);
        ctx.fillStyle = '#e0e0e0';
        ctx.fillRect(x, bodyTop + 65, w, 1);

        // Mini Google wordmark
        const letters = [
          { ch: 'G', col: '#4285f4' },
          { ch: 'o', col: '#ea4335' },
          { ch: 'o', col: '#fbbc05' },
          { ch: 'g', col: '#4285f4' },
          { ch: 'l', col: '#34a853' },
          { ch: 'e', col: '#ea4335' },
        ];
        ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        let lx = x + 18;
        for (const lt of letters) {
          ctx.fillStyle = lt.col;
          ctx.fillText(lt.ch, lx, bodyTop + 26);
          lx += ctx.measureText(lt.ch).width + 0.5;
        }

        // Pill search bar with active query
        ctx.fillStyle = '#ffffff';
        drawRoundedRect(ctx, x + 118, bodyTop + 10, Math.max(140, w - 140), 32, 16);
        ctx.fill();
        ctx.strokeStyle = '#dadce0';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#202124';
        ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(state.chromeQuery, x + 134, bodyTop + 26, Math.max(100, w - 180));

        ctx.fillStyle = '#1a73e8';
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Semua     Gambar     Berita     Maps     Video', x + 124, bodyTop + 53);

        // Preview search results for current query
        const resItems = [
          {
            url: `https://www.google.com/search?q=${encodeURIComponent(state.chromeQuery)}`,
            title: `${state.chromeQuery} — Penelusuran Google Terhubung`,
            desc: 'Hasil penelusuran web langsung melalui Google Chrome pada Workstation Mezanin U.',
          },
          {
            url: 'https://airport.id › bandara-sultan-hasanuddin',
            title: 'Sistem Elektronika Bandara (ELBAN) & Navigasi Terpadu',
            desc: 'Informasi operasional FIDS, BIDS, PAS, X-Ray SCP, CCTV & PIDS terintegrasi.',
          },
        ];
        resItems.forEach((item, idx) => {
          const ry = bodyTop + 86 + idx * 78;
          if (ry + 62 > y + h) return;
          ctx.fillStyle = '#202124';
          ctx.font = '500 11px "IBM Plex Mono", monospace';
          ctx.fillText(item.url, x + 24, ry, w - 48);
          ctx.fillStyle = '#1a0dab';
          ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(item.title, x + 24, ry + 20, w - 48);
          ctx.fillStyle = '#4d5156';
          ctx.font = '400 13px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(item.desc, x + 24, ry + 41, w - 48);
        });
      } else {
        // Authentic Google.com Homepage (centered Google logo + search bar + buttons)
        const midX = x + w * 0.5;
        const midY = bodyTop + bodyH * 0.44;
        const letters = [
          { ch: 'G', col: '#4285f4' },
          { ch: 'o', col: '#ea4335' },
          { ch: 'o', col: '#fbbc05' },
          { ch: 'g', col: '#4285f4' },
          { ch: 'l', col: '#34a853' },
          { ch: 'e', col: '#ea4335' },
        ];
        ctx.font = `800 ${Math.min(54, Math.max(30, Math.round(bodyH * 0.16)))}px "Plus Jakarta Sans", sans-serif`;
        let totalW = 0;
        for (const lt of letters) totalW += ctx.measureText(lt.ch).width + 1;
        let lx = midX - totalW * 0.5;
        ctx.textAlign = 'left';
        for (const lt of letters) {
          ctx.fillStyle = lt.col;
          ctx.fillText(lt.ch, lx, midY - 42);
          lx += ctx.measureText(lt.ch).width + 1;
        }

        // Google Search Pill Box
        const sbW = Math.min(460, w * 0.78);
        const sbX = midX - sbW * 0.5;
        const sbY = midY - 4;
        ctx.fillStyle = '#ffffff';
        drawRoundedRect(ctx, sbX, sbY, sbW, 38, 19);
        ctx.fill();
        ctx.strokeStyle = '#dfe1e5';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#9aa0a6';
        ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('🔍  Telusuri Google atau ketik URL...', sbX + 18, sbY + 19, sbW - 36);

        // Two Google Action Buttons
        ctx.fillStyle = '#f8f9fa';
        drawRoundedRect(ctx, midX - 155, sbY + 52, 146, 30, 5);
        ctx.fill();
        drawRoundedRect(ctx, midX + 9, sbY + 52, 146, 30, 5);
        ctx.fill();

        ctx.fillStyle = '#3c4043';
        ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Penelusuran Google', midX - 82, sbY + 67);
        ctx.fillText('Saya Lagi Beruntung', midX + 82, sbY + 67);

        // Subtle footer bar
        ctx.fillStyle = '#f2f2f2';
        ctx.fillRect(x, y + h - 26, w, 26);
        ctx.fillStyle = '#70757a';
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('Indonesia  ·  https://www.google.com/', x + 16, y + h - 13);
      }
      return;
    }

    // Internal ELBAN Portal Tabs
    ctx.fillStyle = '#0b1324';
    ctx.fillRect(x, bodyTop, w, bodyH);

    const pad = 18;
    const bodyY = bodyTop + 14;
    ctx.fillStyle = '#ffdb00';
    ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      state.chromeTab === 'portal'
        ? 'BANDARA SULTAN HASANUDDIN (UPG) · PORTAL ELBAN'
        : state.chromeTab === 'telemetry'
          ? 'MONITORING REAL-TIME 6 SISTEM LANTAI 1'
          : 'PROSEDUR OPERASIONAL PENGAWASAN MEZANIN',
      x + pad,
      bodyY + 10,
      w - pad * 2
    );

    const switchesCount = renderCtx?.switchesOnCount ?? 5;
    const layerLabel = renderCtx?.activeLayer ?? 'ALL';
    const pasLabel = renderCtx?.pasActive ? 'SIARAN AKTIF' : 'STANDBY NORMAL';

    const cards =
      state.chromeTab === 'portal'
        ? [
            { title: 'SCP X-Ray & WTMD', sub: '2 Unit Aktif · Normal', col: '#38bdf8' },
            { title: 'CCTV & Radar PIDS', sub: '8 POV LIVE + 1 Radar', col: '#34d399' },
            { title: 'FIDS / BIDS / PAS', sub: `PAS: ${pasLabel}`, col: '#facc15' },
            { title: 'Filter Lapisan 3D', sub: `Aktif: ${layerLabel}`, col: '#a78bfa' },
          ]
        : state.chromeTab === 'telemetry'
          ? [
              { title: 'Saklar Lampu L1/Ext', sub: `${switchesCount}/5 Sirkuit Menyala`, col: switchesCount > 0 ? '#34d399' : '#f87171' },
              { title: 'Jaringan Fiber Ring', sub: '10 Gbps · Latensi 0.4ms', col: '#38bdf8' },
              { title: 'Mode Lingkungan', sub: renderCtx?.isNight ? 'Malam · Floodlight ON' : 'Siang · Daylight', col: '#facc15' },
              { title: 'Jalur Videotron HDMI-1', sub: state.hdmiConnected ? 'Terhubung · 60Hz' : 'Terputus (Offline)', col: state.hdmiConnected ? '#34d399' : '#fb7185' },
            ]
          : [
              { title: '1. Pantau POV Milestone', sub: 'Luar & Dalam Gedung', col: '#38bdf8' },
              { title: '2. Cek Peta Nusantara', sub: '298 Bandara Terkoneksi', col: '#34d399' },
              { title: '3. Sinkron Laptop Mezanin', sub: 'HDMI-1 Mirror ke Videotron', col: '#facc15' },
              { title: '4. Evaluasi TOC Lantai 1', sub: 'Logbook & Uji Kompetensi', col: '#a78bfa' },
            ];

    const cols = 2;
    const gap = 12;
    const cardW = (w - pad * 2 - gap) / cols;
    const cardH = Math.max(50, (bodyH - 72 - gap) / 2);

    cards.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = x + pad + col * (cardW + gap);
      const cy = bodyY + 30 + row * (cardH + gap);
      ctx.fillStyle = '#152238';
      drawRoundedRect(ctx, cx, cy, cardW, cardH, 8);
      ctx.fill();
      ctx.fillStyle = c.col;
      ctx.fillRect(cx, cy + 8, 5, cardH - 16);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(c.title, cx + 16, cy + cardH * 0.36, cardW - 24);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 13px "IBM Plex Mono", monospace';
      ctx.fillText(c.sub, cx + 16, cy + cardH * 0.68, cardW - 24);
    });
  }

  private drawMilestoneApp(
    x: number,
    y: number,
    w: number,
    h: number,
    state: WindowsDesktopState,
    elapsedSec: number,
    renderCtx?: MilestoneRenderContext
  ): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(x, y, w, h);

    // VMS Subheader Toolbar
    const barH = 44;
    ctx.fillStyle = '#111827';
    ctx.fillRect(x, y, w, barH);
    ctx.fillStyle = '#34d399';
    ctx.font = '800 14px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('MILESTONE · 8/8 LIVE', x + 14, y + barH * 0.5);

    // Interactive filter pills aligned right inside toolbar
    const filterButtons: Array<{ id: MilestoneFilter | 'GRID'; label: string }> = [
      { id: 'ALL', label: 'SEMUA' },
      { id: 'OUTDOOR', label: 'LUAR' },
      { id: 'INDOOR_L1', label: 'L1' },
      { id: 'INDOOR_L2', label: 'L2' },
    ];
    if (state.milestoneSoloCamId) {
      filterButtons.push({ id: 'GRID', label: 'GRID 8' });
    }
    const chipW = 68;
    const chipGap = 6;
    let chipX = x + w - 12 - filterButtons.length * (chipW + chipGap) + chipGap;
    for (const fb of filterButtons) {
      const isAct =
        fb.id === 'GRID'
          ? false
          : !state.milestoneSoloCamId && state.milestoneFilter === fb.id;
      ctx.fillStyle = fb.id === 'GRID' ? '#38bdf8' : isAct ? '#ffdb00' : '#1e293b';
      drawRoundedRect(ctx, chipX, y + 9, chipW, 26, 5);
      ctx.fill();
      ctx.fillStyle = fb.id === 'GRID' || isAct ? '#0f172a' : '#cbd5e1';
      ctx.font = '800 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(fb.label, chipX + chipW * 0.5, y + barH * 0.5);
      chipX += chipW + chipGap;
    }

    const cams = state.milestoneSoloCamId
      ? MILESTONE_CAMERAS.filter((c) => c.id === state.milestoneSoloCamId)
      : state.milestoneFilter === 'ALL'
        ? MILESTONE_CAMERAS
        : MILESTONE_CAMERAS.filter((c) => c.locationType === state.milestoneFilter);

    const pad = 10;
    const gx = x + pad;
    const gy = y + barH + pad;
    const gw = w - pad * 2;
    const gh = h - barH - pad * 2;
    const gap = 8;

    const drawPovJumpBadge = (bx: number, by: number, bw: number, bh: number) => {
      const pillW = 74;
      const pillH = 20;
      const px = bx + bw - pillW - 6;
      const py = by + bh - 44;
      ctx.fillStyle = 'rgba(255, 219, 0, 0.94)';
      drawRoundedRect(ctx, px, py, pillW, pillH, 4);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('POV 3D ↗', px + pillW * 0.5, py + pillH * 0.5);
    };

    if (cams.length === 1) {
      drawMilestoneCameraPov(ctx, cams[0], gx, gy, gw, gh, elapsedSec, {
        isNight: renderCtx?.isNight ?? false,
        activeLayer: renderCtx?.activeLayer ?? 'ALL',
        pasActive: renderCtx?.pasActive ?? false,
        active3DCamId: renderCtx?.active3DCamId,
        ptzZoom: state.milestoneZoom,
        ptzPanX: state.milestonePanX,
        ptzPanY: state.milestonePanY,
      });
      drawPovJumpBadge(gx, gy, gw, gh);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx, gy, gw, gh);
    } else {
      const cols = cams.length === 2 ? 1 : cams.length <= 4 ? 2 : 2;
      const rows = Math.ceil(cams.length / cols);
      const tileW = (gw - gap * (cols - 1)) / cols;
      const tileH = (gh - gap * (rows - 1)) / rows;
      cams.forEach((cam, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const tx = gx + col * (tileW + gap);
        const ty = gy + row * (tileH + gap);
        drawMilestoneCameraPov(ctx, cam, tx, ty, tileW, tileH, elapsedSec, {
          isNight: renderCtx?.isNight ?? false,
          activeLayer: renderCtx?.activeLayer ?? 'ALL',
          pasActive: renderCtx?.pasActive ?? false,
          active3DCamId: renderCtx?.active3DCamId,
        });
        drawPovJumpBadge(tx, ty, tileW, tileH);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tx, ty, tileW, tileH);
      });
    }
  }

  private drawIndonesiaMapApp(
    x: number,
    y: number,
    w: number,
    h: number,
    state: WindowsDesktopState,
    elapsedSec: number
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Deep Navy-Cyan Command Backdrop
    ctx.fillStyle = '#04111e';
    ctx.fillRect(x, y, w, h);
    const oceanGlow = ctx.createRadialGradient(
      x + w * 0.5,
      y + h * 0.52,
      w * 0.05,
      x + w * 0.5,
      y + h * 0.52,
      w * 0.56
    );
    oceanGlow.addColorStop(0, 'rgba(14, 74, 110, 0.36)');
    oceanGlow.addColorStop(1, 'rgba(4, 17, 30, 0)');
    ctx.fillStyle = oceanGlow;
    ctx.fillRect(x, y, w, h);

    // Command Header Strip matching Reference Banner
    const hdrH = 42;
    ctx.fillStyle = '#06192c';
    ctx.fillRect(x, y, w, hdrH);
    ctx.fillStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.fillRect(x, y + hdrH - 1.5, w, 1.5);

    ctx.fillStyle = '#67e8f9';
    ctx.font = '800 13px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      'SISTEM MONITORING JARINGAN BANDARA INDONESIA',
      x + 14,
      y + 14,
      Math.max(120, w - 310)
    );
    ctx.fillStyle = 'rgba(165, 243, 252, 0.72)';
    ctx.font = '600 9.5px "IBM Plex Mono", monospace';
    ctx.fillText(
      '38 PROVINSI · 298 BANDARA TERKONEKSI · ONLINE 100%',
      x + 14,
      y + 30,
      Math.max(120, w - 310)
    );

    // Interactive Region Pills inside Map Header (keep same geometry for UV hit-testing)
    const regions: Array<{ id: 'ALL' | AirportRegionCorridor; label: string }> = [
      { id: 'ALL', label: 'SEMUA' },
      { id: 'BARAT', label: 'BARAT' },
      { id: 'TENGAH', label: 'TENGAH' },
      { id: 'TIMUR', label: 'TIMUR' },
    ];
    const rW = 64;
    const rGap = 5;
    let rx = x + w - 12 - regions.length * (rW + rGap) + rGap;
    for (const rg of regions) {
      const act = state.mapRegionFilter === rg.id;
      ctx.fillStyle = act ? '#22d3ee' : '#092238';
      drawRoundedRect(ctx, rx, y + 9, rW, 24, 5);
      ctx.fill();
      ctx.strokeStyle = act ? '#67e8f9' : 'rgba(34, 211, 238, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = act ? '#04111e' : '#a5f3fc';
      ctx.font = '800 10.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(rg.label, rx + rW * 0.5, y + hdrH * 0.5);
      rx += rW + rGap;
    }

    const mapY = y + hdrH;
    const mapH = h - hdrH;
    ctx.beginPath();
    ctx.rect(x, mapY, w, mapH);
    ctx.clip();

    // Projection helper (Lon 94..142 -> x, Lat +6.5..-11.5 -> y)
    const project = (lon: number, lat: number): [number, number] => {
      const nx = (lon - 94) / 48;
      const ny = (6.5 - lat) / 18;
      const px = x + w * 0.5 + (nx - 0.5) * w * 0.94 * state.mapZoom + (state.mapPanX / 100) * w;
      const py = mapY + mapH * 0.5 + (ny - 0.5) * mapH * 0.86 * state.mapZoom + (state.mapPanY / 100) * mapH;
      return [px, py];
    };

    // Coordinate Graticule Grid + Degree Labels
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.13)';
    ctx.lineWidth = 1;
    ctx.font = '600 8.5px "IBM Plex Mono", monospace';
    for (let lon = 95; lon <= 141; lon += 5) {
      const [gx] = project(lon, 0);
      ctx.beginPath();
      ctx.moveTo(gx, mapY);
      ctx.lineTo(gx, mapY + mapH);
      ctx.stroke();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.52)';
      ctx.textAlign = 'center';
      ctx.fillText(`${lon}°E`, gx, mapY + 10);
    }
    for (const { lat, txt } of [
      { lat: 6, txt: '6°N' },
      { lat: 2, txt: '2°N' },
      { lat: 0, txt: '0°' },
      { lat: -4, txt: '4°S' },
      { lat: -8, txt: '8°S' },
      { lat: -11, txt: '11°S' },
    ]) {
      const [, gy] = project(118, lat);
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.52)';
      ctx.textAlign = 'left';
      ctx.fillText(txt, x + 6, gy - 6);
    }

    // Glowing Cyan Archipelago Islands
    ctx.save();
    ctx.shadowColor = 'rgba(34, 211, 238, 0.48)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(11, 47, 68, 0.88)';
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    for (const poly of INDONESIA_ISLAND_POLYGONS) {
      ctx.beginPath();
      poly.forEach(([lon, lat], idx) => {
        const [px, py] = project(lon, lat);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Subtle Provincial Boundary Lines
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.3)';
    ctx.lineWidth = 0.8;
    for (const line of INDONESIA_PROVINCE_LINES) {
      ctx.beginPath();
      line.forEach(([lon, lat], idx) => {
        const [px, py] = project(lon, lat);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // Subtle Local/Pioneer Cyan Dots
    ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
    for (const [lon, lat] of INDONESIA_PIONEER_DOTS) {
      const [dx, dy] = project(lon, lat);
      ctx.beginPath();
      ctx.arc(dx, dy, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    const matchesAirportFilter = (ap: (typeof INDONESIA_AIRPORTS)[number]) => {
      const catOk = state.mapCategoryFilter === 'ALL' || ap.category === state.mapCategoryFilter;
      const regOk = state.mapRegionFilter === 'ALL' || ap.corridor === state.mapRegionFilter;
      return catOk && regOk;
    };

    // Multi-Hub Golden Flight Corridor Arcs
    const hubByIata = new Map(INDONESIA_AIRPORTS.map((a) => [a.iata, a]));
    const corridorLinks: Array<[string, string]> = [
      ['KNO', 'BTH'], ['KNO', 'CGK'], ['KNO', 'BPN'], ['KNO', 'PDG'],
      ['CGK', 'PKU'], ['CGK', 'PLM'], ['CGK', 'PNK'], ['CGK', 'SUB'],
      ['CGK', 'DPS'], ['CGK', 'BPN'], ['CGK', 'UPG'], ['SUB', 'BPN'],
      ['SUB', 'UPG'], ['SUB', 'DPS'], ['DPS', 'UPG'], ['DPS', 'LOP'],
      ['BPN', 'UPG'], ['BPN', 'TRK'], ['UPG', 'MDC'], ['UPG', 'AMQ'],
      ['UPG', 'SOQ'], ['UPG', 'DJJ'], ['UPG', 'KOE'],
    ];

    ctx.lineWidth = 1.4;
    for (const [fromCode, toCode] of corridorLinks) {
      const a = hubByIata.get(fromCode);
      const b = hubByIata.get(toCode);
      if (!a || !b) continue;
      const [ax, ay] = project(a.lon, a.lat);
      const [bx, by] = project(b.lon, b.lat);
      const activeArc = matchesAirportFilter(a) && matchesAirportFilter(b);
      ctx.strokeStyle = activeArc ? 'rgba(251, 191, 36, 0.5)' : 'rgba(148, 163, 184, 0.12)';
      const arch = Math.min(44, Math.hypot(bx - ax, by - ay) * 0.22);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo((ax + bx) * 0.5, Math.min(ay, by) - arch, bx, by);
      ctx.stroke();
    }

    // 3-Tier Airport Pins & Labels
    for (const ap of INDONESIA_AIRPORTS) {
      const [px, py] = project(ap.lon, ap.lat);
      const isSel = ap.iata === state.selectedAirportIata;
      const matched = matchesAirportFilter(ap);
      const labelBelow = ['YIA', 'DPS', 'KOE', 'PLM', 'UPG'].includes(ap.iata);

      ctx.save();
      ctx.globalAlpha = matched || isSel ? 1 : 0.24;
      if (isSel) {
        const rPulse = 11 + Math.sin(elapsedSec * 4) * 2.2;
        ctx.strokeStyle = '#ffdb00';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, rPulse, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (ap.category === 'HUB') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 8.5 : 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px - 4.2, py);
        ctx.lineTo(px + 4.2, py);
        ctx.moveTo(px, py - 4.2);
        ctx.lineTo(px, py + 4.2);
        ctx.stroke();
      } else if (ap.category === 'DOMESTIK') {
        ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 6.5 : 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 4.4 : 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = isSel ? '#ffdb00' : '#f1f5f9';
      ctx.font = isSel ? '800 13px "IBM Plex Mono", monospace' : '700 11px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(ap.iata, px + 8, labelBelow ? py + 10 : py - 2);
      if (ap.category === 'HUB' || isSel) {
        ctx.fillStyle = isSel ? '#fde68a' : '#7dd3fc';
        ctx.font = '600 8.5px "IBM Plex Mono", monospace';
        ctx.fillText(ap.city.toUpperCase(), px + 8, labelBelow ? py + 20 : py + 9);
      }
      ctx.restore();
    }

    // Side HUD Widgets when map window is wide enough (focus-map / pip)
    if (w >= 900) {
      // Top-Right: SEBARAN BANDARA REGIONAL
      const rw = 215;
      const rh = 86;
      const rxBox = x + w - rw - 14;
      const ryBox = mapY + 12;
      ctx.fillStyle = 'rgba(5, 24, 41, 0.88)';
      drawRoundedRect(ctx, rxBox, ryBox, rw, rh, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#67e8f9';
      ctx.font = '800 9.5px "IBM Plex Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('SEBARAN BANDARA REGIONAL', rxBox + 10, ryBox + 13);
      [
        { lbl: 'BARAT', cnt: '325', pct: 0.9 },
        { lbl: 'TENGAH', cnt: '325', pct: 0.9 },
        { lbl: 'TIMUR', cnt: '235', pct: 0.68 },
      ].forEach((row, idx) => {
        const by = ryBox + 28 + idx * 18;
        ctx.fillStyle = '#cffafe';
        ctx.font = '700 8.5px "IBM Plex Mono", monospace';
        ctx.fillText(row.lbl, rxBox + 10, by);
        ctx.fillStyle = '#0a253d';
        ctx.fillRect(rxBox + 52, by - 4, 84, 7);
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(rxBox + 52, by - 4, 84 * row.pct, 7);
        ctx.fillStyle = '#67e8f9';
        ctx.fillText(row.cnt, rxBox + 142, by);
      });

      // Mini circular radar sweep on right side of regional box
      const radCx = rxBox + rw - 28;
      const radCy = ryBox + 52;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
      ctx.beginPath();
      ctx.arc(radCx, radCy, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.beginPath();
      ctx.arc(radCx, radCy, 11, 0, Math.PI * 2);
      ctx.stroke();
      const ang = (elapsedSec * 1.4) % (Math.PI * 2);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.28)';
      ctx.beginPath();
      ctx.moveTo(radCx, radCy);
      ctx.arc(radCx, radCy, 20, ang, ang + 0.8);
      ctx.closePath();
      ctx.fill();

      // Bottom-Right: LEGENDA PENANDA
      const lw = 215;
      const lh = 76;
      const lxBox = x + w - lw - 14;
      const lyBox = y + h - lh - 12;
      ctx.fillStyle = 'rgba(5, 24, 41, 0.9)';
      drawRoundedRect(ctx, lxBox, lyBox, lw, lh, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.stroke();
      ctx.fillStyle = '#67e8f9';
      ctx.font = '800 9.5px "IBM Plex Mono", monospace';
      ctx.fillText('LEGENDA PENANDA', lxBox + 10, lyBox + 13);

      const legRows = [
        { sym: '+', col: '#fde68a', txt: 'BANDARA INTERNASIONAL (HUB)' },
        { sym: '●', col: '#fbbf24', txt: 'BANDARA DOMESTIK' },
        { sym: '•', col: '#38bdf8', txt: 'BANDARA PERINTIS / LOKAL' },
      ];
      legRows.forEach((lr, idx) => {
        const ly = lyBox + 30 + idx * 17;
        ctx.fillStyle = lr.col;
        ctx.font = '800 12px "IBM Plex Mono", monospace';
        ctx.fillText(lr.sym, lxBox + 12, ly);
        ctx.fillStyle = '#cffafe';
        ctx.font = '600 9px "IBM Plex Mono", monospace';
        ctx.fillText(lr.txt, lxBox + 28, ly);
      });
    }

    // Active Selected Airport + Total Flights Footer Bar
    const upg = INDONESIA_AIRPORTS.find((a) => a.iata === 'UPG') ?? INDONESIA_AIRPORTS[0];
    const sel = INDONESIA_AIRPORTS.find((a) => a.iata === state.selectedAirportIata) ?? upg;
    const footerW = w >= 900 ? w - 254 : w - 24;
    ctx.fillStyle = 'rgba(5, 24, 41, 0.92)';
    drawRoundedRect(ctx, x + 12, y + h - 52, footerW, 40, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#67e8f9';
    ctx.font = '800 12px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('TOTAL FLIGHTS 45,313', x + 22, y + h - 38);
    ctx.fillStyle = '#ffdb00';
    ctx.font = '800 13px "IBM Plex Mono", monospace';
    ctx.fillText(
      `${sel.iata} · ${sel.name} (${sel.city}) · ${sel.category}`,
      x + 22,
      y + h - 22,
      footerW * 0.56
    );
    ctx.fillStyle = '#34d399';
    ctx.textAlign = 'right';
    ctx.font = '700 11.5px "IBM Plex Mono", monospace';
    ctx.fillText(
      `${sel.dailyFlights} flt/hr · ${sel.elbanStatus}`,
      x + 12 + footerW - 12,
      y + h - 31,
      footerW * 0.38
    );

    ctx.restore();
  }

  private drawTaskbar(state: WindowsDesktopState, now: Date): void {
    const ctx = this.ctx;
    const ty = WORKSPACE_H;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.96)';
    ctx.fillRect(0, ty, CANVAS_W, TASKBAR_H);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(0, ty, CANVAS_W, 2);

    // Windows 11 Start Button (4 blue squares)
    const startX = 28;
    const startY = ty + 18;
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(startX, startY, 13, 13);
    ctx.fillRect(startX + 16, startY, 13, 13);
    ctx.fillRect(startX, startY + 16, 13, 13);
    ctx.fillRect(startX + 16, startY + 16, 13, 13);

    // Taskbar App Pills (Chrome, Milestone, Peta Indonesia)
    const taskApps: Array<{ id: WindowsAppId; label: string; color: string }> = [
      { id: 'chrome', label: 'Google Chrome', color: '#facc15' },
      { id: 'milestone', label: 'Milestone POV', color: '#38bdf8' },
      { id: 'map', label: 'Peta Indonesia', color: '#34d399' },
    ];

    let curX = 96;
    for (const item of taskApps) {
      const win = state.windows[item.id];
      const isFocused = state.activeApp === item.id && !win.minimized;
      const pillW = 228;
      ctx.fillStyle = isFocused ? 'rgba(56, 189, 248, 0.22)' : 'rgba(255, 255, 255, 0.06)';
      drawRoundedRect(ctx, curX, ty + 10, pillW, 46, 8);
      ctx.fill();
      if (isFocused) {
        ctx.fillStyle = item.color;
        ctx.fillRect(curX + 24, ty + 52, pillW - 48, 4);
      }
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(curX + 22, ty + 33, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, curX + 40, ty + 33);
      curX += pillW + 14;
    }

    // Quick Layout PiP Toggle Pill in Taskbar
    const pipW = 148;
    const pipX = curX + 6;
    const pipActive = state.layoutPreset === 'pip';
    ctx.fillStyle = pipActive ? '#ffdb00' : 'rgba(255, 255, 255, 0.08)';
    drawRoundedRect(ctx, pipX, ty + 12, pipW, 42, 8);
    ctx.fill();
    ctx.fillStyle = pipActive ? '#0f172a' : '#e2e8f0';
    ctx.font = '800 14px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(pipActive ? 'LAYOUT: PiP' : 'MODE PiP', pipX + pipW * 0.5, ty + 33);

    // Laptop Mirror Status Pill on Right
    const badgeW = 470;
    const badgeX = CANVAS_W - badgeW - 210;
    ctx.fillStyle = state.hdmiConnected
      ? 'rgba(16, 185, 129, 0.16)'
      : 'rgba(239, 68, 68, 0.22)';
    drawRoundedRect(ctx, badgeX, ty + 12, badgeW, 42, 8);
    ctx.fill();
    ctx.strokeStyle = state.hdmiConnected
      ? 'rgba(52, 211, 153, 0.55)'
      : 'rgba(248, 113, 113, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = state.hdmiConnected ? '#34d399' : '#fca5a5';
    ctx.font = '700 15px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      state.hdmiConnected
        ? 'TERHUBUNG: LAPTOP MEZANIN (HDMI-1)'
        : 'HDMI-1 TERPUTUS · KLIK SAMBUNG',
      badgeX + badgeW * 0.5,
      ty + 33
    );

    // Windows System Tray Clock
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 18px "IBM Plex Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${hh}:${mm}:${ss}`, CANVAS_W - 24, ty + 23);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.fillText('WIN 11 · UPG', CANVAS_W - 24, ty + 45);
  }
}

export function drawVideotronNoSignalCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void {
  ctx.fillStyle = '#05080f';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(239, 68, 68, 0.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Center diagnostic box
  const bw = Math.min(820, w * 0.72);
  const bh = Math.min(280, h * 0.54);
  const bx = (w - bw) * 0.5;
  const by = (h - bh) * 0.5;
  ctx.fillStyle = '#0f172a';
  drawRoundedRect(ctx, bx, by, bw, bh, 18);
  ctx.fill();
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f87171';
  ctx.font = '800 32px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NO SIGNAL · HDMI-1 DISCONNECTED', w * 0.5, by + bh * 0.3);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'Kabel HDMI-1 dari ASUS TUF Gaming A15 (Mezanin L2) sedang terputus',
    w * 0.5,
    by + bh * 0.52
  );

  // Reconnect button box (matches UV hit region)
  const rbw = 360;
  const rbh = 52;
  const rbx = (w - rbw) * 0.5;
  const rby = by + bh * 0.68;
  ctx.fillStyle = '#ffdb00';
  drawRoundedRect(ctx, rbx, rby, rbw, rbh, 10);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 18px "IBM Plex Mono", monospace';
  ctx.fillText('HUBUNGKAN KEMBALI HDMI-1', w * 0.5, rby + rbh * 0.5);
}

export interface VideotronUvAction {
  interactive: boolean;
  label_id?: string;
  label_en?: string;
  patch?: Partial<WindowsDesktopState>;
  jumpToCamId?: string;
}

export function evaluateVideotronUvInteraction(
  u: number,
  v: number,
  state: WindowsDesktopState
): VideotronUvAction {
  const cx = Math.max(0, Math.min(CANVAS_W, u * CANVAS_W));
  const cy = Math.max(0, Math.min(CANVAS_H, (1 - v) * CANVAS_H));

  // If HDMI-1 is disconnected, center reconnect button restores connection
  if (!state.hdmiConnected) {
    if (cx >= CANVAS_W * 0.25 && cx <= CANVAS_W * 0.75 && cy >= CANVAS_H * 0.3 && cy <= CANVAS_H * 0.78) {
      return {
        interactive: true,
        label_id: 'Hubungkan Ulang Kabel HDMI-1',
        label_en: 'Reconnect HDMI-1 Cable',
        patch: { hdmiConnected: true },
      };
    }
    return {
      interactive: true,
      label_id: 'Videotron Offline · Klik untuk Hubungkan HDMI-1',
      label_en: 'Videotron Offline · Click to Reconnect HDMI-1',
      patch: { hdmiConnected: true },
    };
  }

  // 1. Taskbar Region
  if (cy >= WORKSPACE_H) {
    if (cx >= 18 && cx <= 72) {
      return {
        interactive: true,
        label_id: 'Reset Layout 3-Jendela (Start)',
        label_en: 'Reset 3-Window Layout (Start)',
        patch: {
          layoutPreset: 'overview',
          activeApp: 'milestone',
          windows: createLayoutWindows('overview'),
        },
      };
    }

    const taskApps: Array<{ id: WindowsAppId; label: string }> = [
      { id: 'chrome', label: 'Google Chrome' },
      { id: 'milestone', label: 'Milestone POV' },
      { id: 'map', label: 'Peta Indonesia' },
    ];
    let curX = 96;
    const pillW = 228;
    for (const item of taskApps) {
      if (cx >= curX && cx <= curX + pillW) {
        const cur = state.windows[item.id];
        const maxZ = Math.max(
          state.windows.chrome.zIndex,
          state.windows.milestone.zIndex,
          state.windows.map.zIndex
        );
        if (cur.open && !cur.minimized && state.activeApp === item.id) {
          return {
            interactive: true,
            label_id: `Minimalkan ${item.label}`,
            label_en: `Minimize ${item.label}`,
            patch: {
              windows: { ...state.windows, [item.id]: { ...cur, minimized: true } },
            },
          };
        }
        return {
          interactive: true,
          label_id: `Tampilkan ${item.label}`,
          label_en: `Focus ${item.label}`,
          patch: {
            activeApp: item.id,
            windows: {
              ...state.windows,
              [item.id]: { ...cur, open: true, minimized: false, zIndex: maxZ + 1 },
            },
          },
        };
      }
      curX += pillW + 14;
    }

    // PiP toggle button in taskbar
    const pipW = 148;
    const pipX = curX + 6;
    if (cx >= pipX && cx <= pipX + pipW) {
      const nextPreset = state.layoutPreset === 'pip' ? 'overview' : 'pip';
      return {
        interactive: true,
        label_id: nextPreset === 'pip' ? 'Aktifkan Mode PiP (Peta + Milestone)' : 'Kembali ke 3-Grid',
        label_en: nextPreset === 'pip' ? 'Enable PiP Mode (Map + Milestone)' : 'Switch to 3-Grid',
        patch: {
          layoutPreset: nextPreset,
          activeApp: nextPreset === 'pip' ? 'map' : 'milestone',
          windows: createLayoutWindows(nextPreset),
        },
      };
    }

    // HDMI status badge on taskbar
    const badgeW = 470;
    const badgeX = CANVAS_W - badgeW - 210;
    if (cx >= badgeX && cx <= badgeX + badgeW) {
      return {
        interactive: true,
        label_id: 'Putus Koneksi HDMI-1 ke Videotron',
        label_en: 'Disconnect Videotron HDMI-1 Link',
        patch: { hdmiConnected: false },
      };
    }

    return { interactive: false };
  }

  // 2. Active Window Hit Test (top-most zIndex first)
  const topDownApps: WindowsAppId[] = (['chrome', 'milestone', 'map'] as WindowsAppId[])
    .filter((id) => state.windows[id].open && !state.windows[id].minimized)
    .sort((a, b) => state.windows[b].zIndex - state.windows[a].zIndex);

  for (const appId of topDownApps) {
    const rect = state.windows[appId];
    const wx = rect.maximized ? 12 : (rect.x / 100) * CANVAS_W;
    const wy = rect.maximized ? 10 : (rect.y / 100) * WORKSPACE_H;
    const ww = rect.maximized ? CANVAS_W - 24 : (rect.w / 100) * CANVAS_W;
    const wh = rect.maximized ? WORKSPACE_H - 20 : (rect.h / 100) * WORKSPACE_H;

    if (cx < wx || cx > wx + ww || cy < wy || cy > wy + wh) continue;

    const maxZ = Math.max(
      state.windows.chrome.zIndex,
      state.windows.milestone.zIndex,
      state.windows.map.zIndex
    );
    const raisePatch: Partial<WindowsDesktopState> = {
      activeApp: appId,
      windows: {
        ...state.windows,
        [appId]: { ...rect, zIndex: maxZ + 1 },
      },
    };

    const titleH = 44;
    if (cy <= wy + titleH) {
      if (cx >= wx + ww - 44) {
        return {
          interactive: true,
          label_id: 'Tutup Jendela',
          label_en: 'Close Window',
          patch: {
            windows: { ...state.windows, [appId]: { ...rect, open: false } },
          },
        };
      }
      if (cx >= wx + ww - 82) {
        return {
          interactive: true,
          label_id: rect.maximized ? 'Pulihkan Ukuran Jendela' : 'Perbesar Penuh Jendela',
          label_en: rect.maximized ? 'Restore Window Size' : 'Maximize Window',
          patch: {
            activeApp: appId,
            windows: {
              ...state.windows,
              [appId]: { ...rect, maximized: !rect.maximized, zIndex: maxZ + 1 },
            },
          },
        };
      }
      if (cx >= wx + ww - 120) {
        return {
          interactive: true,
          label_id: 'Minimalkan Jendela',
          label_en: 'Minimize Window',
          patch: {
            windows: { ...state.windows, [appId]: { ...rect, minimized: true } },
          },
        };
      }
      return {
        interactive: true,
        label_id: `Fokus Jendela ${appId === 'chrome' ? 'Chrome' : appId === 'milestone' ? 'Milestone' : 'Peta Indonesia'}`,
        label_en: `Focus ${appId} Window`,
        patch: raisePatch,
      };
    }

    const contentX = wx;
    const contentY = wy + titleH;
    const contentW = ww;
    const contentH = wh - titleH;

    if (appId === 'chrome') {
      // Chrome tab strip (40px)
      if (cy >= contentY && cy <= contentY + 42) {
        const tabs: Array<{ id: WindowsDesktopState['chromeTab']; label: string }> = [
          { id: 'google', label: 'Google' },
          { id: 'portal', label: 'Portal ELBAN UPG' },
          { id: 'telemetry', label: 'Status Lantai 1' },
          { id: 'sop', label: 'SOP Pengawasan' },
        ];
        const tabW = Math.min(185, (contentW - 58) / tabs.length);
        for (let i = 0; i < tabs.length; i++) {
          const tx = contentX + 10 + i * (tabW + 4);
          if (cx >= tx && cx <= tx + tabW) {
            return {
              interactive: true,
              label_id: `Buka Tab Chrome: ${tabs[i].label}`,
              label_en: `Switch Chrome Tab: ${tabs[i].label}`,
              patch: { ...raisePatch, chromeTab: tabs[i].id },
            };
          }
        }
      }
      return {
        interactive: true,
        label_id: 'Fokus Google Chrome',
        label_en: 'Focus Google Chrome',
        patch: raisePatch,
      };
    }

    if (appId === 'milestone') {
      const barH = 44;
      if (cy <= contentY + barH) {
        const filterButtons: Array<{ id: MilestoneFilter | 'GRID'; label: string }> = [
          { id: 'ALL', label: 'SEMUA' },
          { id: 'OUTDOOR', label: 'LUAR' },
          { id: 'INDOOR_L1', label: 'L1' },
          { id: 'INDOOR_L2', label: 'L2' },
        ];
        if (state.milestoneSoloCamId) filterButtons.push({ id: 'GRID', label: 'GRID 8' });
        const chipW = 68;
        const chipGap = 6;
        let chipX = contentX + contentW - 12 - filterButtons.length * (chipW + chipGap) + chipGap;
        for (const fb of filterButtons) {
          if (cx >= chipX && cx <= chipX + chipW) {
            if (fb.id === 'GRID') {
              return {
                interactive: true,
                label_id: 'Kembali ke Grid 8 Kamera',
                label_en: 'Return to 8-Camera Grid',
                patch: { ...raisePatch, milestoneSoloCamId: null, milestoneZoom: 1, milestonePanX: 0, milestonePanY: 0 },
              };
            }
            return {
              interactive: true,
              label_id: `Filter Kamera Milestone: ${fb.label}`,
              label_en: `Filter Milestone Cameras: ${fb.label}`,
              patch: { ...raisePatch, milestoneFilter: fb.id, milestoneSoloCamId: null },
            };
          }
          chipX += chipW + chipGap;
        }
      }

      // Camera tiles hit-test
      const cams = state.milestoneSoloCamId
        ? MILESTONE_CAMERAS.filter((c) => c.id === state.milestoneSoloCamId)
        : state.milestoneFilter === 'ALL'
          ? MILESTONE_CAMERAS
          : MILESTONE_CAMERAS.filter((c) => c.locationType === state.milestoneFilter);

      const pad = 10;
      const gx = contentX + pad;
      const gy = contentY + barH + pad;
      const gw = contentW - pad * 2;
      const gh = contentH - barH - pad * 2;
      const gap = 8;

      if (cams.length === 1) {
        const cam = cams[0];
        if (cx >= gx && cx <= gx + gw && cy >= gy && cy <= gy + gh) {
          const pillX = gx + gw - 80;
          const pillY = gy + gh - 44;
          if (cx >= pillX && cx <= gx + gw - 6 && cy >= pillY && cy <= pillY + 24) {
            return {
              interactive: true,
              label_id: `Lompat ke POV 3D ${cam.code}`,
              label_en: `Jump to 3D POV ${cam.code}`,
              jumpToCamId: cam.id,
            };
          }
          return {
            interactive: true,
            label_id: 'Kembali ke Grid Semua Kamera',
            label_en: 'Back to Multi-Camera Grid',
            patch: { ...raisePatch, milestoneSoloCamId: null, milestoneZoom: 1, milestonePanX: 0, milestonePanY: 0 },
          };
        }
      } else {
        const cols = cams.length === 2 ? 1 : 2;
        const rows = Math.ceil(cams.length / cols);
        const tileW = (gw - gap * (cols - 1)) / cols;
        const tileH = (gh - gap * (rows - 1)) / rows;
        for (let i = 0; i < cams.length; i++) {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const tx = gx + col * (tileW + gap);
          const ty = gy + row * (tileH + gap);
          if (cx >= tx && cx <= tx + tileW && cy >= ty && cy <= ty + tileH) {
            const cam = cams[i];
            const pillX = tx + tileW - 80;
            const pillY = ty + tileH - 44;
            if (cx >= pillX && cx <= tx + tileW - 6 && cy >= pillY && cy <= pillY + 24) {
              return {
                interactive: true,
                label_id: `Lompat ke POV 3D ${cam.code}`,
                label_en: `Jump to 3D POV ${cam.code}`,
                jumpToCamId: cam.id,
              };
            }
            return {
              interactive: true,
              label_id: `Perbesar Feed ${cam.code} (${cam.name_id})`,
              label_en: `Solo Feed ${cam.code}`,
              patch: { ...raisePatch, milestoneSoloCamId: cam.id, milestoneZoom: 1, milestonePanX: 0, milestonePanY: 0 },
            };
          }
        }
      }

      return {
        interactive: true,
        label_id: 'Fokus Milestone XProtect',
        label_en: 'Focus Milestone XProtect',
        patch: raisePatch,
      };
    }

    if (appId === 'map') {
      const hdrH = 42;
      if (cy <= contentY + hdrH) {
        const regions: Array<{ id: 'ALL' | AirportRegionCorridor; label: string }> = [
          { id: 'ALL', label: 'SEMUA' },
          { id: 'BARAT', label: 'BARAT' },
          { id: 'TENGAH', label: 'TENGAH' },
          { id: 'TIMUR', label: 'TIMUR' },
        ];
        const rW = 64;
        const rGap = 5;
        let rx = contentX + contentW - 12 - regions.length * (rW + rGap) + rGap;
        for (const rg of regions) {
          if (cx >= rx && cx <= rx + rW) {
            return {
              interactive: true,
              label_id: `Filter Wilayah Peta: ${rg.label}`,
              label_en: `Filter Map Region: ${rg.label}`,
              patch: { ...raisePatch, mapRegionFilter: rg.id },
            };
          }
          rx += rW + rGap;
        }
      }

      // Project & hit-test all 21 airport pins
      const mapY = contentY + hdrH;
      const mapH = contentH - hdrH;
      let nearestIata: string | null = null;
      let nearestName = '';
      let bestDistSq = 28 * 28;
      for (const ap of INDONESIA_AIRPORTS) {
        const nx = (ap.lon - 94) / 48;
        const ny = (6.5 - ap.lat) / 18;
        const px = contentX + contentW * 0.5 + (nx - 0.5) * contentW * 0.94 * state.mapZoom + (state.mapPanX / 100) * contentW;
        const py = mapY + mapH * 0.5 + (ny - 0.5) * mapH * 0.86 * state.mapZoom + (state.mapPanY / 100) * mapH;
        const d2 = (cx - px) * (cx - px) + (cy - py) * (cy - py);
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          nearestIata = ap.iata;
          nearestName = ap.name;
        }
      }
      if (nearestIata) {
        return {
          interactive: true,
          label_id: `Pilih Bandara ${nearestIata} · ${nearestName}`,
          label_en: `Select Airport ${nearestIata} · ${nearestName}`,
          patch: { ...raisePatch, selectedAirportIata: nearestIata },
        };
      }

      return {
        interactive: true,
        label_id: 'Fokus Peta Bandara Indonesia',
        label_en: 'Focus Indonesia Airport Map',
        patch: raisePatch,
      };
    }
  }

  return { interactive: false };
}

export function drawCompanionTelemetryCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsedSec: number,
  renderCtx?: MilestoneRenderContext
): void {
  const switchesOn = renderCtx?.switchesOnCount ?? 5;
  const activeLayer = renderCtx?.activeLayer ?? 'ALL';
  const pasActive = renderCtx?.pasActive ?? false;
  const isNight = renderCtx?.isNight ?? false;

  ctx.fillStyle = '#0a1220';
  ctx.fillRect(0, 0, w, h);

  // Header strip
  ctx.fillStyle = '#111c30';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 32, w, 2);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 14px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LAPTOP PENDAMPING 1 · TELEMETRI LANTAI 1', 12, 17);

  const cards = [
    {
      label: 'LAPISAN 3D',
      value: activeLayer === 'ALL' ? '6 SISTEM AKTIF' : activeLayer.toUpperCase(),
      color: '#38bdf8',
    },
    {
      label: 'SAKLAR RUANGAN',
      value: `${switchesOn}/5 SIRKUIT ON`,
      color: switchesOn > 0 ? '#fb923c' : '#f87171',
    },
    {
      label: 'PAS / AAS 100V',
      value: pasActive ? 'SIARAN AKTIF' : 'STANDBY NORMAL',
      color: pasActive ? '#38bdf8' : '#34d399',
    },
    {
      label: 'MODE CAHAYA',
      value: isNight ? 'MALAM · FLOOD ON' : 'SIANG · DAYLIGHT',
      color: '#facc15',
    },
  ];

  const pad = 12;
  const cw = (w - pad * 3) / 2;
  const ch = (h - 56 - pad * 3) / 2;

  cards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = pad + col * (cw + pad);
    const y = 44 + pad + row * (ch + pad);
    ctx.fillStyle = '#152238';
    drawRoundedRect(ctx, x, y, cw, ch, 8);
    ctx.fill();
    ctx.fillStyle = c.color;
    ctx.fillRect(x, y + 6, 4, ch - 12);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 11px "IBM Plex Mono", monospace';
    ctx.fillText(c.label, x + 12, y + ch * 0.34, cw - 20);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(c.value, x + 12, y + ch * 0.68, cw - 20);
  });

  // Live waveform bar at bottom
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, h - 22, w, 22);
  const pulse = Math.floor((Math.sin(elapsedSec * 3) * 0.5 + 0.5) * 18) + 4;
  ctx.fillStyle = '#34d399';
  ctx.font = '600 10px "IBM Plex Mono", monospace';
  ctx.fillText(`ELBAN BUS SYNC · ${pulse} pkt/s · SAKLAR ${switchesOn}/5`, 12, h - 11);
}

export function drawCompanionDiagnosticCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  elapsedSec: number,
  selectedIata: string,
  renderCtx?: MilestoneRenderContext
): void {
  const hdmiOk = renderCtx?.hdmiConnected ?? true;
  ctx.fillStyle = '#09131f';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#101d2f';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 32, w, 2);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 14px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LAPTOP PENDAMPING 2 · DIAGNOSTIK & JARINGAN', 12, 17);

  const rows = [
    {
      name: 'VIDEOTRON HDMI-1',
      status: hdmiOk ? 'TERHUBUNG · 60Hz' : 'PUTUS · NO SIGNAL',
      col: hdmiOk ? '#34d399' : '#f87171',
    },
    { name: 'FIBER RING 10G', status: '0.4 ms · UP', col: '#34d399' },
    { name: 'MILESTONE 8 CAM', status: '100% ACTIVE LIVE', col: '#38bdf8' },
    { name: `HUB BANDARA: ${selectedIata}`, status: 'SINKRON OK', col: '#facc15' },
  ];

  rows.forEach((r, idx) => {
    const ry = 46 + idx * 50;
    ctx.fillStyle = '#132136';
    drawRoundedRect(ctx, 12, ry, w - 24, 42, 6);
    ctx.fill();
    const ledOn = Math.sin(elapsedSec * 4 + idx) > -0.6;
    ctx.fillStyle = ledOn ? r.col : '#334155';
    ctx.beginPath();
    ctx.arc(28, ry + 21, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 12px "IBM Plex Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(r.name, 42, ry + 21);
    ctx.fillStyle = r.col;
    ctx.textAlign = 'right';
    ctx.fillText(r.status, w - 22, ry + 21);
  });

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, h - 22, w, 22);
  ctx.fillStyle = '#38bdf8';
  ctx.textAlign = 'left';
  ctx.font = '600 10px "IBM Plex Mono", monospace';
  ctx.fillText(`RAK 42U LINK · SWITCH CORE OK · NODE ${selectedIata}`, 12, h - 11);
}


