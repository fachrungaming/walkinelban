import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  MEZZANINE_MODULE_MAP,
  MEZZANINE_MODULES,
  MezzanineModelKind,
  MezzanineModuleSpec,
} from '../data/mezzanineCatalog';
import {
  HologramScale,
  MezzanineDrawerTab,
  MezzaninePresetId,
  MezzanineWallTheme,
  SerialLogEntry,
  Floor1AlertItem,
} from '../store/useMezzanineStore';

export const MEZZANINE_DECK_Y = 3.55;
export const MEZZANINE_EYE_Y = MEZZANINE_DECK_Y + 1.65; // 5.20m

export type MezzanineTargetId =
  | 'mz_eq_01'
  | 'mz_eq_02'
  | 'mz_eq_03'
  | 'mz_eq_04'
  | 'mz_eq_05'
  | 'hud_left'
  | 'hud_center'
  | 'hud_right';

export interface MezzanineTargetMeta {
  id: MezzanineTargetId;
  code: string;
  title_id: string;
  title_en: string;
  sub_id: string;
  sub_en: string;
  tab: MezzanineDrawerTab;
}

export const MEZZANINE_TARGET_META: Record<MezzanineTargetId, MezzanineTargetMeta> = {
  mz_eq_01: {
    id: 'mz_eq_01',
    code: 'MZ-EQ-01',
    title_id: 'Rig Aktuator Robotik & Sensor Batas',
    title_en: 'Robotic Actuator & Limit Sensor Rig',
    sub_id: 'Klik untuk uji interlock aktuator & Serial CLI',
    sub_en: 'Click to test mechanical interlock & Serial CLI',
    tab: 'serial',
  },
  mz_eq_02: {
    id: 'mz_eq_02',
    code: 'MZ-EQ-02',
    title_id: 'Konsol Supervisor PA & IP-PBX',
    title_en: 'PA & IP-PBX Supervisor Console',
    sub_id: 'Klik untuk routing zona PA & status trunk IP-PBX',
    sub_en: 'Click for PA zone routing & IP-PBX trunk status',
    tab: 'supervisor',
  },
  mz_eq_03: {
    id: 'mz_eq_03',
    code: 'MZ-EQ-03',
    title_id: 'Terminal Master Serial / CLI & Firmware',
    title_en: 'Master Serial / CLI & Firmware Terminal',
    sub_id: 'Klik untuk membuka terminal SERIAL > & Verify/Upload',
    sub_en: 'Click to open SERIAL > terminal & Verify/Upload',
    tab: 'serial',
  },
  mz_eq_04: {
    id: 'mz_eq_04',
    code: 'MZ-EQ-04',
    title_id: 'Monitor Telemetri VMS, FIDS & Cisco VLAN',
    title_en: 'VMS, FIDS & Cisco VLAN Telemetry Monitor',
    sub_id: 'Klik untuk memantau alarm Lantai 1 & switch VLAN',
    sub_en: 'Click to monitor Floor 1 alarms & VLAN switches',
    tab: 'supervisor',
  },
  mz_eq_05: {
    id: 'mz_eq_05',
    code: 'MZ-EQ-05',
    title_id: 'Proyektor Hologram 3D Komponen',
    title_en: '3D Component Hologram Projector Pad',
    sub_id: 'Klik untuk atur skala hologram (Z) atau pilih modul',
    sub_en: 'Click to adjust hologram scale (Z) or pick module',
    tab: 'inventory',
  },
  hud_left: {
    id: 'hud_left',
    code: 'HUD-LEFT',
    title_id: 'Panel Inventori ELBAN & IoT',
    title_en: 'ELBAN & IoT Inventory Panel',
    sub_id: 'Klik untuk memilih & Equip modul ke Showcase 3D',
    sub_en: 'Click to select & Equip modules to 3D Showcase',
    tab: 'inventory',
  },
  hud_center: {
    id: 'hud_center',
    code: 'HUD-CENTER',
    title_id: 'Showcase Komponen 3D Resolusi Tinggi',
    title_en: 'High-Res 3D Component Showcase',
    sub_id: 'Klik untuk melihat detail konektor & modul terpasang',
    sub_en: 'Click to inspect equipped module & connectors',
    tab: 'inventory',
  },
  hud_right: {
    id: 'hud_right',
    code: 'HUD-RIGHT',
    title_id: 'Panel Diagnostik Sinyal & Skematik',
    title_en: 'Signal & Schematic Diagnostics Panel',
    sub_id: 'Klik untuk osiloskop sinyal real-time & Disconnect',
    sub_en: 'Click for real-time oscilloscope & Disconnect',
    tab: 'diagnostics',
  },
};

export const MEZZANINE_CAMERA_PRESETS: Record<
  MezzaninePresetId,
  {
    pos: { x: number; y: number; z: number };
    lookAt: { x: number; y: number; z: number };
  }
> = {
  l1_videotron: {
    pos: { x: 0, y: 1.9, z: 16.4 },
    lookAt: { x: 0, y: 3.1, z: 10.6 },
  },
  l2_overview: {
    pos: { x: 0, y: 5.5, z: -10.5 },
    lookAt: { x: 0, y: 4.85, z: -2.2 },
  },
  l2_left_panel: {
    pos: { x: 1.15, y: 5.52, z: -9.5 },
    lookAt: { x: 2.75, y: 5.75, z: -7.15 },
  },
  l2_center_showcase: {
    pos: { x: 0, y: 5.45, z: -9.2 },
    lookAt: { x: 0, y: 5.65, z: -6.38 },
  },
  l2_right_diagnostics: {
    pos: { x: -1.15, y: 5.52, z: -9.5 },
    lookAt: { x: -2.75, y: 5.75, z: -7.15 },
  },
};

export interface MezzanineSyncPayload {
  equippedDeviceId: string | null;
  selectedCandidateId: string;
  hologramScale: HologramScale;
  showFloatingPanels: boolean;
  show3DLabels: boolean;
  wallTheme: MezzanineWallTheme;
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
}

export interface MezzanineDeckHandle {
  root: THREE.Group;
  deckFloorMesh: THREE.Mesh;
  interactiveGroup: THREE.Group;
  collisionBoxesFloor1: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  syncState: (state: MezzanineSyncPayload) => void;
  tick: (elapsed: number, delta: number, isVisible: boolean) => void;
  setLightsNightMode: (isNight: boolean) => void;
  dispose: () => void;
}

function mergeNonIndexed(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const prepared = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(prepared, false);
  for (const g of prepared) g.dispose();
  return merged;
}

function makeTransformedBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rotX = 0,
  rotY = 0,
  rotZ = 0
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rotX !== 0) g.rotateX(rotX);
  if (rotY !== 0) g.rotateY(rotY);
  if (rotZ !== 0) g.rotateZ(rotZ);
  g.translate(x, y, z);
  return g;
}

function tagInteractive(obj: THREE.Object3D, targetId: MezzanineTargetId): void {
  obj.traverse((c) => {
    c.userData.mezzanineTarget = targetId;
  });
}

