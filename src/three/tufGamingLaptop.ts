import * as THREE from 'three';

export interface TufGamingA15Resources {
  deckTexture: THREE.CanvasTexture;
  rearLidTexture: THREE.CanvasTexture;
  chinTexture: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Helper: Draws a rounded rectangle path.
 */
function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Draws the custom purple swirling Devil Fruit (Gomu Gomu no Mi) sticker
 * matching the left palmrest in the front reference photo.
 */
function drawDevilFruitSticker(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Die-cut white sticker backing silhouette
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.ellipse(0, 4, 46, 39, -0.06, 0, Math.PI * 2);
  ctx.fill();
  // Stem white halo
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#f8fafc';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -30);
  ctx.quadraticCurveTo(4, -52, 22, -48);
  ctx.quadraticCurveTo(32, -45, 27, -36);
  ctx.stroke();

  // Subtle drop shadow border
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 4, 46, 39, -0.06, 0, Math.PI * 2);
  ctx.stroke();

  // Purple fruit body gradient
  const grad = ctx.createRadialGradient(-10, -8, 6, 0, 6, 42);
  grad.addColorStop(0, '#c084fc');
  grad.addColorStop(0.6, '#8b5cf6');
  grad.addColorStop(1, '#581c87');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 4, 40, 33, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3b0764';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Green curly Devil Fruit stem
  ctx.strokeStyle = '#4ade80';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-2, -26);
  ctx.quadraticCurveTo(4, -49, 21, -46);
  ctx.quadraticCurveTo(28, -44, 24, -36);
  ctx.stroke();
  ctx.strokeStyle = '#166534';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Signature spiral swirl motifs across the purple fruit
  ctx.strokeStyle = '#3b0764';
  ctx.lineWidth = 2.2;
  const spirals: Array<[number, number, number]> = [
    [-16, -2, 0.72],
    [14, -4, 0.72],
    [-12, 18, 0.65],
    [14, 17, 0.68],
    [0, 5, 0.55],
  ];
  for (const [sx, sy, sc] of spirals) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(sc, sc);
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 3.4; a += 0.35) {
      const r = a * 1.45;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws the Front Keyboard, Touchpad, and Palmrest Deck Texture (`Tampak Depan` reference).
 */
function createTufDeckTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 768;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // 1. Deep charcoal-black brushed metal palmrest & keyboard deck
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#14161b');
  bg.addColorStop(0.5, '#191c22');
  bg.addColorStop(1, '#121418');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine horizontal brushed hairline grain on palmrest & vertical brushed accent on top-right
  ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }

  // 2. Top-edge notched hinge area: 3 crisp status LEDs (left-center) + "TUF GAMING" bar (right-center)
  const ledStates = ['#e2e8f0', '#fbbf24', '#f8fafc'];
  ledStates.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(365 + i * 26, 20, 10, 4);
  });

  // Raised TUF GAMING badge along right-center notch edge
  ctx.fillStyle = '#20242c';
  ctx.fillRect(560, 10, 210, 24);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('T U F   G A M I N G', 665, 22);

  // Diagonal slashed ventilation louvers above keyboard
  ctx.fillStyle = '#0a0c10';
  ctx.fillRect(62, 46, 760, 26);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  for (let vx = 80; vx < 805; vx += 15) {
    ctx.beginPath();
    ctx.moveTo(vx, 50);
    ctx.lineTo(vx + 9, 68);
    ctx.stroke();
  }

  // Hexagonal TUF Power Button (top-right corner above Numpad)
  ctx.fillStyle = '#0c0f14';
  ctx.beginPath();
  ctx.moveTo(920, 44);
  ctx.lineTo(944, 44);
  ctx.lineTo(954, 57);
  ctx.lineTo(944, 70);
  ctx.lineTo(920, 70);
  ctx.lineTo(910, 57);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Power icon inside hex button
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(932, 57, 5, -Math.PI * 0.25, Math.PI * 1.25);
  ctx.moveTo(932, 51);
  ctx.lineTo(932, 56);
  ctx.stroke();

  // 3. Recessed Keyboard Well (Black keys with white backlit outlines + frosted translucent WASD)
  ctx.fillStyle = '#090b0f';
  roundRectPath(ctx, 44, 88, 936, 336, 8);
  ctx.fill();
  ctx.strokeStyle = '#262b35';
  ctx.lineWidth = 2;
  ctx.stroke();

  const rows = 6;
  const colsMain = 15;
  const keyW = 42;
  const keyH = 42;
  const gap = 5.5;
  const startX = 58;
  const startY = 102;

  const keyLabelsRow1 = ['ESC', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', 'PRT', 'DEL'];
  const keyLabelsRow2 = ['~', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', 'BKSP', ''];
  const keyLabelsRow3 = ['TAB', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\', ''];
  const keyLabelsRow4 = ['CAPS', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", 'ENTER', '', ''];
  const keyLabelsRow5 = ['SHIFT', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', 'SHIFT', '', '▲', ''];
  const allRows = [keyLabelsRow1, keyLabelsRow2, keyLabelsRow3, keyLabelsRow4, keyLabelsRow5];

  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < colsMain; k++) {
      // Wide spacebar region on row 5
      if (r === 5 && k >= 3 && k <= 8) continue;
      // Wide Backspace / Enter merged regions
      if (r === 1 && k === 14) continue;
      if (r === 3 && k === 13) continue;
      if (r === 4 && k === 12) continue;

      let kw = keyW;
      if (r === 1 && k === 13) kw = keyW * 2 + gap;
      if (r === 3 && k === 12) kw = keyW * 2 + gap;
      if (r === 4 && k === 11) kw = keyW * 2 + gap;

      const kx = startX + k * (keyW + gap);
      const ky = startY + r * (keyH + gap);

      // Frosted translucent white-gray WASD keycaps (W = r2,k2; A = r3,k1; S = r3,k2; D = r3,k3)
      const isWasd =
        (r === 2 && k === 2) ||
        (r === 3 && (k === 1 || k === 2 || k === 3));

      ctx.fillStyle = isWasd ? '#d8dde6' : '#151820';
      roundRectPath(ctx, kx, ky, kw, keyH, 4);
      ctx.fill();

      ctx.strokeStyle = isWasd ? '#f8fafc' : 'rgba(226, 232, 240, 0.72)';
      ctx.lineWidth = isWasd ? 2.2 : 1.1;
      ctx.stroke();

      // Key legend text
      let label = '';
      if (r < 5) label = allRows[r][k] ?? '';
      else if (k === 0) label = 'CTRL';
      else if (k === 1) label = 'FN';
      else if (k === 2) label = '❖';
      else if (k === 9) label = 'ALT';
      else if (k === 10) label = 'FN';
      else if (k === 11) label = 'CTRL';
      else if (k === 12) label = '◄';
      else if (k === 13) label = '▼';
      else if (k === 14) label = '►';

      if (label) {
        ctx.fillStyle = isWasd ? '#0f172a' : '#f1f5f9';
        ctx.font = isWasd
          ? '900 17px "Plus Jakarta Sans", sans-serif'
          : label.length > 2
            ? '700 9px "IBM Plex Mono", monospace'
            : '700 13px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, kx + kw * 0.5, ky + keyH * 0.5);
      }
    }

    // Spacebar
    if (r === 5) {
      const sx = startX + 3 * (keyW + gap);
      const sw = 6 * (keyW + gap) - gap;
      const sy = startY + 5 * (keyH + gap);
      ctx.fillStyle = '#151820';
      roundRectPath(ctx, sx, sy, sw, keyH, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Dedicated Numpad on right (4 columns)
    const numLabels = [
      ['NUM', '/', '*', '-'],
      ['7', '8', '9', '+'],
      ['4', '5', '6', ''],
      ['1', '2', '3', 'ENT'],
      ['0', '', '.', ''],
    ];
    if (r >= 1 && r <= 5) {
      const nr = r - 1;
      for (let nk = 0; nk < 4; nk++) {
        if (nr === 2 && nk === 3) continue; // tall + key
        if (nr === 4 && (nk === 1 || nk === 3)) continue; // wide 0 / tall ENT
        let nkw = 38;
        let nkh = keyH;
        if (nr === 1 && nk === 3) nkh = keyH * 2 + gap;
        if (nr === 3 && nk === 3) nkh = keyH * 2 + gap;
        if (nr === 4 && nk === 0) nkw = 38 * 2 + 5;

        const nx = 786 + nk * (38 + 5);
        const ny = startY + r * (keyH + gap);
        ctx.fillStyle = '#151820';
        roundRectPath(ctx, nx, ny, nkw, nkh, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.68)';
        ctx.lineWidth = 1.0;
        ctx.stroke();

        const nLbl = numLabels[nr]?.[nk] ?? '';
        if (nLbl) {
          ctx.fillStyle = '#e2e8f0';
          ctx.font = nLbl.length > 2 ? '700 9px "IBM Plex Mono", monospace' : '700 13px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(nLbl, nx + nkw * 0.5, ny + nkh * 0.5);
        }
      }
    }
  }

  // 4. Touchpad with Twin Physical Mouse Click Buttons (FA506 Signature)
  const tpX = 304;
  const tpY = 456;
  const tpW = 296;
  const tpH = 228;
  const btnH = 44;

  // Touchpad surface
  ctx.fillStyle = '#1b1f27';
  roundRectPath(ctx, tpX, tpY, tpW, tpH - btnH, 5);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Left & Right Physical Click Buttons
  const halfW = (tpW - 4) * 0.5;
  ctx.fillStyle = '#20252f';
  roundRectPath(ctx, tpX, tpY + tpH - btnH + 4, halfW, btnH - 4, 3);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  roundRectPath(ctx, tpX + halfW + 4, tpY + tpH - btnH + 4, halfW, btnH - 4, 3);
  ctx.fill();
  ctx.stroke();

  // 5. Left Palmrest: Custom Purple Gomu Gomu Devil Fruit Sticker + Small Square White Sticker
  drawDevilFruitSticker(ctx, 168, 578, 1.32);

  // Small white/red square badge right beside left edge of touchpad
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(250, 622, 42, 46);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(250, 622, 42, 46);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(255, 627, 14, 14);
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(272, 627, 14, 14);
  ctx.fillStyle = '#334155';
  ctx.fillRect(255, 646, 31, 4);
  ctx.fillRect(255, 654, 24, 4);

  // 6. Right Palmrest: Official "ASUS TUF GAMING A15 | dts" Feature Sticker + Ryzen Badge
  const stX = 630;
  const stY = 472;
  const stW = 290;
  const stH = 176;
  ctx.fillStyle = '#0e1117';
  roundRectPath(ctx, stX, stY, stW, stH, 6);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ASUS TUF GAMING A15', stX + 16, stY + 26);

  // Orange "dts" mark
  ctx.fillStyle = '#f97316';
  ctx.font = '900 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('dts', stX + 236, stY + 26);

  // 2x3 feature icon badges matching real TUF palmrest sticker
  const badgeLabels = [
    ['144Hz', 'DISPLAY'],
    ['RGB', 'BACKLIT'],
    ['MIL-STD', '810H'],
    ['DUAL', 'FAN'],
    ['ADAPTIVE', 'SYNC'],
    ['DTS:X', 'ULTRA'],
  ];
  for (let bi = 0; bi < 6; bi++) {
    const col = bi % 3;
    const row = Math.floor(bi / 3);
    const bx = stX + 18 + col * 90;
    const by = stY + 52 + row * 56;
    ctx.fillStyle = '#1e293b';
    roundRectPath(ctx, bx, by, 78, 44, 4);
    ctx.fill();
    ctx.strokeStyle = bi === 1 ? '#f97316' : '#475569';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 10px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(badgeLabels[bi][0], bx + 39, by + 16);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 8px "IBM Plex Mono", monospace';
    ctx.fillText(badgeLabels[bi][1], bx + 39, by + 31);
  }

  // Bottom-right Ryzen / RTX metallic foil badge
  ctx.fillStyle = '#1c1f26';
  ctx.fillRect(928, 608, 56, 56);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(928, 608, 56, 56);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(928, 650, 56, 14);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 11px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('RYZEN', 956, 628);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  return tex;
}

/**
 * Draws the sculpted matte/brushed black TUF Gaming A15 Rear Lid Texture (`Tampak Belakang` reference):
 * - Diagonal brushed charcoal-black aluminum finish
 * - Signature X-trapezoid architectural grooves
 * - Honeycomb micro-dot textured side flanks & bottom corner wings
 * - White-bordered red/black "YouNoob" sticker centered above the glossy TUF emblem
 */
function createTufRearLidTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 768;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // 1. Deep dark brushed charcoal-black aluminum base
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1e2127');
  grad.addColorStop(0.45, '#14161b');
  grad.addColorStop(1, '#101216');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Diagonal brushed aluminum hairlines (upper-left to lower-right sheen)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.026)';
  ctx.lineWidth = 1;
  for (let d = -h; d < w + h; d += 4) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + h * 0.75, h);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Honeycomb micro-dot textured side wing triangles (< on left, > on right)
  const drawHoneycombFlank = (isRight: boolean) => {
    ctx.save();
    ctx.beginPath();
    if (!isRight) {
      ctx.moveTo(0, 120);
      ctx.lineTo(320, 465);
      ctx.lineTo(150, 768);
      ctx.lineTo(0, 768);
    } else {
      ctx.moveTo(w, 120);
      ctx.lineTo(w - 320, 465);
      ctx.lineTo(w - 150, 768);
      ctx.lineTo(w, 768);
    }
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = '#0c0e12';
    ctx.fillRect(0, 0, w, h);

    // Subtle micro-dot honeycomb stipple pattern
    ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
    const stepX = 11;
    const stepY = 9;
    const startX = isRight ? w - 340 : 0;
    const endX = isRight ? w : 340;
    for (let ry = 115; ry < h; ry += stepY) {
      const shift = Math.floor(ry / stepY) % 2 === 0 ? 0 : stepX * 0.5;
      for (let rx = startX; rx < endX; rx += stepX) {
        ctx.fillRect(rx + shift, ry, 3, 3);
      }
    }
    ctx.restore();
  };
  drawHoneycombFlank(false);
  drawHoneycombFlank(true);

  // 3. Signature TUF FA506 X-Trapezoid Grooves (sculpted dark shadow + crisp bevel highlight)
  const drawSeam = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(203, 213, 225, 0.24)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1 + 2);
    ctx.lineTo(x2, y2 + 2);
    ctx.stroke();
  };

  // Upper diagonal inward grooves
  drawSeam(24, 125, 325, 468);
  drawSeam(w - 24, 125, w - 325, 468);
  // Central horizontal trapezoid bridge seam
  drawSeam(325, 468, w - 325, 468);
  // Lower diagonal outward grooves
  drawSeam(325, 468, 130, h - 10);
  drawSeam(w - 325, 468, w - 130, h - 10);

  // 4. Custom "You [Noob]" White-Bordered Sticker (Upper-Center of Rear Lid)
  const sy = 152;
  ctx.save();
  ctx.translate(w * 0.5, sy);

  // White die-cut vinyl sticker outline
  ctx.fillStyle = '#f8fafc';
  roundRectPath(ctx, -148, -42, 296, 84, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Left word "You" (black bold condensed)
  ctx.fillStyle = '#0f1115';
  ctx.font = '900 54px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('You', -80, 2);

  // Right red YouTube-style rounded badge containing white "Noob"
  ctx.fillStyle = '#ef231c';
  roundRectPath(ctx, -18, -32, 156, 64, 18);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 50px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Noob', 60, 2);
  ctx.restore();

  // 5. Center Glossy Dark TUF Wing Graphic Underlay (3D crest sits right over this)
  ctx.save();
  ctx.translate(w * 0.5, 345);
  ctx.fillStyle = '#090a0d';
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.32)';
  ctx.lineWidth = 2.5;
  // Left wing blade
  ctx.beginPath();
  ctx.moveTo(-14, -44);
  ctx.lineTo(-96, -54);
  ctx.lineTo(-84, 16);
  ctx.lineTo(-14, 58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Center vertical stem
  ctx.beginPath();
  ctx.moveTo(-10, -48);
  ctx.lineTo(10, -48);
  ctx.lineTo(10, 62);
  ctx.lineTo(0, 70);
  ctx.lineTo(-10, 62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Right wing F-blade
  ctx.beginPath();
  ctx.moveTo(14, -44);
  ctx.lineTo(96, -54);
  ctx.lineTo(90, -16);
  ctx.lineTo(42, -12);
  ctx.lineTo(42, 4);
  ctx.lineTo(80, 4);
  ctx.lineTo(74, 24);
  ctx.lineTo(14, 58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  return tex;
}

/**
 * Draws the Bottom Display Bezel Chin matching the front reference photo:
 * - Left corner: Orange-bordered "144Hz | Adaptive SYNC" hexagonal sticker
 * - Center: Subtle dark-gloss "ASUS" logo
 */
function createTufDisplayChinTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 80;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0d0f13';
  ctx.fillRect(0, 0, w, h);

  // Subtle bottom-left "144Hz | Adaptive SYNC" corner sticker
  ctx.save();
  ctx.translate(22, 16);
  ctx.fillStyle = '#181310';
  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(188, 0);
  ctx.lineTo(196, 24);
  ctx.lineTo(188, 48);
  ctx.lineTo(8, 48);
  ctx.lineTo(0, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 22px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('144Hz', 14, 25);

  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(92, 10, 2, 28);

  ctx.fillStyle = '#fdba74';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Adaptive', 102, 17);
  ctx.font = '800 13px "IBM Plex Mono", monospace';
  ctx.fillText('SYNC', 102, 34);
  ctx.restore();

  // Centered dark metallic "ASUS" logo
  ctx.fillStyle = '#475569';
  ctx.font = '900 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A S U S', w * 0.5, h * 0.52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAniso);
  return tex;
}

export function createTufGamingA15SharedResources(
  maxAniso: number
): {
  mainResources: TufGamingA15Resources;
  companionResources: TufGamingA15Resources;
  disposeAll: () => void;
} {
  const deckTexture = createTufDeckTexture(maxAniso);
  const rearLidTexture = createTufRearLidTexture(maxAniso);
  const chinTexture = createTufDisplayChinTexture(maxAniso);

  const shared: TufGamingA15Resources = {
    deckTexture,
    rearLidTexture,
    chinTexture,
    dispose: () => {},
  };

  return {
    mainResources: shared,
    companionResources: shared,
    disposeAll: () => {
      deckTexture.dispose();
      rearLidTexture.dispose();
      chinTexture.dispose();
    },
  };
}

export interface BuildTufA15Options {
  screenMaterial: THREE.Material;
  scale: number;
  targetId: 'main-laptop' | 'left-laptop' | 'right-laptop';
  resources: TufGamingA15Resources;
  withHdmiHub?: boolean;
  conduitLinkMat?: THREE.Material;
}

/**
 * Builds the extruded 3-piece sculpted TUF Wing Crest for the rear lid (`Tampak Belakang`).
 */
function buildSculptedTufWingCrest(
  scale: number,
  matGlossBlackChrome: THREE.Material
): THREE.Group {
  const crest = new THREE.Group();

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: 0.0024 * scale,
    bevelEnabled: true,
    bevelThickness: 0.0008 * scale,
    bevelSize: 0.0008 * scale,
    bevelSegments: 2,
  };

  const sx = 0.000445 * scale;
  const sy = 0.000362 * scale;

  const leftShape = new THREE.Shape();
  leftShape.moveTo(-14 * sx, 44 * sy);
  leftShape.lineTo(-96 * sx, 54 * sy);
  leftShape.lineTo(-84 * sx, -16 * sy);
  leftShape.lineTo(-14 * sx, -58 * sy);
  leftShape.closePath();

  const centerShape = new THREE.Shape();
  centerShape.moveTo(-10 * sx, 48 * sy);
  centerShape.lineTo(10 * sx, 48 * sy);
  centerShape.lineTo(10 * sx, -60 * sy);
  centerShape.lineTo(0, -70 * sy);
  centerShape.lineTo(-10 * sx, -60 * sy);
  centerShape.closePath();

  const rightShape = new THREE.Shape();
  rightShape.moveTo(14 * sx, 44 * sy);
  rightShape.lineTo(96 * sx, 54 * sy);
  rightShape.lineTo(90 * sx, 16 * sy);
  rightShape.lineTo(42 * sx, 12 * sy);
  rightShape.lineTo(42 * sx, -4 * sy);
  rightShape.lineTo(80 * sx, -4 * sy);
  rightShape.lineTo(74 * sx, -24 * sy);
  rightShape.lineTo(14 * sx, -58 * sy);
  rightShape.closePath();

  for (const shp of [leftShape, centerShape, rightShape]) {
    const geo = new THREE.ExtrudeGeometry(shp, extrudeSettings);
    const mesh = new THREE.Mesh(geo, matGlossBlackChrome);
    mesh.rotation.y = Math.PI; // protrude toward -Z (rear of lid)
    crest.add(mesh);
  }

  return crest;
}