function createSpatialLabelSprite(
  code: string,
  subtitle: string,
  accentColor: string
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 144);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 120, 22);
  ctx.fill();

  ctx.lineWidth = 5;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.font = '700 30px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(code, 256, 58);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.22, 0.34, 1);
  return sprite;
}

function buildComponent3DMesh(
  kind: MezzanineModelKind,
  hologramStyle: boolean,
  accentHex: string
): THREE.Group {
  const grp = new THREE.Group();
  const accent = new THREE.Color(accentHex);

  const coreMat = hologramStyle
    ? new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    : new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.35,
        metalness: 0.72,
      });

  const wireOrDetailMat = hologramStyle
    ? new THREE.MeshBasicMaterial({
        color: 0x67e8f9,
        wireframe: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
      })
    : new THREE.MeshStandardMaterial({
        color: accent,
        emissive: accent,
        emissiveIntensity: 0.55,
        roughness: 0.25,
        metalness: 0.5,
      });

  const metalMat = hologramStyle
    ? wireOrDetailMat
    : new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.28,
        metalness: 0.85,
      });

  if (kind === 'xray_scanner') {
    const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.28), coreMat);
    const armV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.24), coreMat);
    armV.position.set(-0.2, 0.16, 0);
    grp.add(pcb, armV);
    for (let i = -3; i <= 3; i++) {
      const diode = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.18), wireOrDetailMat);
      diode.position.set(i * 0.055 + 0.04, 0.04, 0);
      grp.add(diode);
    }
  } else if (kind === 'wtmd_hhmd') {
    for (let side of [-0.18, 0.18]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.22), coreMat);
      panel.position.set(side, 0, 0);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 8, 20), wireOrDetailMat);
      loop.rotation.y = Math.PI / 2;
      loop.position.set(side * 0.85, 0, 0);
      grp.add(panel, loop);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.18), metalMat);
    bridge.position.y = 0.22;
    grp.add(bridge);
  } else if (kind === 'pabx_ippbx') {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.04), coreMat);
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.03), wireOrDetailMat);
    chip.position.set(0, 0.02, 0.03);
    const rfid = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 16), metalMat);
    rfid.rotation.x = Math.PI / 2;
    rfid.position.set(-0.13, -0.06, 0.03);
    grp.add(board, chip, rfid);
  } else if (kind === 'ups_power') {
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.035), coreMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 8, 24), wireOrDetailMat);
    ring.position.set(0, 0.02, 0.03);
    const relayA = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.04), metalMat);
    relayA.position.set(-0.14, -0.07, 0.03);
    const relayB = relayA.clone();
    relayB.position.x = 0.14;
    grp.add(card, ring, relayA, relayB);
  } else if (kind === 'pas_system') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.28), coreMat);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.02), wireOrDetailMat);
    grille.position.set(0, 0, 0.15);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 16), metalMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, 0.14, 0);
    grp.add(chassis, grille, cone);
  } else if (kind === 'fids_telemetry') {
    const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 24), coreMat);
    clockFace.rotation.x = Math.PI / 2;
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 10, 24), wireOrDetailMat);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.18, 8), metalMat);
    ant.position.set(0, 0.24, 0);
    grp.add(clockFace, bezel, ant);
  } else if (kind === 'switch_server') {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.11, 0.32), coreMat);
    grp.add(blade);
    for (let i = -3; i <= 3; i++) {
      const sfp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.04), wireOrDetailMat);
      sfp.position.set(i * 0.062, 0, 0.17);
      grp.add(sfp);
    }
  } else {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.06, 16), metalMat);
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.06), coreMat);
    arm1.position.set(0, 0.14, 0);
    arm1.rotation.z = -0.25;
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.05), wireOrDetailMat);
    arm2.position.set(0.12, 0.24, 0);
    grp.add(base, arm1, arm2);
  }

  return grp;
}

export function createMezzanineDeck(maxAniso: number): MezzanineDeckHandle {
  const root = new THREE.Group();
  const interactiveGroup = new THREE.Group();
  root.add(interactiveGroup);

  const Y0 = MEZZANINE_DECK_Y;
  const aniso = Math.min(8, maxAniso);

  // Shared PBR Materials (low draw calls, cohesive industrial-cyberpunk palette)
  const matSteel = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.38,
    metalness: 0.78,
  });
  const matDeckSurface = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.48,
    metalness: 0.42,
  });
  const matConsoleBody = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.36,
    metalness: 0.58,
  });
  const matConsoleTrim = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.1,
    roughness: 0.25,
  });
  const matGlassRailing = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const matWallBase = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    metalness: 0.2,
  });
  const matNeonCyan = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.65,
    roughness: 0.2,
  });
  const matNeonMagenta = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });

  // ==================== 1. MERGED STATIC STRUCTURE (DECK, COLUMNS, STAIRS, RAILING POSTS) ====================
  const steelGeos: THREE.BufferGeometry[] = [];

  // 4 Structural Columns anchored to Floor 1 (clear of intro path & Floor 1 equipment)
  const colH = Y0 - 0.1;
  for (const cx of [-6.2, 6.2]) {
    for (const cz of [-11.1, -5.2]) {
      steelGeos.push(makeTransformedBox(0.28, colH, 0.28, cx, colH / 2, cz));
    }
  }

  // Main Mezzanine Deck Perimeter Steel Beams + Under-Deck Cross Joists
  steelGeos.push(makeTransformedBox(12.8, 0.22, 0.24, 0, Y0 - 0.11, -5.22));
  steelGeos.push(makeTransformedBox(12.8, 0.22, 0.24, 0, Y0 - 0.11, -11.28));
  steelGeos.push(makeTransformedBox(0.24, 0.22, 6.2, -6.28, Y0 - 0.11, -8.25));
  steelGeos.push(makeTransformedBox(0.24, 0.22, 6.2, 6.28, Y0 - 0.11, -8.25));
  for (let bx = -4.2; bx <= 4.21; bx += 2.1) {
    steelGeos.push(makeTransformedBox(0.14, 0.18, 5.9, bx, Y0 - 0.12, -8.25));
  }

  // Railing Stanchions & Top Handrails (South z = -5.28, East x = +6.32, West x = -6.32 partial)
  for (let rx = -6.2; rx <= 6.21; rx += 1.55) {
    steelGeos.push(makeTransformedBox(0.055, 1.04, 0.055, rx, Y0 + 0.52, -5.28));
  }
  steelGeos.push(makeTransformedBox(12.7, 0.06, 0.075, 0, Y0 + 1.04, -5.28)); // South top rail
  for (let rz = -11.1; rz <= -5.28; rz += 1.45) {
    steelGeos.push(makeTransformedBox(0.055, 1.04, 0.055, 6.32, Y0 + 0.52, rz));
  }
  steelGeos.push(makeTransformedBox(0.075, 0.06, 6.0, 6.32, Y0 + 1.04, -8.24)); // East top rail
  for (let rz = -9.1; rz <= -5.28; rz += 1.25) {
    steelGeos.push(makeTransformedBox(0.055, 1.04, 0.055, -6.32, Y0 + 0.52, rz));
  }
  steelGeos.push(makeTransformedBox(0.075, 0.06, 3.9, -6.32, Y0 + 1.04, -7.23)); // West partial top rail

  // West Flank Staircase (14 steps from z = -5.1 y=0 up to z = -10.7 y=Y0, x = -7.65..-6.45)
  const steps = 14;
  const stairStartZ = -5.15;
  const stairEndZ = -10.55;
  const stepSpanZ = (stairEndZ - stairStartZ) / steps;
  const stepH = Y0 / steps;
  const stairWidth = 1.15;
  const stairCenterX = -7.02;

  for (let i = 0; i < steps; i++) {
    const sy = (i + 0.5) * stepH;
    const sz = stairStartZ + (i + 0.5) * stepSpanZ;
    steelGeos.push(makeTransformedBox(stairWidth, 0.08, Math.abs(stepSpanZ) + 0.06, stairCenterX, sy, sz));
  }
  // Stair top landing bridge onto Mezzanine west deck (z = -10.7..-9.4, x = -7.65..-6.35)
  steelGeos.push(makeTransformedBox(1.3, 0.14, 1.45, -7.0, Y0 - 0.07, -10.25));
  // Diagonal stair stringer beams + outer handrail
  const stairLen = Math.hypot(stairEndZ - stairStartZ, Y0);
  const stairPitch = Math.atan2(Y0, Math.abs(stairEndZ - stairStartZ));
  const midZ = (stairStartZ + stairEndZ) * 0.5;
  const midY = Y0 * 0.5;
  steelGeos.push(makeTransformedBox(0.08, 0.16, stairLen, -7.62, midY - 0.08, midZ, stairPitch));
  steelGeos.push(makeTransformedBox(0.08, 0.16, stairLen, -6.42, midY - 0.08, midZ, stairPitch));
  steelGeos.push(makeTransformedBox(0.05, 0.05, stairLen, -7.62, midY + 0.96, midZ, stairPitch));
  // Outer stair guardrail posts
  for (let p = 0; p <= 4; p++) {
    const t = p / 4;
    steelGeos.push(
      makeTransformedBox(0.045, 1.0, 0.045, -7.62, t * Y0 + 0.5, THREE.MathUtils.lerp(stairStartZ, stairEndZ, t))
    );
  }

  const mergedSteelMesh = new THREE.Mesh(mergeNonIndexed(steelGeos), matSteel);
  mergedSteelMesh.castShadow = true;
  mergedSteelMesh.receiveShadow = true;
  root.add(mergedSteelMesh);

  // Walkable Mezzanine Deck Slab (clickable to walk on L2)
  const deckFloorMesh = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.16, 6.0), matDeckSurface);
  deckFloorMesh.position.set(0, Y0 - 0.08, -8.25);
  deckFloorMesh.receiveShadow = true;
  deckFloorMesh.userData.isMezzanineFloor = true;
  root.add(deckFloorMesh);

  // LED Step Strips along stair nosings & deck safety edge (merged)
  const ledStripGeos: THREE.BufferGeometry[] = [];
  ledStripGeos.push(makeTransformedBox(12.56, 0.025, 0.04, 0, Y0 + 0.015, -5.32));
  for (let i = 1; i < steps; i += 2) {
    const sy = (i + 0.5) * stepH + 0.045;
    const sz = stairStartZ + (i + 0.5) * stepSpanZ;
    ledStripGeos.push(makeTransformedBox(stairWidth - 0.12, 0.018, 0.03, stairCenterX, sy, sz + 0.14));
  }
  const mergedDeckLed = new THREE.Mesh(mergeNonIndexed(ledStripGeos), matConsoleTrim);
  root.add(mergedDeckLed);

  // Transparent Glass Railing Panels (depthWrite: false, zero sorting glitches)
  const southGlass = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.94, 0.035), matGlassRailing);
  southGlass.position.set(0, Y0 + 0.52, -5.28);
  const eastGlass = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.94, 5.86), matGlassRailing);
  eastGlass.position.set(6.32, Y0 + 0.52, -8.24);
  const westGlass = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.94, 3.82), matGlassRailing);
  westGlass.position.set(-6.32, Y0 + 0.52, -7.23);
  root.add(southGlass, eastGlass, westGlass);

  // ==================== 2. MODULAR REAR & FLANK WALLS (CYBERPUNK / STANDARD THEME) ====================
  const rearWall = new THREE.Mesh(new THREE.BoxGeometry(12.7, 3.48, 0.14), matWallBase);
  rearWall.position.set(0, Y0 + 1.74, -11.48);
  const eastWingWall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.48, 2.2), matWallBase);
  eastWingWall.position.set(6.34, Y0 + 1.74, -10.35);
  root.add(rearWall, eastWingWall);

  // Double Neon Horizontal Lines (Cyan + Magenta) supporting theme switching
  const neonCyanGeos: THREE.BufferGeometry[] = [
    makeTransformedBox(12.4, 0.055, 0.04, 0, Y0 + 2.85, -11.39),
    makeTransformedBox(0.04, 0.055, 2.0, 6.26, Y0 + 2.85, -10.35),
  ];
  const neonMagentaGeos: THREE.BufferGeometry[] = [
    makeTransformedBox(12.4, 0.045, 0.04, 0, Y0 + 0.58, -11.39),
    makeTransformedBox(0.04, 0.045, 2.0, 6.26, Y0 + 0.58, -10.35),
  ];
  const neonCyanMesh = new THREE.Mesh(mergeNonIndexed(neonCyanGeos), matNeonCyan);
  const neonMagentaMesh = new THREE.Mesh(mergeNonIndexed(neonMagentaGeos), matNeonMagenta);
  root.add(neonCyanMesh, neonMagentaMesh);

  // Mezzanine Overhead Soft Task Lights
  const mzLightL = new THREE.PointLight(0x38bdf8, 8, 12, 1.5);
  mzLightL.position.set(2.4, Y0 + 3.1, -8.2);
  const mzLightR = new THREE.PointLight(0xfde68a, 8, 12, 1.5);
  mzLightR.position.set(-2.4, Y0 + 3.1, -8.2);
  root.add(mzLightL, mzLightR);

  // ==================== 3. CURVED OPERATOR CONSOLE & ERGONOMIC CHAIR ====================
  // 5 smoothly curved console segments facing the operator (at z ~ -9.6 looking South +Z)
  const stationPositions: Array<{
    id: MezzanineTargetId;
    x: number;
    z: number;
    rotY: number;
  }> = [
    { id: 'mz_eq_01', x: 3.1, z: -7.35, rotY: Math.PI + 0.34 },
    { id: 'mz_eq_02', x: 1.55, z: -6.82, rotY: Math.PI + 0.17 },
    { id: 'mz_eq_03', x: 0.0, z: -6.62, rotY: Math.PI },
    { id: 'mz_eq_04', x: -1.55, z: -6.82, rotY: Math.PI - 0.17 },
    { id: 'mz_eq_05', x: -3.1, z: -7.35, rotY: Math.PI - 0.34 },
  ];

  const deskGeos: THREE.BufferGeometry[] = [];
  const deskTrimGeos: THREE.BufferGeometry[] = [];
  for (const st of stationPositions) {
    // Tabletop slab (y = Y0 + 0.78)
    deskGeos.push(makeTransformedBox(1.58, 0.07, 0.96, st.x, Y0 + 0.78, st.z, 0, st.rotY, 0));
    // Under-desk pedestal & privacy shroud
    deskGeos.push(makeTransformedBox(1.44, 0.74, 0.24, st.x, Y0 + 0.37, st.z, 0, st.rotY, 0));
    // Glowing cyan bevel trim along front edge facing operator
    const trimOffX = Math.sin(st.rotY) * 0.48;
    const trimOffZ = Math.cos(st.rotY) * 0.48;
    deskTrimGeos.push(
      makeTransformedBox(1.56, 0.028, 0.025, st.x + trimOffX, Y0 + 0.78, st.z + trimOffZ, 0, st.rotY, 0)
    );
  }
  const mergedDesk = new THREE.Mesh(mergeNonIndexed(deskGeos), matConsoleBody);
  mergedDesk.castShadow = true;
  mergedDesk.receiveShadow = true;
  const mergedDeskTrim = new THREE.Mesh(mergeNonIndexed(deskTrimGeos), matConsoleTrim);
  root.add(mergedDesk, mergedDeskTrim);

  // Ergonomic Operator Chair centered behind MZ-EQ-03 facing South (+Z)
  const chairGeos: THREE.BufferGeometry[] = [
    makeTransformedBox(0.54, 0.08, 0.52, 0, Y0 + 0.48, -8.35), // seat cushion
    makeTransformedBox(0.46, 0.62, 0.07, 0, Y0 + 0.84, -8.62, -0.1), // backrest
    makeTransformedBox(0.08, 0.42, 0.08, 0, Y0 + 0.24, -8.35), // stem
    makeTransformedBox(0.56, 0.05, 0.08, 0, Y0 + 0.04, -8.35), // star base X
    makeTransformedBox(0.08, 0.05, 0.56, 0, Y0 + 0.04, -8.35), // star base Z
    makeTransformedBox(0.06, 0.22, 0.34, -0.3, Y0 + 0.62, -8.38), // armrest L
    makeTransformedBox(0.06, 0.22, 0.34, 0.3, Y0 + 0.62, -8.38), // armrest R
  ];
  const chairMesh = new THREE.Mesh(mergeNonIndexed(chairGeos), matSteel);
  chairMesh.castShadow = true;
  root.add(chairMesh);

  const DESK_TOP_Y = Y0 + 0.815;

  // ==================== 4. FIVE DESK-MOUNTED STATIONS (MZ-EQ-01 .. MZ-EQ-05) ====================
  const labelSprites: THREE.Sprite[] = [];

  const registerLabel = (parent: THREE.Object3D, code: string, sub: string, yOffset: number, hex: string) => {
    const sp = createSpatialLabelSprite(code, sub, hex);
    sp.position.set(0, yOffset, 0);
    parent.add(sp);
    labelSprites.push(sp);
  };

  // --- MZ-EQ-01: Robotic Actuator & Sensor Rig (Operator Left: x = +3.1) ---
  const eq1Group = new THREE.Group();
  eq1Group.position.set(stationPositions[0].x, DESK_TOP_Y, stationPositions[0].z);
  eq1Group.rotation.y = stationPositions[0].rotY;

  const rigBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.46), matSteel);
  rigBase.position.y = 0.03;
  const armPivot = new THREE.Group();
  armPivot.position.set(-0.14, 0.06, 0);
  const armTurret = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 16), matConsoleBody);
  armTurret.position.y = 0.07;
  const armBoom = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.28, 0.065), matSteel);
  armBoom.position.set(0, 0.24, 0);
  armBoom.rotation.z = -0.28;
  const armForearm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.055), matConsoleTrim);
  armForearm.position.set(0.14, 0.35, 0);
  armPivot.add(armTurret, armBoom, armForearm);

  const limitPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.08), matConsoleBody);
  limitPost.position.set(0.2, 0.18, 0);
  const limitLedMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 0.9,
  });
  const limitLed = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), limitLedMat);
  limitLed.position.set(0.2, 0.39, 0);
  eq1Group.add(rigBase, armPivot, limitPost, limitLed);
  tagInteractive(eq1Group, 'mz_eq_01');
  registerLabel(eq1Group, 'MZ-EQ-01', 'Robotic Actuator', 0.72, '#ec4899');
  interactiveGroup.add(eq1Group);

  // --- MZ-EQ-02: PA & IP-PBX Supervisor Console (x = +1.55) ---
  const eq2Canvas = document.createElement('canvas');
  eq2Canvas.width = 1024;
  eq2Canvas.height = 1024;
  const eq2Tex = new THREE.CanvasTexture(eq2Canvas);
  eq2Tex.colorSpace = THREE.SRGBColorSpace;
  eq2Tex.anisotropy = aniso;

  const eq2Group = new THREE.Group();
  eq2Group.position.set(stationPositions[1].x, DESK_TOP_Y, stationPositions[1].z);
  eq2Group.rotation.y = stationPositions[1].rotY;

  const mixerBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.48), matConsoleBody);
  mixerBody.position.set(0, 0.06, 0.06);
  mixerBody.rotation.x = 0.22;
  const eq2ScreenFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.44, 0.04), matSteel);
  eq2ScreenFrame.position.set(0, 0.34, -0.14);
  eq2ScreenFrame.rotation.x = -0.12;
  const eq2ScreenFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.38),
    new THREE.MeshBasicMaterial({ map: eq2Tex })
  );
  eq2ScreenFace.position.set(0, 0.34, -0.118);
  eq2ScreenFace.rotation.x = -0.12;
  const faderGeos: THREE.BufferGeometry[] = [];
  for (let f = -3; f <= 3; f++) {
    faderGeos.push(makeTransformedBox(0.035, 0.03, 0.12, f * 0.11, 0.12, 0.08, 0.22));
  }
  const fadersMesh = new THREE.Mesh(mergeNonIndexed(faderGeos), matConsoleTrim);
  const micStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.26, 8), matSteel);
  micStalk.position.set(-0.36, 0.22, 0.14);
  micStalk.rotation.x = 0.35;
  eq2Group.add(mixerBody, eq2ScreenFrame, eq2ScreenFace, fadersMesh, micStalk);
  tagInteractive(eq2Group, 'mz_eq_02');
  registerLabel(eq2Group, 'MZ-EQ-02', 'PA & IP-PBX', 0.78, '#f59e0b');
  interactiveGroup.add(eq2Group);

  // --- MZ-EQ-03: Master Serial / CLI & Firmware Terminal (Center: x = 0) ---
  const eq3Canvas = document.createElement('canvas');
  eq3Canvas.width = 1024;
  eq3Canvas.height = 1024;
  const eq3Tex = new THREE.CanvasTexture(eq3Canvas);
  eq3Tex.colorSpace = THREE.SRGBColorSpace;
  eq3Tex.anisotropy = aniso;

  const eq3Group = new THREE.Group();
  eq3Group.position.set(stationPositions[2].x, DESK_TOP_Y, stationPositions[2].z);
  eq3Group.rotation.y = stationPositions[2].rotY;

  const kbDeck = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.24), matConsoleBody);
  kbDeck.position.set(0, 0.025, 0.16);
  kbDeck.rotation.x = 0.08;
  const kbKeys = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.014, 0.18), matConsoleTrim);
  kbKeys.position.set(0, 0.044, 0.16);
  kbKeys.rotation.x = 0.08;

  const cliStand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.3, 0.08), matSteel);
  cliStand.position.set(0, 0.15, -0.18);
  const cliFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 0.045), matSteel);
  cliFrame.position.set(0, 0.38, -0.14);
  const cliFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.46),
    new THREE.MeshBasicMaterial({ map: eq3Tex })
  );
  cliFace.position.set(0, 0.38, -0.115);
  eq3Group.add(kbDeck, kbKeys, cliStand, cliFrame, cliFace);
  tagInteractive(eq3Group, 'mz_eq_03');
  registerLabel(eq3Group, 'MZ-EQ-03', 'Serial / CLI', 0.84, '#22c55e');
  interactiveGroup.add(eq3Group);

  // --- MZ-EQ-04: VMS, FIDS & Network Telemetry Monitor (x = -1.55) ---
  const eq4Canvas = document.createElement('canvas');
  eq4Canvas.width = 1024;
  eq4Canvas.height = 1024;
  const eq4Tex = new THREE.CanvasTexture(eq4Canvas);
  eq4Tex.colorSpace = THREE.SRGBColorSpace;
  eq4Tex.anisotropy = aniso;

  const eq4Group = new THREE.Group();
  eq4Group.position.set(stationPositions[3].x, DESK_TOP_Y, stationPositions[3].z);
  eq4Group.rotation.y = stationPositions[3].rotY;

  const vmsStand = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.32, 0.1), matSteel);
  vmsStand.position.set(0, 0.16, -0.14);
  const vmsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.5, 0.045), matSteel);
  vmsFrame.position.set(0, 0.38, -0.1);
  const vmsFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.0, 0.44),
    new THREE.MeshBasicMaterial({ map: eq4Tex })
  );
  vmsFace.position.set(0, 0.38, -0.075);
  eq4Group.add(vmsStand, vmsFrame, vmsFace);
  tagInteractive(eq4Group, 'mz_eq_04');
  registerLabel(eq4Group, 'MZ-EQ-04', 'VMS · FIDS · VLAN', 0.84, '#38bdf8');
  interactiveGroup.add(eq4Group);

  // --- MZ-EQ-05: 3D Hologram Projector Pad (Operator Right: x = -3.1) ---
  const eq5Group = new THREE.Group();
  eq5Group.position.set(stationPositions[4].x, DESK_TOP_Y, stationPositions[4].z);
  eq5Group.rotation.y = stationPositions[4].rotY;

  const padBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.07, 28), matSteel);
  padBase.position.y = 0.035;
  const padGlowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.28, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  padGlowRing.rotation.x = -Math.PI / 2;
  padGlowRing.position.y = 0.073;

  const orbitalRing1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.3, 0.008, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
  );
  orbitalRing1.position.y = 0.36;
  orbitalRing1.rotation.x = 1.1;

  const orbitalRing2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.007, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.62 })
  );
  orbitalRing2.position.y = 0.36;
  orbitalRing2.rotation.y = 0.8;

  const holoModelAnchor = new THREE.Group();
  holoModelAnchor.position.y = 0.36;

  eq5Group.add(padBase, padGlowRing, orbitalRing1, orbitalRing2, holoModelAnchor);
  tagInteractive(eq5Group, 'mz_eq_05');
  registerLabel(eq5Group, 'MZ-EQ-05', '3D Hologram Pad', 0.82, '#38bdf8');
  interactiveGroup.add(eq5Group);

  // ==================== 5. FLOATING 3-PANEL HOLOGRAPHIC HUD ====================
  const floatingHudGroup = new THREE.Group();
  interactiveGroup.add(floatingHudGroup);

  const hudLeftCanvas = document.createElement('canvas');
  hudLeftCanvas.width = 1024;
  hudLeftCanvas.height = 1024;
  const hudLeftTex = new THREE.CanvasTexture(hudLeftCanvas);
  hudLeftTex.colorSpace = THREE.SRGBColorSpace;
  hudLeftTex.anisotropy = aniso;

  const hudCenterCanvas = document.createElement('canvas');
  hudCenterCanvas.width = 1024;
  hudCenterCanvas.height = 1024;
  const hudCenterTex = new THREE.CanvasTexture(hudCenterCanvas);
  hudCenterTex.colorSpace = THREE.SRGBColorSpace;
  hudCenterTex.anisotropy = aniso;

  const hudRightCanvas = document.createElement('canvas');
  hudRightCanvas.width = 1024;
  hudRightCanvas.height = 1024;
  const hudRightTex = new THREE.CanvasTexture(hudRightCanvas);
  hudRightTex.colorSpace = THREE.SRGBColorSpace;
  hudRightTex.anisotropy = aniso;

  const createHudPanel = (
    targetId: MezzanineTargetId,
    pos: [number, number, number],
    rotY: number,
    tex: THREE.CanvasTexture,
    labelCode: string,
    labelSub: string,
    accent: string
  ) => {
    const grp = new THREE.Group();
    grp.position.set(pos[0], pos[1], pos[2]);
    grp.rotation.y = rotY;

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(2.14, 1.32, 0.03),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.72,
        roughness: 0.25,
        metalness: 0.6,
      })
    );
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(2.04, 1.24),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.94 })
    );
    face.position.z = 0.018;

    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(2.14, 0.035, 0.04),
      new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.3 })
    );
    topBar.position.y = 0.66;

    grp.add(frame, face, topBar);
    tagInteractive(grp, targetId);
    registerLabel(grp, labelCode, labelSub, 0.88, accent);
    floatingHudGroup.add(grp);
    return grp;
  };

  createHudPanel('hud_left', [2.65, Y0 + 2.25, -7.1], Math.PI + 0.34, hudLeftTex, 'LEFT HUD', 'ELBAN & IoT Inventory', '#06b6d4');
  const centerHudGroup = createHudPanel(
    'hud_center',
    [0, Y0 + 2.25, -6.38],
    Math.PI,
    hudCenterTex,
    'CENTER HUD',
    '3D Component Showcase',
    '#ffdb00'
  );
  createHudPanel('hud_right', [-2.65, Y0 + 2.25, -7.1], Math.PI - 0.34, hudRightTex, 'RIGHT HUD', 'Signal & Schematic', '#ec4899');

  // Physical 3D rotating showcase stage mounted right in front of Center HUD
  const centerModelAnchor = new THREE.Group();
  centerModelAnchor.position.set(0, -0.04, 0.32);
  centerModelAnchor.scale.setScalar(1.15);
  centerHudGroup.add(centerModelAnchor);

  // ==================== 6. CANVAS TEXTURE REDRAW HELPERS ====================
  let currentEquippedId: string | null = '__init__';
  let currentModelBuiltId: string | null = '__init__';
  let cachedState: MezzanineSyncPayload | null = null;
  let lastWaveRedrawMs = 0;

  const rebuildProjected3DModels = (modId: string | null, scale: HologramScale) => {
    if (modId !== currentModelBuiltId) {
      currentModelBuiltId = modId;
      while (holoModelAnchor.children.length > 0) {
        holoModelAnchor.remove(holoModelAnchor.children[0]);
      }
      while (centerModelAnchor.children.length > 0) {
        centerModelAnchor.remove(centerModelAnchor.children[0]);
      }
      if (modId && MEZZANINE_MODULE_MAP[modId]) {
        const mod = MEZZANINE_MODULE_MAP[modId];
        holoModelAnchor.add(buildComponent3DMesh(mod.modelKind, true, mod.accentHex));
        centerModelAnchor.add(buildComponent3DMesh(mod.modelKind, false, mod.accentHex));
      }
    }

    const active = Boolean(modId) && scale > 0;
    holoModelAnchor.visible = active;
    orbitalRing1.visible = active;
    orbitalRing2.visible = active;
    if (scale > 0) {
      holoModelAnchor.scale.setScalar(scale);
    }
    centerModelAnchor.visible = Boolean(modId);
  };

  const redrawLeftHud = (s: MezzanineSyncPayload) => {
    const ctx = hudLeftCanvas.getContext('2d')!;
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, 1024, 1024);

    ctx.fillStyle = '#06b6d4';
    ctx.fillRect(0, 0, 1024, 14);
    ctx.fillStyle = '#67e8f9';
    ctx.font = '700 32px "IBM Plex Mono", monospace';
    ctx.fillText('ELBAN & IoT INVENTORY', 42, 74);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 22px "IBM Plex Mono", monospace';
    ctx.fillText('LEFT HUD · SELECT MODULE TO EQUIP', 42, 110);

    MEZZANINE_MODULES.forEach((mod, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 40 + col * 484;
      const y = 148 + row * 182;
      const w = 460;
      const h = 160;
      const isEquipped = s.equippedDeviceId === mod.id;
      const isCandidate = s.selectedCandidateId === mod.id;

      ctx.fillStyle = isEquipped ? 'rgba(6, 182, 212, 0.22)' : 'rgba(30, 41, 59, 0.85)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 16);
      ctx.fill();

      ctx.lineWidth = isEquipped ? 5 : isCandidate ? 3 : 2;
      ctx.strokeStyle = isEquipped ? '#ffdb00' : isCandidate ? '#38bdf8' : '#334155';
      ctx.stroke();

      ctx.fillStyle = mod.accentHex;
      ctx.font = '700 22px "IBM Plex Mono", monospace';
      ctx.fillText(mod.code, x + 22, y + 40);

      if (isEquipped) {
        ctx.fillStyle = '#ffdb00';
        ctx.fillText('EQUIPPED', x + 315, y + 40);
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(mod.name_id.slice(0, 31), x + 22, y + 84);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 20px "IBM Plex Mono", monospace';
      ctx.fillText(`${mod.voltage} · ${mod.frequencyHz}Hz`, x + 22, y + 126);
    });

    ctx.fillStyle = '#ffdb00';
    ctx.beginPath();
    ctx.roundRect(40, 896, 944, 86, 16);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = '800 30px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('+ SELECT / EQUIP  (CLICK PANEL OR USE DRAWER)', 512, 950);
    ctx.textAlign = 'left';

    hudLeftTex.needsUpdate = true;
  };

  const redrawCenterHud = (s: MezzanineSyncPayload) => {
    const ctx = hudCenterCanvas.getContext('2d')!;
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, 1024, 1024);

    ctx.fillStyle = '#ffdb00';
    ctx.fillRect(0, 0, 1024, 14);
    ctx.fillStyle = '#ffdb00';
    ctx.font = '700 32px "IBM Plex Mono", monospace';
    ctx.fillText('3D COMPONENT SHOWCASE', 42, 74);

    const mod: MezzanineModuleSpec | undefined = s.equippedDeviceId
      ? MEZZANINE_MODULE_MAP[s.equippedDeviceId]
      : undefined;

    if (!mod) {
      ctx.fillStyle = '#ef4444';
      ctx.font = '700 40px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('NO DEVICE EQUIPPED', 512, 460);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Pilih modul di Left Panel lalu klik + SELECT / EQUIP', 512, 520);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 24px "IBM Plex Mono", monospace';
      ctx.fillText(`${mod.code} · ${mod.category.toUpperCase()}`, 42, 114);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(mod.name_id, 42, 174);

      // Subtle holographic reticle backdrop behind the real 3D model
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(512, 470, 210, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(512, 470, 140, 0, Math.PI * 2);
      ctx.stroke();

      // Connectors & Protocol Specs at bottom
      ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.beginPath();
      ctx.roundRect(42, 730, 940, 250, 18);
      ctx.fill();
      ctx.fillStyle = '#67e8f9';
      ctx.font = '700 24px "IBM Plex Mono", monospace';
      ctx.fillText(`PROTOCOL: ${mod.protocol}`, 70, 778);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '500 23px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(mod.summary_id.slice(0, 74), 70, 824);
      ctx.fillStyle = '#ffdb00';
      ctx.font = '600 22px "IBM Plex Mono", monospace';
      ctx.fillText(`CONNECTORS: ${mod.connectors.join('  |  ')}`, 70, 882);
      ctx.fillStyle = '#22c55e';
      ctx.fillText(`HOLOGRAM PAD MZ-EQ-05: ${s.hologramScale === 0 ? 'OFF' : `${s.hologramScale.toFixed(1)}x`}`, 70, 938);
    }

    hudCenterTex.needsUpdate = true;
  };

  const redrawRightHud = (s: MezzanineSyncPayload, phase: number) => {
    const ctx = hudRightCanvas.getContext('2d')!;
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, 1024, 1024);

    ctx.fillStyle = '#ec4899';
    ctx.fillRect(0, 0, 1024, 14);
    ctx.fillStyle = '#f472b6';
    ctx.font = '700 32px "IBM Plex Mono", monospace';
    ctx.fillText('SIGNAL & SCHEMATIC DIAGNOSTICS', 42, 74);

    const mod = s.equippedDeviceId ? MEZZANINE_MODULE_MAP[s.equippedDeviceId] : undefined;
    const isConn = s.connectionState !== 'DISCONNECTED' && Boolean(mod);

    ctx.fillStyle = isConn ? '#22c55e' : '#ef4444';
    ctx.font = '700 24px "IBM Plex Mono", monospace';
    ctx.fillText(
      `BUS: ${s.connectionState} · V=${s.voltageReading.toFixed(1)}V · F=${s.waveformFrequencyHz}Hz`,
      42,
      118
    );

    // Oscilloscope grid box
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.roundRect(42, 152, 940, 340, 16);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    for (let gx = 142; gx < 940; gx += 100) {
      ctx.beginPath();
      ctx.moveTo(gx, 152);
      ctx.lineTo(gx, 492);
      ctx.stroke();
    }
    for (let gy = 220; gy < 492; gy += 68) {
      ctx.beginPath();
      ctx.moveTo(42, gy);
      ctx.lineTo(982, gy);
      ctx.stroke();
    }

    // Waveform plot
    ctx.strokeStyle = isConn ? mod?.accentHex ?? '#38bdf8' : '#ef4444';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 52; x <= 972; x += 6) {
      const t = (x - 52) / 920;
      let yNorm = 0;
      if (isConn && mod) {
        const cycles = Math.max(2, s.waveformFrequencyHz * 0.14);
        const a = t * Math.PI * 2 * cycles + phase;
        if (mod.waveform === 'square') {
          yNorm = Math.sin(a) >= 0 ? 0.78 : -0.78;
        } else if (mod.waveform === 'pulse') {
          yNorm = Math.sin(a) > 0.65 ? 0.9 : -0.25;
        } else if (mod.waveform === 'dual_carrier') {
          yNorm = Math.sin(a) * 0.6 + Math.sin(a * 3.1) * 0.35;
        } else {
          yNorm = Math.sin(a) * 0.82;
        }
      }
      const py = 322 - yNorm * 118;
      if (x === 52) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();

    // Block Schematic Diagram
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 24px "IBM Plex Mono", monospace';
    ctx.fillText('BLOCK SCHEMATIC CHAIN', 42, 548);
    const blocks = mod ? mod.schematicBlocks : ['ISOLATED', 'NO CARRIER', 'IDLE BUS', 'DISCONNECTED'];
    blocks.forEach((blk, i) => {
      const bx = 42 + i * 240;
      ctx.fillStyle = isConn ? 'rgba(56, 189, 248, 0.18)' : 'rgba(127, 29, 29, 0.25)';
      ctx.beginPath();
      ctx.roundRect(bx, 574, 212, 118, 14);
      ctx.fill();
      ctx.strokeStyle = isConn ? '#38bdf8' : '#ef4444';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 20px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(blk, bx + 106, 642);
      ctx.textAlign = 'left';

      if (i < 3) {
        ctx.fillStyle = '#ffdb00';
        ctx.font = '700 26px "IBM Plex Mono", monospace';
        ctx.fillText('→', bx + 216, 642);
      }
    });

    // Bottom buttons hint
    ctx.fillStyle = isConn ? '#dc2626' : '#ffdb00';
    ctx.beginPath();
    ctx.roundRect(42, 878, 940, 96, 16);
    ctx.fill();
    ctx.fillStyle = isConn ? '#ffffff' : '#111827';
    ctx.font = '800 30px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(isConn ? 'DISCONNECT BUS  /  INSPECT WAVEFORM' : '+ SELECT / EQUIP MODULE', 512, 938);
    ctx.textAlign = 'left';

    hudRightTex.needsUpdate = true;
  };

  const redrawDeskMonitors = (s: MezzanineSyncPayload) => {
    // MZ-EQ-02 PA & IP-PBX Canvas
    const c2 = eq2Canvas.getContext('2d')!;
    c2.fillStyle = '#090d16';
    c2.fillRect(0, 0, 1024, 1024);
    c2.fillStyle = '#f59e0b';
    c2.fillRect(0, 0, 1024, 18);
    c2.font = '700 36px "IBM Plex Mono", monospace';
    c2.fillText('MZ-EQ-02 · PA & IP-PBX SUPERVISOR', 42, 86);
    c2.fillStyle = '#cbd5e1';
    c2.font = '600 26px "IBM Plex Mono", monospace';
    c2.fillText('BOSCH PRAESENSA + UNIFY OPENSCAPE', 42, 134);

    c2.fillStyle = s.pbxTrunkOnline ? '#22c55e' : '#ef4444';
    c2.font = '700 34px "IBM Plex Mono", monospace';
    c2.fillText(
      s.pbxTrunkOnline
        ? `IP-PBX SIP TRUNK: ONLINE (${s.pbxActiveExtensions} EXT)`
        : 'IP-PBX SIP TRUNK: FAILOVER / DOWN',
      42,
      230
    );

    const zones = ['LOBBY', 'SCP', 'CONCOURSE', 'BAGGAGE', 'RESTRICTED', 'SERVER', 'PERIMETER', 'TOC'];
    zones.forEach((z, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 42 + col * 480;
      const y = 300 + row * 150;
      const active = s.paRoutedZones.includes(z);
      c2.fillStyle = active ? 'rgba(245, 158, 11, 0.25)' : 'rgba(30, 41, 59, 0.75)';
      c2.beginPath();
      c2.roundRect(x, y, 450, 120, 16);
      c2.fill();
      c2.strokeStyle = active ? '#f59e0b' : '#334155';
      c2.lineWidth = 4;
      c2.stroke();
      c2.fillStyle = active ? '#fde68a' : '#94a3b8';
      c2.font = '700 32px "IBM Plex Mono", monospace';
      c2.fillText(`${z}  ${active ? '[ROUTED]' : '[IDLE]'}`, x + 28, y + 72);
    });
    eq2Tex.needsUpdate = true;

    // MZ-EQ-03 Serial / CLI Terminal Canvas
    const c3 = eq3Canvas.getContext('2d')!;
    c3.fillStyle = '#030712';
    c3.fillRect(0, 0, 1024, 1024);
    c3.fillStyle = '#22c55e';
    c3.fillRect(0, 0, 1024, 16);
    c3.font = '700 34px "IBM Plex Mono", monospace';
    c3.fillText(`MZ-EQ-03 · SERIAL CLI (${s.firmwareVersion})`, 38, 80);
    c3.fillStyle = s.verifyPassed ? '#38bdf8' : '#94a3b8';
    c3.font = '600 24px "IBM Plex Mono", monospace';
    c3.fillText(`VERIFY: ${s.verifyPassed ? 'PASSED' : 'PENDING'}  |  ACTUATOR: ${s.actuatorActive ? 'ON' : 'OFF'}`, 38, 126);

    const recentLogs = s.serialLogs.slice(-11);
    recentLogs.forEach((entry, i) => {
      c3.fillStyle =
        entry.tone === 'ok'
          ? '#4ade80'
          : entry.tone === 'warn'
            ? '#f87171'
            : entry.tone === 'cmd'
              ? '#ffdb00'
              : '#cbd5e1';
      c3.font = '500 25px "IBM Plex Mono", monospace';
      c3.fillText(`[${entry.ts}] ${entry.text.slice(0, 50)}`, 38, 200 + i * 70);
    });
    eq3Tex.needsUpdate = true;

    // MZ-EQ-04 VMS, FIDS & Network Telemetry Canvas
    const c4 = eq4Canvas.getContext('2d')!;
    c4.fillStyle = '#090d16';
    c4.fillRect(0, 0, 1024, 1024);
    c4.fillStyle = '#38bdf8';
    c4.fillRect(0, 0, 1024, 16);
    c4.font = '700 34px "IBM Plex Mono", monospace';
    c4.fillText('MZ-EQ-04 · VMS, FIDS & CISCO VLAN TELEMETRY', 38, 82);

    c4.fillStyle = s.ciscoVlanHealthPct > 90 ? '#22c55e' : '#f59e0b';
    c4.font = '700 30px "IBM Plex Mono", monospace';
    c4.fillText(`CISCO CATALYST VLAN HEALTH: ${s.ciscoVlanHealthPct.toFixed(1)}% · FIDS NTP SYNC OK`, 38, 152);

    s.floor1Alerts.slice(0, 4).forEach((al, idx) => {
      const ay = 220 + idx * 185;
      const isAlarm = al.severity === 'ALARM';
      c4.fillStyle = isAlarm ? 'rgba(220, 38, 38, 0.25)' : 'rgba(30, 41, 59, 0.85)';
      c4.beginPath();
      c4.roundRect(38, ay, 948, 155, 16);
      c4.fill();
      c4.strokeStyle = isAlarm ? '#ef4444' : '#38bdf8';
      c4.lineWidth = 4;
      c4.stroke();

      c4.fillStyle = isAlarm ? '#fca5a5' : '#67e8f9';
      c4.font = '700 28px "IBM Plex Mono", monospace';
      c4.fillText(`[${al.ts}] ${al.source} · ${al.severity}`, 64, ay + 54);
      c4.fillStyle = '#f8fafc';
      c4.font = '600 26px "Plus Jakarta Sans", sans-serif';
      c4.fillText(al.message_id.slice(0, 52), 64, ay + 112);
    });
    eq4Tex.needsUpdate = true;
  };

  // ==================== 7. SYNC & ANIMATION LOOP ====================
  const syncState = (state: MezzanineSyncPayload) => {
    cachedState = state;
    floatingHudGroup.visible = state.showFloatingPanels;
    for (const sp of labelSprites) {
      sp.visible = state.show3DLabels;
    }

    // Wall theme swap
    const isCyber = state.wallTheme === 'cyberpunk';
    matWallBase.color.setHex(isCyber ? 0x0f172a : 0x334155);
    matNeonCyan.emissive.setHex(isCyber ? 0x06b6d4 : 0xf59e0b);
    matNeonCyan.color.setHex(isCyber ? 0x67e8f9 : 0xfde68a);
    matNeonCyan.emissiveIntensity = isCyber ? 1.65 : 0.75;
    matNeonMagenta.emissive.setHex(isCyber ? 0xec4899 : 0x94a3b8);
    matNeonMagenta.color.setHex(isCyber ? 0xf472b6 : 0xcbd5e1);
    matNeonMagenta.emissiveIntensity = isCyber ? 1.45 : 0.35;

    // Limit Switch LED state on MZ-EQ-01
    limitLedMat.color.setHex(state.actuatorActive ? 0xef4444 : 0x22c55e);
    limitLedMat.emissive.setHex(state.actuatorActive ? 0xef4444 : 0x22c55e);

    if (currentEquippedId !== state.equippedDeviceId || state.hologramScale !== undefined) {
      currentEquippedId = state.equippedDeviceId;
      rebuildProjected3DModels(state.equippedDeviceId, state.hologramScale);
    }

    redrawLeftHud(state);
    redrawCenterHud(state);
    redrawRightHud(state, 0);
    redrawDeskMonitors(state);
  };

  const tick = (elapsed: number, delta: number, isVisible: boolean) => {
    if (!isVisible) return;

    // 1. Robotic arm actuator smooth motion (MZ-EQ-01)
    const targetArmYaw = cachedState?.actuatorActive ? 0.62 : -0.15;
    armPivot.rotation.y = THREE.MathUtils.damp(armPivot.rotation.y, targetArmYaw, 7.5, delta);

    // 2. Hologram projector & Center Showcase rotation
    if (holoModelAnchor.visible) {
      holoModelAnchor.rotation.y = elapsed * 0.85;
      holoModelAnchor.position.y = 0.36 + Math.sin(elapsed * 2.4) * 0.025;
      orbitalRing1.rotation.z = elapsed * 1.1;
      orbitalRing2.rotation.x = -elapsed * 0.9;
    }
    if (centerModelAnchor.visible) {
      centerModelAnchor.rotation.y = elapsed * 0.55;
    }

    // 3. Throttled oscilloscope waveform animation (~10 Hz only when visible and connected)
    if (
      cachedState &&
      floatingHudGroup.visible &&
      cachedState.connectionState !== 'DISCONNECTED' &&
      cachedState.equippedDeviceId
    ) {
      const now = performance.now();
      if (now - lastWaveRedrawMs > 100) {
        lastWaveRedrawMs = now;
        redrawRightHud(cachedState, elapsed * 4.5);
      }
    }
  };

  const setLightsNightMode = (isNight: boolean) => {
    mzLightL.intensity = isNight ? 18 : 8;
    mzLightR.intensity = isNight ? 16 : 8;
  };

  const dispose = () => {
    eq2Tex.dispose();
    eq3Tex.dispose();
    eq4Tex.dispose();
    hudLeftTex.dispose();
    hudCenterTex.dispose();
    hudRightTex.dispose();
    for (const sp of labelSprites) {
      const mat = sp.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
  };

  return {
    root,
    deckFloorMesh,
    interactiveGroup,
    collisionBoxesFloor1: [
      // 4 Mezzanine structural corner columns
      { minX: -6.45, maxX: -5.95, minZ: -11.35, maxZ: -10.85 },
      { minX: 5.95, maxX: 6.45, minZ: -11.35, maxZ: -10.85 },
      { minX: -6.45, maxX: -5.95, minZ: -5.45, maxZ: -4.95 },
      { minX: 5.95, maxX: 6.45, minZ: -5.45, maxZ: -4.95 },
      // West stair footprint
      { minX: -7.75, maxX: -6.35, minZ: -10.85, maxZ: -5.0 },
    ],
    syncState,
    tick,
    setLightsNightMode,
    dispose,
  };
}