/**
 * Builds the ASUS TUF Gaming A15 (FA506) 3D model matching both Front & Back user references:
 * - Tampak Depan: Deep matte/brushed charcoal chassis, frosted white-gray WASD keycaps,
 *   full numpad, two-button touchpad, Gomu Gomu Devil Fruit & TUF A15 dts palmrest stickers,
 *   144Hz Adaptive SYNC corner badge, ASUS chin, raised webcam tab + top rubber bumpers.
 * - Tampak Belakang: Brushed black X-trapezoid lid with honeycomb flanks, "YouNoob" sticker,
 *   sculpted 3D glossy TUF wing emblem, trapezoid bottom notch, and dual honeycomb rear exhaust vents.
 */
export function buildTufGamingA15Laptop(opts: BuildTufA15Options): THREE.Group {
  const {
    screenMaterial,
    scale,
    targetId,
    resources,
    withHdmiHub = false,
    conduitLinkMat,
  } = opts;

  const grp = new THREE.Group();

  const baseW = 0.46 * scale;
  const baseD = 0.32 * scale;
  const baseH = 0.024 * scale;
  const lidH = 0.278 * scale;
  const lidThick = 0.011 * scale;

  // Distinct PBR roughness & metalness between adjacent parts (>= 0.25 roughness spread)
  const matChassisMatte = new THREE.MeshStandardMaterial({
    color: 0x15171c,
    roughness: 0.6,
    metalness: 0.2,
  });
  const matBrushedDark = new THREE.MeshStandardMaterial({
    color: 0x1d2026,
    roughness: 0.42,
    metalness: 0.56,
  });
  const matGlossTufCrest = new THREE.MeshStandardMaterial({
    color: 0x0b0d11,
    roughness: 0.14,
    metalness: 0.92,
  });
  const matRubberBumper = new THREE.MeshStandardMaterial({
    color: 0x090b0e,
    roughness: 0.88,
    metalness: 0.04,
  });
  const matDeckTop = new THREE.MeshStandardMaterial({
    map: resources.deckTexture,
    roughness: 0.46,
    metalness: 0.22,
  });
  const matRearLidFace = new THREE.MeshStandardMaterial({
    map: resources.rearLidTexture,
    roughness: 0.38,
    metalness: 0.54,
  });
  const matChin = new THREE.MeshStandardMaterial({
    map: resources.chinTexture,
    roughness: 0.44,
    metalness: 0.18,
  });

  // 1. Lower Chassis Base + Rubber Feet
  const footGeo = new THREE.BoxGeometry(0.038 * scale, 0.004 * scale, 0.018 * scale);
  for (const fx of [-baseW * 0.42, baseW * 0.42]) {
    for (const fz of [-baseD * 0.38, baseD * 0.42]) {
      const foot = new THREE.Mesh(footGeo, matRubberBumper);
      foot.position.set(fx, 0.002 * scale, fz);
      grp.add(foot);
    }
  }

  const baseBody = new THREE.Mesh(
    new THREE.BoxGeometry(baseW, baseH, baseD),
    matChassisMatte
  );
  baseBody.position.set(0, baseH * 0.5 + 0.004 * scale, 0.015 * scale);
  baseBody.castShadow = true;
  baseBody.receiveShadow = true;
  grp.add(baseBody);

  // Detailed Top Keyboard & Palmrest Deck Plane (Tampak Depan)
  const deckPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(baseW * 0.98, baseD * 0.96),
    matDeckTop
  );
  deckPlane.rotation.x = -Math.PI / 2;
  deckPlane.position.set(0, baseH + 0.0048 * scale, 0.015 * scale);
  grp.add(deckPlane);

  // Subtle chamfered front palmrest lip
  const frontLip = new THREE.Mesh(
    new THREE.BoxGeometry(baseW * 0.95, baseH * 0.42, 0.012 * scale),
    matBrushedDark
  );
  frontLip.position.set(0, baseH * 0.38, 0.015 * scale + baseD * 0.5);
  grp.add(frontLip);

  // Status LEDs visible at rear-center notch
  const ledColors = [0xf8fafc, 0xf59e0b, 0xe2e8f0];
  ledColors.forEach((hex, idx) => {
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.007 * scale, 0.003 * scale, 0.004 * scale),
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 1.5,
      })
    );
    led.position.set((-0.018 + idx * 0.014) * scale, baseH + 0.004 * scale, 0.015 * scale - baseD * 0.45);
    grp.add(led);
  });

  // 2. Tampak Belakang Lower Exhaust: Dual Honeycomb Hexagonal Exhaust Grilles + Center Notch
  const rearZ = 0.015 * scale - baseD * 0.5;
  for (const side of [-1, 1]) {
    // Deep black recessed exhaust cavity
    const ventRecess = new THREE.Mesh(
      new THREE.BoxGeometry(baseW * 0.32, baseH * 0.82, 0.014 * scale),
      matRubberBumper
    );
    ventRecess.position.set(side * baseW * 0.3, baseH * 0.5 + 0.003 * scale, rearZ - 0.001 * scale);

    // Outer contoured exhaust frame
    const ventBezel = new THREE.Mesh(
      new THREE.BoxGeometry(baseW * 0.34, baseH * 0.92, 0.008 * scale),
      matChassisMatte
    );
    ventBezel.position.set(side * baseW * 0.3, baseH * 0.5 + 0.003 * scale, rearZ + 0.002 * scale);
    grp.add(ventBezel, ventRecess);

    // Honeycomb hexagonal exhaust lattice struts (crossed diagonal ribs forming hex cells)
    for (let hIdx = -3; hIdx <= 3; hIdx++) {
      const cellX = side * baseW * 0.3 + hIdx * 0.019 * scale;
      const ribA = new THREE.Mesh(
        new THREE.BoxGeometry(0.0035 * scale, baseH * 0.78, 0.012 * scale),
        matBrushedDark
      );
      ribA.position.set(cellX, baseH * 0.5 + 0.003 * scale, rearZ - 0.006 * scale);
      ribA.rotation.z = 0.52;

      const ribB = new THREE.Mesh(
        new THREE.BoxGeometry(0.0035 * scale, baseH * 0.78, 0.012 * scale),
        matBrushedDark
      );
      ribB.position.set(cellX, baseH * 0.5 + 0.003 * scale, rearZ - 0.006 * scale);
      ribB.rotation.z = -0.52;

      grp.add(ribA, ribB);
    }

    // Side I/O & side cooling grille
    const sideVent = new THREE.Mesh(
      new THREE.BoxGeometry(0.007 * scale, baseH * 0.55, baseD * 0.24),
      matRubberBumper
    );
    sideVent.position.set(side * (baseW * 0.5 + 0.001), baseH * 0.5 + 0.003 * scale, rearZ + baseD * 0.2);
    grp.add(sideVent);
  }

  // Central Trapezoid Hinge Shelf & Twin Hinges
  const rearCenterNotch = new THREE.Mesh(
    new THREE.BoxGeometry(baseW * 0.28, baseH * 0.88, 0.022 * scale),
    matBrushedDark
  );
  rearCenterNotch.position.set(0, baseH * 0.5 + 0.003 * scale, rearZ + 0.002 * scale);
  grp.add(rearCenterNotch);

  for (const hx of [-baseW * 0.33, baseW * 0.33]) {
    const hinge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0075 * scale, 0.0075 * scale, 0.052 * scale, 10),
      matChassisMatte
    );
    hinge.rotation.z = Math.PI / 2;
    hinge.position.set(hx, baseH + 0.006 * scale, rearZ + 0.022 * scale);
    grp.add(hinge);
  }

  // 3. Hinged Display Lid
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, baseH + 0.006 * scale, rearZ + 0.026 * scale);
  lidPivot.rotation.x = -0.3;

  // Outer charcoal-black metallic lid shell
  const lidShell = new THREE.Mesh(
    new THREE.BoxGeometry(baseW, lidH, lidThick),
    matBrushedDark
  );
  lidShell.position.set(0, lidH * 0.5, 0);
  lidShell.castShadow = true;
  lidPivot.add(lidShell);

  // Tampak Belakang: Brushed Black X-Trapezoid Lid + Honeycomb Flanks + YouNoob Sticker
  const rearLidFace = new THREE.Mesh(
    new THREE.PlaneGeometry(baseW * 0.992, lidH * 0.992),
    matRearLidFace
  );
  rearLidFace.rotation.y = Math.PI;
  rearLidFace.position.set(0, lidH * 0.5, -lidThick * 0.5 - 0.0008);
  lidPivot.add(rearLidFace);

  // Tampak Belakang: Sculpted 3D Glossy Black-Chrome TUF Wing Emblem
  const tufCrest3D = buildSculptedTufWingCrest(scale, matGlossTufCrest);
  tufCrest3D.position.set(0, lidH * 0.55, -lidThick * 0.5 - 0.0012);
  lidPivot.add(tufCrest3D);

  // Tampak Depan: Slim Matte Black Display Bezel Surround
  const bezelFrame = new THREE.Mesh(
    new THREE.PlaneGeometry(baseW * 0.985, lidH * 0.985),
    matRubberBumper
  );
  bezelFrame.position.set(0, lidH * 0.5, lidThick * 0.5 + 0.0006);
  lidPivot.add(bezelFrame);

  // Bottom Bezel Chin with "144Hz | Adaptive SYNC" left corner sticker + "ASUS" center logo
  const chinPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(baseW * 0.96, lidH * 0.1),
    matChin
  );
  chinPlane.position.set(0, lidH * 0.056, lidThick * 0.5 + 0.0014);
  lidPivot.add(chinPlane);

  // Signature Top Center Webcam Notch Tab + Twin Side Top Rubber Bumpers (matching front & back photos)
  const webcamTab = new THREE.Mesh(
    new THREE.BoxGeometry(0.088 * scale, 0.01 * scale, lidThick * 1.06),
    matBrushedDark
  );
  webcamTab.position.set(0, lidH + 0.003 * scale, 0);
  const camLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0028 * scale, 0.0028 * scale, 0.003 * scale, 10),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.88 })
  );
  camLens.rotation.x = Math.PI / 2;
  camLens.position.set(0, lidH - 0.003 * scale, lidThick * 0.5 + 0.0016);
  lidPivot.add(webcamTab, camLens);

  for (const bx of [-baseW * 0.33, baseW * 0.33]) {
    const topBumper = new THREE.Mesh(
      new THREE.BoxGeometry(0.044 * scale, 0.004 * scale, lidThick * 0.92),
      matRubberBumper
    );
    topBumper.position.set(bx, lidH + 0.0018 * scale, 0);
    lidPivot.add(topBumper);
  }

  // Active 15.6" 16:9 Live Screen Plane
  const screenPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(baseW * 0.945, lidH * 0.83),
    screenMaterial
  );
  screenPlane.position.set(0, lidH * 0.535, lidThick * 0.5 + 0.0018);
  lidPivot.add(screenPlane);

  grp.add(lidPivot);

  // 4. Optional HDMI/DisplayPort Transmitter Hub & Link Cable for Center Main Host Laptop
  if (withHdmiHub) {
    const linkMat =
      conduitLinkMat ??
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.0,
      });
    const hub = new THREE.Mesh(
      new THREE.BoxGeometry(0.105, 0.022, 0.14),
      matBrushedDark
    );
    hub.position.set(baseW * 0.66, 0.012, -0.04);
    const linkLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.012, 0.03),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 1.8,
      })
    );
    linkLed.position.set(baseW * 0.66, 0.025, -0.01);

    const cablePlug = new THREE.Mesh(
      new THREE.BoxGeometry(0.024, 0.014, 0.02),
      matChassisMatte
    );
    cablePlug.position.set(baseW * 0.51, 0.012, -0.05);
    const cableSeg1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.012, 0.016),
      linkMat
    );
    cableSeg1.position.set(baseW * 0.56, 0.011, -0.05);
    const cableSeg2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.012, 0.2),
      linkMat
    );
    cableSeg2.position.set(baseW * 0.66, 0.01, -0.18);
    grp.add(hub, linkLed, cablePlug, cableSeg1, cableSeg2);
  }

  grp.traverse((o) => {
    o.userData.isWindowsVideotron = true;
    o.userData.consoleTarget = targetId;
  });

  return grp;
}
