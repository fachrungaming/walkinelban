import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  MilestoneRenderContext,
  WindowsDesktopState,
  createDefaultWindowsState,
} from '../types/windowsVideotron';
import { MezzanineChairId } from '../types/elban';
import { createTerrazzoFloorTexture } from './proceduralTextures';
import {
  drawCompanionDiagnosticCanvas,
  drawCompanionTelemetryCanvas,
  drawVideotronNoSignalCanvas,
  WindowsVideotronRenderer,
} from './windowsVideotronCanvas';
import {
  buildTufGamingA15Laptop,
  createTufGamingA15SharedResources,
} from './tufGamingLaptop';
import {
  createHologramProjectorStation,
  HOLOGRAM_FLOOR2_COLLIDER,
} from './hologramProjector3D';

import {
  FLOOR1_MIN_X,
  FLOOR1_MAX_X,
  FLOOR1_MIN_Z,
  FLOOR1_MAX_Z,
  FLOOR1_WIDTH,
  FLOOR1_DEPTH,
  FLOOR1_AREA,
  BUILDING_HEIGHT_1X,
  BUILDING_HEIGHT_2X,
  CEILING_UNDERSIDE_2X,
  MEZZANINE_MIN_X,
  MEZZANINE_MAX_X,
  MEZZANINE_MIN_Z,
  MEZZANINE_MAX_Z,
  MEZZANINE_FRONT_MIN_Z,
  MEZZANINE_WING_WIDTH,
  MEZZANINE_WEST_INNER_X,
  MEZZANINE_EAST_INNER_X,
  MEZZANINE_SLAB_THICKNESS,
  MEZZANINE_TOP_Y,
  MEZZANINE_UNDERSIDE_Y,
  MEZZANINE_EYE_Y,
  MEZZANINE_SEATED_EYE_Y,
  LIFT_MIN_X,
  LIFT_MAX_X,
  LIFT_CENTER_X,
  LIFT_MIN_Z,
  LIFT_MAX_Z,
  LIFT_CENTER_Z,
} from './mezzanineConstants';

export {
  FLOOR1_MIN_X,
  FLOOR1_MAX_X,
  FLOOR1_MIN_Z,
  FLOOR1_MAX_Z,
  FLOOR1_WIDTH,
  FLOOR1_DEPTH,
  FLOOR1_AREA,
  BUILDING_HEIGHT_1X,
  BUILDING_HEIGHT_2X,
  CEILING_UNDERSIDE_2X,
  MEZZANINE_MIN_X,
  MEZZANINE_MAX_X,
  MEZZANINE_MIN_Z,
  MEZZANINE_MAX_Z,
  MEZZANINE_FRONT_MIN_Z,
  MEZZANINE_WING_WIDTH,
  MEZZANINE_WEST_INNER_X,
  MEZZANINE_EAST_INNER_X,
  MEZZANINE_SLAB_THICKNESS,
  MEZZANINE_TOP_Y,
  MEZZANINE_UNDERSIDE_Y,
  MEZZANINE_EYE_Y,
  MEZZANINE_SEATED_EYE_Y,
  LIFT_MIN_X,
  LIFT_MAX_X,
  LIFT_CENTER_X,
  LIFT_MIN_Z,
  LIFT_MAX_Z,
  LIFT_CENTER_Z,
};
const LIFT_WIDTH = LIFT_MAX_X - LIFT_MIN_X; // 2.48 m
const LIFT_DEPTH = LIFT_MAX_Z - LIFT_MIN_Z; // 2.48 m
const LIFT_SHAFT_H = 11.2; // leaves 3.12 m clearance below 2x ceiling

// East Wing Side-Entry Staircase (hugging inner edge of East Wing x = 14.40..16.20)
const STAIR_MIN_X = 14.4;
const STAIR_MAX_X = MEZZANINE_EAST_INNER_X; // 16.20 m
const STAIR_CENTER_X = (STAIR_MIN_X + STAIR_MAX_X) * 0.5; // 15.30 m
const STAIR_WIDTH = STAIR_MAX_X - STAIR_MIN_X; // 1.80 m
const STAIR_START_Z = -3.8; // Floor 1 North-East aisle (clear of Server Room)
const STAIR_TOP_LANDING_Z_START = 2.2; // Top landing z = +2.20..+4.00 connects into East Wing
const STAIR_TOP_LANDING_Z_END = 4.0;

export function isPointUnderMezzanine(x: number, z: number): boolean {
  if (z >= MEZZANINE_FRONT_MIN_Z && z <= MEZZANINE_MAX_Z) return true;
  if (z >= MEZZANINE_MIN_Z && z < MEZZANINE_FRONT_MIN_Z) {
    return x <= MEZZANINE_WEST_INNER_X || x >= MEZZANINE_EAST_INNER_X;
  }
  return false;
}

export interface MezzanineStructureHandle {
  root: THREE.Group;
  deckGroup: THREE.Group;
  elevatorInteractiveRoots: THREE.Object3D[];
  videotronInteractiveRoots: THREE.Object3D[];
  hologramInteractiveRoots: THREE.Object3D[];
  videotronScreenMesh: THREE.Mesh;
  collisionBoxesFloor1: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }>;
  isWalkableOnMezzanine: (x: number, z: number) => boolean;
  setElevatorPose: (cabinY: number, l1DoorOpen: number, l2DoorOpen: number) => void;
  updateVideotronScreen: (
    state: WindowsDesktopState,
    elapsedSec: number,
    renderCtx?: MilestoneRenderContext,
    forceRedraw?: boolean
  ) => void;
  updateHologram: (delta: number, elapsedSec: number) => void;
  evaluateHologramPanelClick: (
    target: 'left_panel' | 'right_panel' | 'center_panel',
    uvX: number,
    uvY: number
  ) => void;
  setHdmiConnected: (connected: boolean) => void;
  setLinkHighlight: (active: boolean) => void;
  setNightMode: (isNight: boolean) => void;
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
  rotX = 0
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rotX !== 0) g.rotateX(rotX);
  g.translate(x, y, z);
  return g;
}

function makeWorldTiledSlabGeometry(
  w: number,
  h: number,
  d: number,
  cx: number,
  cy: number,
  cz: number
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(cx, cy, cz);
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  // Match Floor 1 terrazzo tile rhythm (~0.83 tiles per meter) seamlessly across all U-shape slabs
  const tileFreq = 0.83;
  for (let i = 0; i < pos.count; i++) {
    if (norm.getY(i) > 0.5) {
      uv.setXY(i, pos.getX(i) * tileFreq, pos.getZ(i) * tileFreq);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Creates a smooth concave arc surface facing +Z with uniform horizontal UV mapping
 * so Windows desktop content curves cleanly without tearing or aspect distortion.
 */
function createCurvedArcScreenGeometry(
  radius: number,
  height: number,
  arcAngle: number,
  arcOriginZ: number,
  segments: number
): THREE.BufferGeometry {
  const cols = segments + 1;
  const positions = new Float32Array(cols * 2 * 3);
  const normals = new Float32Array(cols * 2 * 3);
  const uvs = new Float32Array(cols * 2 * 2);
  const indices: number[] = [];

  const halfH = height * 0.5;
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const theta = (u - 0.5) * arcAngle;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const x = radius * sinT;
    const z = arcOriginZ - radius * cosT;
    const nx = -sinT;
    const nz = cosT;

    // Bottom vertex (v = 0) and Top vertex (v = 1)
    const idxBot = i * 2;
    const idxTop = idxBot + 1;

    positions[idxBot * 3] = x;
    positions[idxBot * 3 + 1] = -halfH;
    positions[idxBot * 3 + 2] = z;
    normals[idxBot * 3] = nx;
    normals[idxBot * 3 + 1] = 0;
    normals[idxBot * 3 + 2] = nz;
    uvs[idxBot * 2] = u;
    uvs[idxBot * 2 + 1] = 0;

    positions[idxTop * 3] = x;
    positions[idxTop * 3 + 1] = halfH;
    positions[idxTop * 3 + 2] = z;
    normals[idxTop * 3] = nx;
    normals[idxTop * 3 + 1] = 0;
    normals[idxTop * 3 + 2] = nz;
    uvs[idxTop * 2] = u;
    uvs[idxTop * 2 + 1] = 1;

    if (i < segments) {
      const b0 = idxBot;
      const t0 = idxTop;
      const b1 = (i + 1) * 2;
      const t1 = b1 + 1;
      indices.push(b0, b1, t1, b0, t1, t0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Creates a closed curved slim shell (front concave wall, rear convex backplate,
 * top/bottom caps, and left/right slim end-caps) with exact radial thickness (rOuter - rInner).
 */
function createCurvedSlimShellGeometry(
  rInner: number,
  rOuter: number,
  height: number,
  arcAngle: number,
  arcOriginZ: number,
  segments: number
): THREE.BufferGeometry {
  const halfH = height * 0.5;
  const posList: number[] = [];
  const normList: number[] = [];

  const pushTri = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number
  ) => {
    posList.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    normList.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  };

  const pushQuad = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number
  ) => {
    pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz);
    pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz);
  };

  for (let i = 0; i < segments; i++) {
    const t0 = (i / segments - 0.5) * arcAngle;
    const t1 = ((i + 1) / segments - 0.5) * arcAngle;
    const s0 = Math.sin(t0);
    const c0 = Math.cos(t0);
    const s1 = Math.sin(t1);
    const c1 = Math.cos(t1);
    const tMid = (t0 + t1) * 0.5;
    const nxIn = -Math.sin(tMid);
    const nzIn = Math.cos(tMid);

    // Inner (front, +Z concave) corners
    const ix0 = rInner * s0;
    const iz0 = arcOriginZ - rInner * c0;
    const ix1 = rInner * s1;
    const iz1 = arcOriginZ - rInner * c1;

    // Outer (rear, -Z convex) corners
    const ox0 = rOuter * s0;
    const oz0 = arcOriginZ - rOuter * c0;
    const ox1 = rOuter * s1;
    const oz1 = arcOriginZ - rOuter * c1;

    // Front concave face (+Z)
    pushQuad(ix0, -halfH, iz0, ix1, -halfH, iz1, ix1, halfH, iz1, ix0, halfH, iz0, nxIn, 0, nzIn);
    // Rear convex backplate (-Z)
    pushQuad(ox1, -halfH, oz1, ox0, -halfH, oz0, ox0, halfH, oz0, ox1, halfH, oz1, -nxIn, 0, -nzIn);
    // Top cap (+Y)
    pushQuad(ix0, halfH, iz0, ix1, halfH, iz1, ox1, halfH, oz1, ox0, halfH, oz0, 0, 1, 0);
    // Bottom cap (-Y)
    pushQuad(ox0, -halfH, oz0, ox1, -halfH, oz1, ix1, -halfH, iz1, ix0, -halfH, iz0, 0, -1, 0);

    // Left end-cap (-X)
    if (i === 0) {
      pushQuad(ox0, -halfH, oz0, ix0, -halfH, iz0, ix0, halfH, iz0, ox0, halfH, oz0, -c0, 0, -s0);
    }
    // Right end-cap (+X)
    if (i === segments - 1) {
      pushQuad(ix1, -halfH, iz1, ox1, -halfH, oz1, ox1, halfH, oz1, ix1, halfH, iz1, c1, 0, s1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posList, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normList, 3));
  return geo;
}

function createElevatorSignTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(0, 0, 512, 8);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 120, 512, 8);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LIFT AKSES MEZANIN', 256, 58);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 22px "IBM Plex Mono", monospace';
  ctx.fillText('LANTAI 1  ▲ ▼  LANTAI 2', 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

/**
 * Builds the clean, equipment-free U-Shaped Lantai 2 (Mezanin Kosong) at 0.5x Floor 1 area,
 * wrapping around the soaring 2x atrium with safety glass railings, East staircase, and
 * an interactive Panoramic Glass Lift connecting Floor 1 and Floor 2.
 */
export function createEmptyMezzanineStructure(maxAniso: number): MezzanineStructureHandle {
  const root = new THREE.Group();
  const deckGroup = new THREE.Group();
  const elevatorInteractiveRoots: THREE.Object3D[] = [];
  const videotronInteractiveRoots: THREE.Object3D[] = [];
  const aniso = Math.min(8, maxAniso);

  const matSteel = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.36,
    metalness: 0.76,
  });
  const matTrimAluminum = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.82,
  });
  const matSoffit = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.72,
    metalness: 0.08,
  });
  const matGlassRailing = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.1,
    metalness: 0.08,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const matLedStrip = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  });

  // 1. Clean Empty U-Shaped Mezzanine Floor Deck (Exact ~0.5x Floor 1 Area, Zero Equipment)
  const deckTex = createTerrazzoFloorTexture(aniso);
  const matDeckTop = new THREE.MeshPhysicalMaterial({
    map: deckTex,
    roughness: 0.2,
    metalness: 0.05,
    clearcoat: 0.5,
    clearcoatRoughness: 0.16,
    envMapIntensity: 0.8,
  });

  const deckMaterials: THREE.Material[] = [
    matSteel,    // +X
    matSteel,    // -X
    matDeckTop,  // +Y (walkable clean mezzanine floor)
    matSoffit,   // -Y (ceiling soffit for Floor 1 underneath)
    matSteel,    // +Z
    matSteel,    // -Z
  ];

  const slabY = MEZZANINE_TOP_Y - MEZZANINE_SLAB_THICKNESS * 0.5;
  const frontDepth = MEZZANINE_MAX_Z - MEZZANINE_FRONT_MIN_Z; // 9.00 m
  const frontCenterZ = (MEZZANINE_FRONT_MIN_Z + MEZZANINE_MAX_Z) * 0.5; // 12.64 m
  const wingDepth = MEZZANINE_FRONT_MIN_Z - MEZZANINE_MIN_Z; // 19.64 m
  const wingCenterZ = (MEZZANINE_MIN_Z + MEZZANINE_FRONT_MIN_Z) * 0.5; // -1.68 m

  // Split Front Cross-Bridge cleanly around the Elevator shaft opening (x: -9.64..-7.16, z: 11.80..14.28)
  const slabDefs: Array<[number, number, number, number, number]> = [
    // Front West Strip (x: -22.60 .. -9.64)
    [LIFT_MIN_X - MEZZANINE_MIN_X, frontDepth, (MEZZANINE_MIN_X + LIFT_MIN_X) * 0.5, frontCenterZ, 0],
    // Front East Strip (x: -7.16 .. +22.60)
    [MEZZANINE_MAX_X - LIFT_MAX_X, frontDepth, (LIFT_MAX_X + MEZZANINE_MAX_X) * 0.5, frontCenterZ, 0],
    // Front North-of-Lift Bridge (x: -9.64 .. -7.16, z: 8.14 .. 11.80)
    [LIFT_WIDTH, LIFT_MIN_Z - MEZZANINE_FRONT_MIN_Z, LIFT_CENTER_X, (MEZZANINE_FRONT_MIN_Z + LIFT_MIN_Z) * 0.5, 0],
    // Front South-of-Lift Bridge (x: -9.64 .. -7.16, z: 14.28 .. 17.14)
    [LIFT_WIDTH, MEZZANINE_MAX_Z - LIFT_MAX_Z, LIFT_CENTER_X, (LIFT_MAX_Z + MEZZANINE_MAX_Z) * 0.5, 0],
    // West Wing Arm (x: -22.60 .. -16.20, z: -11.50 .. +8.14)
    [MEZZANINE_WING_WIDTH, wingDepth, MEZZANINE_MIN_X + MEZZANINE_WING_WIDTH * 0.5, wingCenterZ, 0],
    // East Wing Arm (x: +16.20 .. +22.60, z: -11.50 .. +8.14)
    [MEZZANINE_WING_WIDTH, wingDepth, MEZZANINE_MAX_X - MEZZANINE_WING_WIDTH * 0.5, wingCenterZ, 0],
    // Top Stair Landing Pad (x: 14.40 .. 16.20, z: 2.20 .. 4.00) connecting staircase to East Wing
    [STAIR_WIDTH, STAIR_TOP_LANDING_Z_END - STAIR_TOP_LANDING_Z_START, STAIR_CENTER_X, (STAIR_TOP_LANDING_Z_START + STAIR_TOP_LANDING_Z_END) * 0.5, 0],
  ];

  for (const [w, d, cx, cz] of slabDefs) {
    const slab = new THREE.Mesh(
      makeWorldTiledSlabGeometry(w, MEZZANINE_SLAB_THICKNESS, d, cx, slabY, cz),
      deckMaterials
    );
    slab.castShadow = true;
    slab.receiveShadow = true;
    slab.userData.isMezzanineFloor = true;
    deckGroup.add(slab);
  }
  root.add(deckGroup);

  // Subtle architectural fascia trim tracing the inner U-shaped atrium edge
  const trimGeos: THREE.BufferGeometry[] = [
    // Front inner edge (x: -16.20 .. +16.20, z: 8.12)
    makeTransformedBox(MEZZANINE_EAST_INNER_X - MEZZANINE_WEST_INNER_X, 0.06, 0.06, 0, MEZZANINE_TOP_Y - 0.02, MEZZANINE_FRONT_MIN_Z - 0.02),
    // West inner edge (x: -16.18, z: -11.50 .. +8.14)
    makeTransformedBox(0.06, 0.06, wingDepth, MEZZANINE_WEST_INNER_X + 0.02, MEZZANINE_TOP_Y - 0.02, wingCenterZ),
    // East inner edge North of stair landing (z: -11.50 .. +2.20)
    makeTransformedBox(0.06, 0.06, STAIR_TOP_LANDING_Z_START - MEZZANINE_MIN_Z, MEZZANINE_EAST_INNER_X - 0.02, MEZZANINE_TOP_Y - 0.02, (MEZZANINE_MIN_Z + STAIR_TOP_LANDING_Z_START) * 0.5),
    // East inner edge South of stair landing (z: +4.00 .. +8.14)
    makeTransformedBox(0.06, 0.06, MEZZANINE_FRONT_MIN_Z - STAIR_TOP_LANDING_Z_END, MEZZANINE_EAST_INNER_X - 0.02, MEZZANINE_TOP_Y - 0.02, (STAIR_TOP_LANDING_Z_END + MEZZANINE_FRONT_MIN_Z) * 0.5),
  ];
  root.add(new THREE.Mesh(mergeNonIndexed(trimGeos), matTrimAluminum));

  // 2. Merged Structural Steel Support Columns, Under-Deck Girders, U-Railing Stanchions & East Staircase
  const steelGeos: THREE.BufferGeometry[] = [];

  // Slim Interior Support Columns positioned cleanly around Floor 1 equipment & sightlines
  const colPositions: Array<[number, number]> = [
    [-8.6, 8.5],
    [8.6, 8.5],
    [-14.0, 14.8],
    [8.6, 14.8],
    [-16.55, 1.5],
    [-16.55, -6.5],
    [16.55, 1.5],
    [16.55, -10.8],
  ];
  for (const [cx, cz] of colPositions) {
    steelGeos.push(
      makeTransformedBox(0.28, MEZZANINE_UNDERSIDE_Y, 0.28, cx, MEZZANINE_UNDERSIDE_Y * 0.5, cz)
    );
  }

  // Under-Deck Steel Beams supporting Front Cross-Bridge and Both Wings
  steelGeos.push(
    makeTransformedBox(FLOOR1_WIDTH - 0.4, 0.24, 0.24, 0, MEZZANINE_UNDERSIDE_Y - 0.12, 8.5)
  );
  steelGeos.push(
    makeTransformedBox(MEZZANINE_MAX_X - LIFT_MAX_X - 0.4, 0.24, 0.24, (LIFT_MAX_X + MEZZANINE_MAX_X) * 0.5, MEZZANINE_UNDERSIDE_Y - 0.12, 14.8)
  );
  steelGeos.push(
    makeTransformedBox(LIFT_MIN_X - MEZZANINE_MIN_X - 0.4, 0.24, 0.24, (MEZZANINE_MIN_X + LIFT_MIN_X) * 0.5, MEZZANINE_UNDERSIDE_Y - 0.12, 14.8)
  );
  // Longitudinal Wing Edge Girders
  steelGeos.push(
    makeTransformedBox(0.24, 0.24, wingDepth - 0.4, MEZZANINE_WEST_INNER_X + 0.35, MEZZANINE_UNDERSIDE_Y - 0.12, wingCenterZ)
  );
  steelGeos.push(
    makeTransformedBox(0.24, 0.24, wingDepth - 0.4, MEZZANINE_EAST_INNER_X - 0.35, MEZZANINE_UNDERSIDE_Y - 0.12, wingCenterZ)
  );

  // U-Shaped Inner Atrium Safety Railing Stanchions & Top Handrails
  const railH = 1.12;
  const railTopY = MEZZANINE_TOP_Y + railH;
  const railPostY = MEZZANINE_TOP_Y + railH * 0.5;
  const addRailRunX = (startX: number, endX: number, z: number) => {
    const len = Math.abs(endX - startX);
    const minX = Math.min(startX, endX);
    const maxX = Math.max(startX, endX);
    const steps = Math.max(1, Math.round(len / 2.2));
    for (let i = 0; i <= steps; i++) {
      const px = THREE.MathUtils.lerp(minX, maxX, i / steps);
      steelGeos.push(makeTransformedBox(0.055, railH, 0.055, px, railPostY, z));
    }
    steelGeos.push(makeTransformedBox(len + 0.06, 0.055, 0.075, (minX + maxX) * 0.5, railTopY, z));
  };
  const addRailRunZ = (x: number, startZ: number, endZ: number) => {
    const len = Math.abs(endZ - startZ);
    const minZ = Math.min(startZ, endZ);
    const maxZ = Math.max(startZ, endZ);
    const steps = Math.max(1, Math.round(len / 2.2));
    for (let i = 0; i <= steps; i++) {
      const pz = THREE.MathUtils.lerp(minZ, maxZ, i / steps);
      steelGeos.push(makeTransformedBox(0.055, railH, 0.055, x, railPostY, pz));
    }
    steelGeos.push(makeTransformedBox(0.075, 0.055, len + 0.06, x, railTopY, (minZ + maxZ) * 0.5));
  };

  const frontRailZ = MEZZANINE_FRONT_MIN_Z + 0.05; // +8.19 m
  const westRailX = MEZZANINE_WEST_INNER_X - 0.05; // -16.25 m
  const eastRailX = MEZZANINE_EAST_INNER_X + 0.05; // +16.25 m

  // Front balcony rail + West wing rail + East wing rail (split cleanly around top stair landing)
  addRailRunX(westRailX, eastRailX, frontRailZ);
  addRailRunZ(westRailX, MEZZANINE_MIN_Z + 0.08, frontRailZ);
  addRailRunZ(eastRailX, STAIR_TOP_LANDING_Z_END, frontRailZ);
  addRailRunZ(eastRailX, MEZZANINE_MIN_Z + 0.08, STAIR_TOP_LANDING_Z_START);
  // Guardrails enclosing the top stair landing pad (South edge & West outer edge)
  addRailRunX(STAIR_MIN_X + 0.04, eastRailX, STAIR_TOP_LANDING_Z_END);
  addRailRunZ(STAIR_MIN_X + 0.04, STAIR_TOP_LANDING_Z_START, STAIR_TOP_LANDING_Z_END);

  // East Access Staircase (Floor 1 z = -3.80, y = 0 -> Mid-landing z = -0.80 -> Top landing z = +2.20, y = 6.80)
  const totalSteps = 22;
  const midLandingIdx = 11;
  const stepH = MEZZANINE_TOP_Y / totalSteps;
  const totalRun = STAIR_TOP_LANDING_Z_START - STAIR_START_Z; // 6.00 m
  const landingDepth = 1.05;
  const flightRun = (totalRun - landingDepth) * 0.5;
  const treadD = flightRun / 11;

  for (let i = 0; i < totalSteps; i++) {
    const sy = (i + 0.5) * stepH;
    let sz: number;
    if (i < midLandingIdx) {
      sz = STAIR_START_Z + (i + 0.5) * treadD;
    } else if (i === midLandingIdx) {
      sz = STAIR_START_Z + flightRun + landingDepth * 0.5;
      steelGeos.push(makeTransformedBox(STAIR_WIDTH, 0.14, landingDepth, STAIR_CENTER_X, sy, sz));
      continue;
    } else {
      const upperIdx = i - (midLandingIdx + 1);
      sz = STAIR_START_Z + flightRun + landingDepth + (upperIdx + 0.5) * treadD;
    }
    steelGeos.push(makeTransformedBox(STAIR_WIDTH, 0.08, treadD + 0.05, STAIR_CENTER_X, sy, sz));
  }

  const stairDiagLen = Math.hypot(totalRun, MEZZANINE_TOP_Y);
  const stairAngle = Math.atan2(MEZZANINE_TOP_Y, totalRun);
  const stairMidZ = (STAIR_START_Z + STAIR_TOP_LANDING_Z_START) * 0.5;
  const stairMidY = MEZZANINE_TOP_Y * 0.5;

  for (const sx of [STAIR_MIN_X + 0.04, STAIR_MAX_X - 0.04]) {
    steelGeos.push(makeTransformedBox(0.08, 0.22, stairDiagLen, sx, stairMidY - 0.1, stairMidZ, -stairAngle));
    steelGeos.push(makeTransformedBox(0.05, 0.055, stairDiagLen, sx, stairMidY + 0.98, stairMidZ, -stairAngle));
  }
  for (let p = 0; p <= 4; p++) {
    const t = p / 4;
    const py = t * MEZZANINE_TOP_Y + 0.5;
    const pz = THREE.MathUtils.lerp(STAIR_START_Z, STAIR_TOP_LANDING_Z_START, t);
    steelGeos.push(makeTransformedBox(0.045, 1.0, 0.045, STAIR_MIN_X + 0.04, py, pz));
    steelGeos.push(makeTransformedBox(0.045, 1.0, 0.045, STAIR_MAX_X - 0.04, py, pz));
  }

  const mergedSteel = new THREE.Mesh(mergeNonIndexed(steelGeos), matSteel);
  mergedSteel.castShadow = true;
  mergedSteel.receiveShadow = true;
  root.add(mergedSteel);

  // 3. Transparent Glass Safety Railing Panels around the entire U-Atrium perimeter (depthWrite: false)
  const glassPanels: Array<[number, number, number, number, number]> = [
    // [w, d, cx, cz, cy]
    [eastRailX - westRailX, 0.035, 0, frontRailZ, railPostY],
    [0.035, frontRailZ - (MEZZANINE_MIN_Z + 0.08), westRailX, (MEZZANINE_MIN_Z + 0.08 + frontRailZ) * 0.5, railPostY],
    [0.035, frontRailZ - STAIR_TOP_LANDING_Z_END, eastRailX, (STAIR_TOP_LANDING_Z_END + frontRailZ) * 0.5, railPostY],
    [0.035, STAIR_TOP_LANDING_Z_START - (MEZZANINE_MIN_Z + 0.08), eastRailX, (MEZZANINE_MIN_Z + 0.08 + STAIR_TOP_LANDING_Z_START) * 0.5, railPostY],
    [eastRailX - (STAIR_MIN_X + 0.04), 0.035, (STAIR_MIN_X + 0.04 + eastRailX) * 0.5, STAIR_TOP_LANDING_Z_END, railPostY],
    [0.035, STAIR_TOP_LANDING_Z_END - STAIR_TOP_LANDING_Z_START, STAIR_MIN_X + 0.04, (STAIR_TOP_LANDING_Z_START + STAIR_TOP_LANDING_Z_END) * 0.5, railPostY],
  ];
  for (const [w, d, cx, cz, cy] of glassPanels) {
    const g = new THREE.Mesh(new THREE.BoxGeometry(w, railH - 0.1, d), matGlassRailing);
    g.position.set(cx, cy, cz);
    root.add(g);
  }

  // 4. Panoramic Glass Elevator (Lift Akses Mezanin · L1 ↔ L2)
  const liftGroup = new THREE.Group();
  const matLiftMetal = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.24,
    metalness: 0.86,
  });
  const matLiftGlass = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.08,
    metalness: 0.06,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const matLiftLed = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  const matButtonAmber = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Static steel shaft frame & counterweight rails
  const liftFrameGeos: THREE.BufferGeometry[] = [
    // 4 corner structural posts
    makeTransformedBox(0.14, LIFT_SHAFT_H, 0.14, LIFT_MIN_X + 0.07, LIFT_SHAFT_H * 0.5, LIFT_MIN_Z + 0.07),
    makeTransformedBox(0.14, LIFT_SHAFT_H, 0.14, LIFT_MAX_X - 0.07, LIFT_SHAFT_H * 0.5, LIFT_MIN_Z + 0.07),
    makeTransformedBox(0.14, LIFT_SHAFT_H, 0.14, LIFT_MIN_X + 0.07, LIFT_SHAFT_H * 0.5, LIFT_MAX_Z - 0.07),
    makeTransformedBox(0.14, LIFT_SHAFT_H, 0.14, LIFT_MAX_X - 0.07, LIFT_SHAFT_H * 0.5, LIFT_MAX_Z - 0.07),
    // Twin vertical guide rails along West wall
    makeTransformedBox(0.06, LIFT_SHAFT_H - 0.2, 0.06, LIFT_MIN_X + 0.16, LIFT_SHAFT_H * 0.5, LIFT_CENTER_Z - 0.45),
    makeTransformedBox(0.06, LIFT_SHAFT_H - 0.2, 0.06, LIFT_MIN_X + 0.16, LIFT_SHAFT_H * 0.5, LIFT_CENTER_Z + 0.45),
    // Top mechanical motor crown & level transoms
    makeTransformedBox(LIFT_WIDTH + 0.12, 0.36, LIFT_DEPTH + 0.12, LIFT_CENTER_X, LIFT_SHAFT_H + 0.18, LIFT_CENTER_Z),
    makeTransformedBox(LIFT_WIDTH + 0.04, 0.12, LIFT_DEPTH + 0.04, LIFT_CENTER_X, 2.52, LIFT_CENTER_Z),
    makeTransformedBox(LIFT_WIDTH + 0.04, 0.16, LIFT_DEPTH + 0.04, LIFT_CENTER_X, MEZZANINE_TOP_Y - 0.08, LIFT_CENTER_Z),
    makeTransformedBox(LIFT_WIDTH + 0.04, 0.12, LIFT_DEPTH + 0.04, LIFT_CENTER_X, MEZZANINE_TOP_Y + 2.52, LIFT_CENTER_Z),
  ];
  const liftFrameMesh = new THREE.Mesh(mergeNonIndexed(liftFrameGeos), matLiftMetal);
  liftFrameMesh.castShadow = true;
  liftGroup.add(liftFrameMesh);

  // Subtle cyan LED crown accent ring
  const liftCrownLed = new THREE.Mesh(
    new THREE.BoxGeometry(LIFT_WIDTH + 0.16, 0.06, LIFT_DEPTH + 0.16),
    matLiftLed
  );
  liftCrownLed.position.set(LIFT_CENTER_X, LIFT_SHAFT_H + 0.02, LIFT_CENTER_Z);
  liftGroup.add(liftCrownLed);

  // Panoramic Glass Shaft Walls (West, North, South full height; East above portals & mid-span)
  const glassShaftSpecs: Array<[number, number, number, number, number, number]> = [
    [0.03, LIFT_SHAFT_H - 0.3, LIFT_DEPTH - 0.24, LIFT_MIN_X + 0.07, LIFT_SHAFT_H * 0.5, LIFT_CENTER_Z],
    [LIFT_WIDTH - 0.24, LIFT_SHAFT_H - 0.3, 0.03, LIFT_CENTER_X, LIFT_SHAFT_H * 0.5, LIFT_MIN_Z + 0.07],
    [LIFT_WIDTH - 0.24, LIFT_SHAFT_H - 0.3, 0.03, LIFT_CENTER_X, LIFT_SHAFT_H * 0.5, LIFT_MAX_Z - 0.07],
    // East shaft glass between L1 header (2.58) and L2 floor (6.72)
    [0.03, 4.1, LIFT_DEPTH - 0.24, LIFT_MAX_X - 0.07, 4.65, LIFT_CENTER_Z],
    // East shaft glass above L2 header (9.38 .. 11.15)
    [0.03, 1.75, LIFT_DEPTH - 0.24, LIFT_MAX_X - 0.07, 10.26, LIFT_CENTER_Z],
  ];
  for (const [w, h, d, x, y, z] of glassShaftSpecs) {
    const gm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matLiftGlass);
    gm.position.set(x, y, z);
    liftGroup.add(gm);
  }

  // Illuminated Lift Header Signs on Floor 1 & Floor 2 facing +X
  const liftSignTex = createElevatorSignTexture(maxAniso);
  const matLiftSign = new THREE.MeshStandardMaterial({
    map: liftSignTex,
    emissiveMap: liftSignTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.78,
    roughness: 0.25,
  });
  for (const sy of [2.52, MEZZANINE_TOP_Y + 2.52]) {
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 1.76), matSteel);
    signBox.position.set(LIFT_MAX_X + 0.04, sy, LIFT_CENTER_Z);
    const signFace = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.38), matLiftSign);
    signFace.position.set(LIFT_MAX_X + 0.095, sy, LIFT_CENTER_Z);
    signFace.rotation.y = Math.PI / 2;
    liftGroup.add(signBox, signFace);
  }

  // Interactive Landing Doors + Call Button Panels on Floor 1 (y = 0) and Floor 2 (y = 6.80)
  const buildPortalInteractive = (baseY: number) => {
    const portalGroup = new THREE.Group();
    portalGroup.position.set(LIFT_MAX_X - 0.06, baseY, LIFT_CENTER_Z);

    const doorH = 2.28;
    const leafW = 0.74;
    const matDoorFrame = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.25,
      metalness: 0.85,
    });

    const leftLeaf = new THREE.Group();
    leftLeaf.position.set(0, doorH * 0.5, -leafW * 0.5);
    const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.035, doorH - 0.08, leafW - 0.06), matLiftGlass);
    const leftStile = new THREE.Mesh(new THREE.BoxGeometry(0.055, doorH, 0.07), matDoorFrame);
    leftStile.position.z = leafW * 0.5 - 0.035;
    leftLeaf.add(leftGlass, leftStile);

    const rightLeaf = new THREE.Group();
    rightLeaf.position.set(0, doorH * 0.5, leafW * 0.5);
    const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.035, doorH - 0.08, leafW - 0.06), matLiftGlass);
    const rightStile = new THREE.Mesh(new THREE.BoxGeometry(0.055, doorH, 0.07), matDoorFrame);
    rightStile.position.z = -leafW * 0.5 + 0.035;
    rightLeaf.add(rightGlass, rightStile);

    // Side pillar housing + glowing Call Button Pedestal beside the door
    const callPlate = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.16), matSteel);
    callPlate.position.set(0.1, 1.18, 0.98);
    const btnUp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.065, 0.065), matLiftLed);
    btnUp.position.set(0.145, 1.24, 0.98);
    const btnDown = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.065, 0.065), matButtonAmber);
    btnDown.position.set(0.145, 1.12, 0.98);

    portalGroup.add(leftLeaf, rightLeaf, callPlate, btnUp, btnDown);
    portalGroup.traverse((o) => {
      o.userData.isElevatorControl = true;
    });
    liftGroup.add(portalGroup);
    elevatorInteractiveRoots.push(portalGroup);

    return { leftLeaf, rightLeaf, leafW };
  };

  const l1Doors = buildPortalInteractive(0);
  const l2Doors = buildPortalInteractive(MEZZANINE_TOP_Y);

  // Moving Panoramic Elevator Cabin inside shaft
  const cabinGroup = new THREE.Group();
  cabinGroup.position.set(LIFT_CENTER_X, 0.02, LIFT_CENTER_Z);

  const cabinFloor = new THREE.Mesh(
    new THREE.BoxGeometry(2.06, 0.08, 2.06),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 })
  );
  cabinFloor.position.y = 0.04;
  const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.08, 2.08), matLiftMetal);
  cabinRoof.position.y = 2.34;
  const cabinCeilingLed = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.03, 1.4),
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef3c7, emissiveIntensity: 1.25 })
  );
  cabinCeilingLed.position.y = 2.29;
  const cabinBackWall = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.24, 2.0), matLiftMetal);
  cabinBackWall.position.set(-0.98, 1.18, 0);
  const cabinSideGlassN = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.22, 0.03), matLiftGlass);
  cabinSideGlassN.position.set(0, 1.18, -0.99);
  const cabinSideGlassS = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.22, 0.03), matLiftGlass);
  cabinSideGlassS.position.set(0, 1.18, 0.99);
  const cabinHandrail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.7), matTrimAluminum);
  cabinHandrail.position.set(-0.88, 0.95, 0);
  const cabinLight = new THREE.PointLight(0xfef9c3, 4.5, 6.5, 1.5);
  cabinLight.position.set(0, 2.1, 0);

  cabinGroup.add(
    cabinFloor,
    cabinRoof,
    cabinCeilingLed,
    cabinBackWall,
    cabinSideGlassN,
    cabinSideGlassS,
    cabinHandrail,
    cabinLight
  );
  liftGroup.add(cabinGroup);
  root.add(liftGroup);

  const setElevatorPose = (cabinY: number, l1DoorOpen: number, l2DoorOpen: number) => {
    cabinGroup.position.y = cabinY + 0.02;
    const slide1 = THREE.MathUtils.clamp(l1DoorOpen, 0, 1) * (l1Doors.leafW * 0.88);
    l1Doors.leftLeaf.position.z = -l1Doors.leafW * 0.5 - slide1;
    l1Doors.rightLeaf.position.z = l1Doors.leafW * 0.5 + slide1;

    const slide2 = THREE.MathUtils.clamp(l2DoorOpen, 0, 1) * (l2Doors.leafW * 0.88);
    l2Doors.leftLeaf.position.z = -l2Doors.leafW * 0.5 - slide2;
    l2Doors.rightLeaf.position.z = l2Doors.leafW * 0.5 + slide2;
  };

  // 5. Under-Mezzanine Soffit Linear LED Strips & Overhead Mezzanine Task Lights
  const underLedGeos: THREE.BufferGeometry[] = [
    makeTransformedBox(14.0, 0.03, 0.8, 0, MEZZANINE_UNDERSIDE_Y - 0.015, 12.2),
    makeTransformedBox(4.0, 0.03, 8.0, -19.4, MEZZANINE_UNDERSIDE_Y - 0.015, -2.0),
    makeTransformedBox(4.0, 0.03, 8.0, 19.4, MEZZANINE_UNDERSIDE_Y - 0.015, -2.0),
  ];
  root.add(new THREE.Mesh(mergeNonIndexed(underLedGeos), matLedStrip));

  const mzLightL = new THREE.PointLight(0xf0f9ff, 8, 28, 1.4);
  mzLightL.position.set(-10.5, CEILING_UNDERSIDE_2X - 0.9, 11.5);
  const mzLightR = new THREE.PointLight(0xf0f9ff, 8, 28, 1.4);
  mzLightR.position.set(10.5, CEILING_UNDERSIDE_2X - 0.9, 11.5);
  root.add(mzLightL, mzLightR);

  // 6. Back-Wall Windows Desktop Videotron + Mezzanine Laptop Host Station + HDMI/Fiber Link Conduit
  const videotronRenderer = new WindowsVideotronRenderer();
  videotronRenderer.render(createDefaultWindowsState(), 0, new Date());
  const videotronTex = new THREE.CanvasTexture(videotronRenderer.canvas);
  videotronTex.colorSpace = THREE.SRGBColorSpace;
  videotronTex.anisotropy = aniso;
  videotronTex.minFilter = THREE.LinearMipmapLinearFilter;
  videotronTex.magFilter = THREE.LinearFilter;
  videotronTex.needsUpdate = true;

  const noSignalCanvas = document.createElement('canvas');
  noSignalCanvas.width = 1024;
  noSignalCanvas.height = 512;
  const noSignalCtx = noSignalCanvas.getContext('2d')!;
  drawVideotronNoSignalCanvas(noSignalCtx, 1024, 512);
  const noSignalTex = new THREE.CanvasTexture(noSignalCanvas);
  noSignalTex.colorSpace = THREE.SRGBColorSpace;
  noSignalTex.anisotropy = aniso;
  noSignalTex.needsUpdate = true;

  // Separate material for Back-Wall Videotron vs Main Laptop so HDMI disconnect shows NO SIGNAL on wall only
  const matVideotronScreen = new THREE.MeshBasicMaterial({
    map: videotronTex,
    toneMapped: false,
    fog: false,
  });
  const matMainLaptopScreen = new THREE.MeshBasicMaterial({
    map: videotronTex,
    toneMapped: false,
    fog: false,
  });

  // 6a. Curved Slim LED Wall Videotron Assembly inside white-box area (x = 0, y = 9.95, concave facing +Z toward Mezanin U)
  const backWallVideotronGroup = new THREE.Group();
  const vtArcLen = 12.8; // Arc length along the 28-deg concave curve (~12.68 m chord width)
  const vtH = 6.2;
  const vtArcAngle = 0.4887; // 28 deg subtle-to-moderate concave wrap-around angle
  const vtBackRadius = vtArcLen / vtArcAngle; // ~26.19 m curve radius
  const vtSlimDepth = 0.085; // Ultra-slim 8.5 cm LED cabinet profile
  const vtFrontRadius = vtBackRadius - vtSlimDepth;
  const vtCenterY = 9.95; // bottom y = 6.85m (just above red U-Mezanin line 6.80m), top y = 13.05m
  const vtCenterBackZ = -11.3; // 0.20 m clearance in front of north glazing wall (-11.50 m)
  const vtArcOriginZ = vtCenterBackZ + vtBackRadius; // circle center on +Z side for concave wrap
  const vtSegments = 48;

  const matCabinetDark = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.36,
    metalness: 0.78,
  });
  const matSlimBezel = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.26,
    metalness: 0.85,
  });
  const matCyanTrim = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.95,
    roughness: 0.22,
  });

  // Ultra-slim curved LED housing chassis (only 8.5 cm deep)
  const bezelPadAngle = 0.16 / vtBackRadius;
  const vtSlimCabinet = new THREE.Mesh(
    createCurvedSlimShellGeometry(
      vtFrontRadius,
      vtBackRadius,
      vtH + 0.16,
      vtArcAngle + bezelPadAngle * 2,
      vtArcOriginZ,
      vtSegments
    ),
    matCabinetDark
  );
  vtSlimCabinet.position.y = vtCenterY;
  vtSlimCabinet.castShadow = true;

  // Precision slim metallic bezel frame wrapping outer rim of curved screen
  const rimPadAngle = 0.08 / vtFrontRadius;
  const vtBezelLip = new THREE.Mesh(
    createCurvedSlimShellGeometry(
      vtFrontRadius - 0.018,
      vtFrontRadius + 0.004,
      vtH + 0.09,
      vtArcAngle + rimPadAngle * 2,
      vtArcOriginZ,
      vtSegments
    ),
    matSlimBezel
  );
  vtBezelLip.position.y = vtCenterY;

  // Curved concave Windows 11 active LED screen surface (clean UV mapping along the entire arc)
  const vtScreenFace = new THREE.Mesh(
    createCurvedArcScreenGeometry(
      vtFrontRadius - 0.022,
      vtH,
      vtArcAngle,
      vtArcOriginZ,
      vtSegments
    ),
    matVideotronScreen
  );
  vtScreenFace.position.y = vtCenterY;

  // Top & bottom slim curved cyan architectural edge trim strips
  const trimArcAngle = vtArcAngle + bezelPadAngle * 2.2;
  const trimGeoTop = createCurvedSlimShellGeometry(
    vtFrontRadius - 0.022,
    vtFrontRadius + 0.018,
    0.032,
    trimArcAngle,
    vtArcOriginZ,
    vtSegments
  );
  const vtTopBar = new THREE.Mesh(trimGeoTop, matCyanTrim);
  vtTopBar.position.y = vtCenterY + vtH * 0.5 + 0.095;

  const vtBotBar = new THREE.Mesh(trimGeoTop, matCyanTrim);
  vtBotBar.position.y = vtCenterY - vtH * 0.5 - 0.095;

  // Curve-fitted rear slim mounting struts connecting curved backplate cleanly to north wall mullions (z = -11.50)
  const strutGeos: THREE.BufferGeometry[] = [];
  for (const sx of [-4.8, -1.6, 1.6, 4.8]) {
    const theta = Math.asin(sx / vtBackRadius);
    const zBackAtX = vtArcOriginZ - vtBackRadius * Math.cos(theta);
    const strutDepth = Math.max(0.18, zBackAtX - (-11.5) + 0.02);
    const strutCenterZ = (-11.5 + zBackAtX) * 0.5;
    strutGeos.push(makeTransformedBox(0.12, 0.12, strutDepth, sx, vtCenterY + 2.2, strutCenterZ));
    strutGeos.push(makeTransformedBox(0.12, 0.12, strutDepth, sx, vtCenterY - 2.2, strutCenterZ));
  }
  // Twin vertical rear spine trusses behind curved chassis connecting northMidTransom (y=6.68) to northHeaderBeam (y=14.20)
  for (const sx of [-4.8, 4.8]) {
    strutGeos.push(makeTransformedBox(0.14, 7.5, 0.14, sx, 10.44, -11.42));
  }
  const vtStruts = new THREE.Mesh(mergeNonIndexed(strutGeos), matSteel);

  backWallVideotronGroup.add(vtSlimCabinet, vtBezelLip, vtScreenFace, vtTopBar, vtBotBar, vtStruts);
  backWallVideotronGroup.traverse((o) => {
    o.userData.isWindowsVideotron = true;
    o.userData.consoleTarget = 'videotron';
  });
  vtScreenFace.userData.isVideotronScreenSurface = true;
  root.add(backWallVideotronGroup);
  videotronInteractiveRoots.push(backWallVideotronGroup);

  // 6b. Futuristic 3-Segment Angled Command Console + 3 Laptops + 3 Gaming Chairs on Mezanin U
  const consoleCenterZ = 10.15;
  const workstationGroup = new THREE.Group();
  workstationGroup.position.set(0, MEZZANINE_TOP_Y, consoleCenterZ);

  const matConsoleSurface = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.44,
    metalness: 0.42,
  });
  const matConsoleFrame = new THREE.MeshStandardMaterial({
    color: 0x141820,
    roughness: 0.36,
    metalness: 0.7,
  });
  const matOrangeLed = new THREE.MeshStandardMaterial({
    color: 0xfdba74,
    emissive: 0xf97316,
    emissiveIntensity: 1.55,
    roughness: 0.22,
  });
  const matBlueLed = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.45,
    roughness: 0.22,
  });
  const matConduitLink = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.0,
    roughness: 0.25,
  });

  // Helper: Build one desktop segment with beveled slate top & dual orange + cyan LED edge strips
  const buildDeskSegment = (w: number, d: number, x: number, z: number, rotY: number) => {
    const seg = new THREE.Group();
    seg.position.set(x, 0, z);
    seg.rotation.y = rotY;

    const topSlab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.052, d), matConsoleSurface);
    topSlab.position.set(0, 0.775, 0);
    topSlab.castShadow = true;
    topSlab.receiveShadow = true;

    const underApron = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.055, d - 0.08), matConsoleFrame);
    underApron.position.set(0, 0.725, 0);

    // Rear angled cable management cowl
    const rearSpine = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.045, 0.14), matConsoleFrame);
    rearSpine.position.set(0, 0.815, -d * 0.5 + 0.09);

    // Operator-facing (+Z) & Videotron-facing (-Z) LED edge trim (Orange + Blue/Cyan accents)
    const frontBlueLed = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.016, 0.022), matBlueLed);
    frontBlueLed.position.set(0, 0.778, d * 0.5 + 0.004);
    const frontOrangeLed = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.016, 0.022), matOrangeLed);
    frontOrangeLed.position.set(0, 0.742, d * 0.5 + 0.002);

    const rearOrangeLed = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.018, 0.024), matOrangeLed);
    rearOrangeLed.position.set(0, 0.775, -d * 0.5 - 0.004);
    const rearBlueLed = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.014, 0.022), matBlueLed);
    rearBlueLed.position.set(0, 0.74, -d * 0.5 - 0.002);

    seg.add(
      topSlab,
      underApron,
      rearSpine,
      frontBlueLed,
      frontOrangeLed,
      rearOrangeLed,
      rearBlueLed
    );
    workstationGroup.add(seg);
  };

  const wingAngle = 0.36; // ~20.6 deg inward angled wings
  // Center straight segment + Left & Right angled ergonomic wings
  buildDeskSegment(2.36, 0.86, 0, 0, 0);
  buildDeskSegment(1.74, 0.8, -1.9, 0.3, wingAngle);
  buildDeskSegment(1.74, 0.8, 1.9, 0.3, -wingAngle);

  // Structural Under-Desk Cable Tray & Spine Linking the 3 Pillar Legs
  const underBeamCenter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.22), matConsoleFrame);
  underBeamCenter.position.set(0, 0.64, -0.05);
  const underBeamL = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 0.2), matConsoleFrame);
  underBeamL.position.set(-1.82, 0.64, 0.24);
  underBeamL.rotation.y = wingAngle;
  const underBeamR = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.08, 0.2), matConsoleFrame);
  underBeamR.position.set(1.82, 0.64, 0.24);
  underBeamR.rotation.y = -wingAngle;
  workstationGroup.add(underBeamCenter, underBeamL, underBeamR);

  // 3 Sturdy I-Beam / Trapezoid Pillar Legs (Left, Center-Right, Right) with hidden cable routing
  const buildTrapezoidPillar = (px: number, pz: number, rotY: number, isCablePillar = false) => {
    const leg = new THREE.Group();
    leg.position.set(px, 0, pz);
    leg.rotation.y = rotY;

    // Grounded floor foot plate
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.7), matConsoleFrame);
    foot.position.set(0, 0.02, 0);
    foot.castShadow = true;

    // Wide lower trapezoid plinth + upper mounting head
    const lowerWeb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 0.52), matConsoleFrame);
    lowerWeb.position.set(0, 0.2, 0);
    const upperWeb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.38, 0.44), matConsoleFrame);
    upperWeb.position.set(0, 0.54, 0);

    // I-Beam Front & Rear structural steel flanges
    const frontFlange = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.7, 0.06), matSteel);
    frontFlange.position.set(0, 0.37, 0.23);
    const rearFlange = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.7, 0.06), matSteel);
    rearFlange.position.set(0, 0.37, -0.23);

    // Vertical Orange & Cyan LED Accent Stripes on Pillar
    const legOrange = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.56, 0.02), matOrangeLed);
    legOrange.position.set(0, 0.37, 0.265);
    const legBlue = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.56, 0.02), matBlueLed);
    legBlue.position.set(0, 0.37, -0.265);

    leg.add(foot, lowerWeb, upperWeb, frontFlange, rearFlange, legOrange, legBlue);

    if (isCablePillar) {
      // Concealed armored cable riser inside Center-Right pillar connecting laptop to floor conduit
      const cableChannel = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.72, 0.08), matConduitLink);
      cableChannel.position.set(0.09, 0.37, -0.14);
      leg.add(cableChannel);
    }

    workstationGroup.add(leg);
  };

  buildTrapezoidPillar(-2.28, 0.42, wingAngle, false);
  buildTrapezoidPillar(0.65, 0.0, 0, true);
  buildTrapezoidPillar(2.28, 0.42, -wingAngle, false);

  // 6c. 3 Units of Laptop on the Command Console (Center Main synced to Videotron + Left Telemetry + Right Diagnostic)
  const leftLaptopCanvas = document.createElement('canvas');
  leftLaptopCanvas.width = 512;
  leftLaptopCanvas.height = 288;
  const leftLaptopCtx = leftLaptopCanvas.getContext('2d')!;
  drawCompanionTelemetryCanvas(leftLaptopCtx, 512, 288, 0);
  const leftLaptopTex = new THREE.CanvasTexture(leftLaptopCanvas);
  leftLaptopTex.colorSpace = THREE.SRGBColorSpace;
  leftLaptopTex.anisotropy = aniso;

  const rightLaptopCanvas = document.createElement('canvas');
  rightLaptopCanvas.width = 512;
  rightLaptopCanvas.height = 288;
  const rightLaptopCtx = rightLaptopCanvas.getContext('2d')!;
  drawCompanionDiagnosticCanvas(rightLaptopCtx, 512, 288, 0, 'UPG');
  const rightLaptopTex = new THREE.CanvasTexture(rightLaptopCanvas);
  rightLaptopTex.colorSpace = THREE.SRGBColorSpace;
  rightLaptopTex.anisotropy = aniso;

  const matLeftLaptopScreen = new THREE.MeshBasicMaterial({
    map: leftLaptopTex,
    toneMapped: false,
    fog: false,
  });
  const matRightLaptopScreen = new THREE.MeshBasicMaterial({
    map: rightLaptopTex,
    toneMapped: false,
    fog: false,
  });

  const tufResources = createTufGamingA15SharedResources(aniso);

  // Laptop Utama (Center — ASUS TUF Gaming A15 Videotron Host synced to Back-Wall Videotron)
  const mainLaptop = buildTufGamingA15Laptop({
    screenMaterial: matMainLaptopScreen,
    scale: 1.12,
    targetId: 'main-laptop',
    resources: tufResources.mainResources,
    withHdmiHub: true,
    conduitLinkMat: matConduitLink,
  });
  mainLaptop.position.set(0, 0.802, 0.02);
  workstationGroup.add(mainLaptop);

  // Laptop Pendamping 1 (Left Wing — ASUS TUF Gaming A15 Monitoring & Telemetry Lantai 1)
  const leftLaptop = buildTufGamingA15Laptop({
    screenMaterial: matLeftLaptopScreen,
    scale: 0.98,
    targetId: 'left-laptop',
    resources: tufResources.companionResources,
  });
  leftLaptop.position.set(-1.86, 0.802, 0.3);
  leftLaptop.rotation.y = wingAngle;
  workstationGroup.add(leftLaptop);

  // Laptop Pendamping 2 (Right Wing — ASUS TUF Gaming A15 Network & Diagnostic)
  const rightLaptop = buildTufGamingA15Laptop({
    screenMaterial: matRightLaptopScreen,
    scale: 0.98,
    targetId: 'right-laptop',
    resources: tufResources.companionResources,
  });
  rightLaptop.position.set(1.86, 0.802, 0.3);
  rightLaptop.rotation.y = -wingAngle;
  workstationGroup.add(rightLaptop);

  // 6d. 3 Ergonomic Gaming Operator Chairs aligned to each Laptop position
  const matChairBlack = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.68,
    metalness: 0.12,
  });
  const matChairSlate = new THREE.MeshStandardMaterial({
    color: 0x2b323d,
    roughness: 0.62,
    metalness: 0.14,
  });
  const matChairWhiteStripe = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.42,
    metalness: 0.1,
  });

  const buildGamingChair = (
    chairId: MezzanineChairId,
    cx: number,
    cz: number,
    rotY: number,
    seatEyeWorld: { x: number; y: number; z: number },
    lookTargetWorld: { x: number; y: number; z: number }
  ) => {
    const chair = new THREE.Group();
    chair.position.set(cx, 0, cz);
    chair.rotation.y = rotY;

    // 5-star caster base + 5 dual caster wheels grounded at y = 0
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.07, 12), matConsoleFrame);
    hub.position.y = 0.095;
    chair.add(hub);

    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const armLen = 0.31;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.032, armLen), matConsoleFrame);
      arm.position.set(Math.sin(ang) * (armLen * 0.5), 0.075, Math.cos(ang) * (armLen * 0.5));
      arm.rotation.y = ang;
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.036, 10), matChairBlack);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(Math.sin(ang) * 0.3, 0.028, Math.cos(ang) * 0.3);
      chair.add(arm, wheel);
    }

    // Hydraulic cylinder & seat tilt bracket
    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.31, 10), matSteel);
    piston.position.y = 0.255;
    const tiltBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.26), matConsoleFrame);
    tiltBox.position.y = 0.4;
    chair.add(piston, tiltBox);

    // Ergonomic Seat Cushion with raised side bolsters & white accent piping
    const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.085, 0.48), matChairBlack);
    seatBase.position.set(0, 0.455, 0);
    seatBase.castShadow = true;
    const seatInset = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.092, 0.44), matChairSlate);
    seatInset.position.set(0, 0.456, 0.01);
    chair.add(seatBase, seatInset);

    for (const side of [-1, 1]) {
      const sideBolster = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.46), matChairBlack);
      sideBolster.position.set(side * 0.24, 0.475, 0);
      const seatStripe = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.42), matChairWhiteStripe);
      seatStripe.position.set(side * 0.278, 0.48, 0);

      // T-shaped armrest
      const armStem = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.2, 0.045), matConsoleFrame);
      armStem.position.set(side * 0.295, 0.55, 0.02);
      const armPad = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.032, 0.25), matChairSlate);
      armPad.position.set(side * 0.295, 0.66, 0.01);
      chair.add(armStem, armPad, sideBolster, seatStripe);
    }

    // High-Back Racing/Gaming Backrest + Shoulder Wings + Headrest + White Accent Lines
    const backrestPivot = new THREE.Group();
    backrestPivot.position.set(0, 0.48, 0.22);
    backrestPivot.rotation.x = 0.14; // Tilted slightly backward toward +Z

    const backMain = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.09), matChairBlack);
    backMain.position.set(0, 0.41, 0);
    backMain.castShadow = true;
    const backCenter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.098), matChairSlate);
    backCenter.position.set(0, 0.41, -0.004);
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.07), matChairBlack);
    headrest.position.set(0, 0.72, -0.045);

    backrestPivot.add(backMain, backCenter, headrest);

    for (const side of [-1, 1]) {
      const shoulderWing = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.62, 0.11), matChairBlack);
      shoulderWing.position.set(side * 0.235, 0.44, -0.025);
      shoulderWing.rotation.y = side * -0.24;

      const backWhiteStripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.66, 0.025), matChairWhiteStripe);
      backWhiteStripe.position.set(side * 0.21, 0.42, -0.052);

      const rearWhiteStripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.66, 0.016), matChairWhiteStripe);
      rearWhiteStripe.position.set(side * 0.19, 0.42, 0.046);

      backrestPivot.add(shoulderWing, backWhiteStripe, rearWhiteStripe);
    }

    chair.add(backrestPivot);
    chair.traverse((o) => {
      o.userData.isGamingChair = true;
      o.userData.chairId = chairId;
      o.userData.chairSeatEyeWorld = seatEyeWorld;
      o.userData.chairLookTargetWorld = lookTargetWorld;
    });
    workstationGroup.add(chair);
  };

  buildGamingChair(
    'center',
    0,
    1.0,
    0,
    { x: 0, y: MEZZANINE_SEATED_EYE_Y, z: consoleCenterZ + 0.97 },
    { x: 0, y: MEZZANINE_TOP_Y + 1.05, z: consoleCenterZ + 0.02 }
  );
  buildGamingChair(
    'left',
    -1.54,
    1.14,
    wingAngle,
    { x: -1.55, y: MEZZANINE_SEATED_EYE_Y, z: consoleCenterZ + 1.11 },
    { x: -1.86, y: MEZZANINE_TOP_Y + 1.06, z: consoleCenterZ + 0.3 }
  );
  buildGamingChair(
    'right',
    1.54,
    1.14,
    -wingAngle,
    { x: 1.55, y: MEZZANINE_SEATED_EYE_Y, z: consoleCenterZ + 1.11 },
    { x: 1.86, y: MEZZANINE_TOP_Y + 1.06, z: consoleCenterZ + 0.3 }
  );

  workstationGroup.traverse((o) => {
    if (!o.userData.isWindowsVideotron && !o.userData.isGamingChair) {
      o.userData.isWindowsVideotron = true;
      o.userData.consoleTarget = 'console';
    }
  });
  root.add(workstationGroup);
  videotronInteractiveRoots.push(workstationGroup);

  // 6e. Armored HDMI/Fiber Floor-Edge Conduit linking Console Center-Right Pillar -> East Wing -> Back-Wall Videotron
  const conduitStartX = 0.65;
  const conduitStartZ = consoleCenterZ;
  const conduitY = MEZZANINE_TOP_Y + 0.02;
  const conduitGeos: THREE.BufferGeometry[] = [
    // Console Center-Right pillar across front deck edge to East Wing inner perimeter
    makeTransformedBox(
      16.32 - conduitStartX,
      0.032,
      0.06,
      (conduitStartX + 16.32) * 0.5,
      conduitY,
      conduitStartZ
    ),
    // Along East Wing outer/inner edge toward North back wall
    makeTransformedBox(
      0.06,
      0.032,
      conduitStartZ - (-11.22),
      16.32,
      conduitY,
      (conduitStartZ - 11.22) * 0.5
    ),
    // Across North transom wall to center Curved Slim Videotron cabinet
    makeTransformedBox(16.32, 0.04, 0.06, 8.16, MEZZANINE_TOP_Y + 0.06, -11.26),
    // Vertical riser into Curved Slim Videotron bottom chassis
    makeTransformedBox(0.06, 0.24, 0.06, 0, MEZZANINE_TOP_Y + 0.14, -11.26),
  ];
  const conduitMesh = new THREE.Mesh(mergeNonIndexed(conduitGeos), matConduitLink);
  root.add(conduitMesh);

  let hdmiConnectedState = true;
  let linkHighlightActive = false;
  let lastCompanionSec = -1;

  const syncConduitAppearance = () => {
    if (linkHighlightActive) {
      matConduitLink.emissiveIntensity = 2.4;
      matConduitLink.color.setHex(0xfef08a);
      matConduitLink.emissive.setHex(0xffdb00);
    } else if (!hdmiConnectedState) {
      matConduitLink.emissiveIntensity = 0.45;
      matConduitLink.color.setHex(0xfca5a5);
      matConduitLink.emissive.setHex(0xef4444);
    } else {
      matConduitLink.emissiveIntensity = 1.0;
      matConduitLink.color.setHex(0xbae6fd);
      matConduitLink.emissive.setHex(0x38bdf8);
    }
  };

  const setHdmiConnected = (connected: boolean) => {
    if (hdmiConnectedState === connected) return;
    hdmiConnectedState = connected;
    matVideotronScreen.map = connected ? videotronTex : noSignalTex;
    matVideotronScreen.needsUpdate = true;
    syncConduitAppearance();
  };

  const updateVideotronScreen = (
    state: WindowsDesktopState,
    elapsedSec: number,
    renderCtx?: MilestoneRenderContext,
    forceRedraw = false
  ) => {
    setHdmiConnected(state.hdmiConnected);
    const mergedCtx: MilestoneRenderContext = {
      isNight: renderCtx?.isNight ?? false,
      activeLayer: renderCtx?.activeLayer ?? 'ALL',
      pasActive: renderCtx?.pasActive ?? false,
      switchesOnCount: renderCtx?.switchesOnCount ?? 5,
      hdmiConnected: state.hdmiConnected,
      active3DCamId: renderCtx?.active3DCamId,
      ptzZoom: renderCtx?.ptzZoom,
      ptzPanX: renderCtx?.ptzPanX,
      ptzPanY: renderCtx?.ptzPanY,
    };

    const updated = forceRedraw
      ? (videotronRenderer.render(state, elapsedSec, new Date(), mergedCtx), true)
      : videotronRenderer.renderIfDirty(state, elapsedSec, new Date(), mergedCtx);
    if (updated) {
      videotronTex.needsUpdate = true;
    }

    const halfSec = Math.floor(elapsedSec * 2);
    if (updated || forceRedraw || halfSec !== lastCompanionSec) {
      lastCompanionSec = halfSec;
      drawCompanionTelemetryCanvas(leftLaptopCtx, 512, 288, elapsedSec, mergedCtx);
      leftLaptopTex.needsUpdate = true;

      drawCompanionDiagnosticCanvas(
        rightLaptopCtx,
        512,
        288,
        elapsedSec,
        state.selectedAirportIata,
        mergedCtx
      );
      rightLaptopTex.needsUpdate = true;
    }
  };

  const setLinkHighlight = (active: boolean) => {
    linkHighlightActive = active;
    syncConduitAppearance();
  };

  const setNightMode = (isNight: boolean) => {
    mzLightL.intensity = isNight ? 28 : 8;
    mzLightR.intensity = isNight ? 28 : 8;
    cabinLight.intensity = isNight ? 8.5 : 4.5;
    matLedStrip.emissiveIntensity = isNight ? 1.4 : 0.75;
    matCyanTrim.emissiveIntensity = isNight ? 1.35 : 0.9;
    matVideotronScreen.color.setHex(isNight ? 0xedf4ff : 0xffffff);
  };

  // 7. Lantai 2 Airport Technology 3D Hologram Projector Station & 3-Panel Floating HUD (Front-East Deck)
  const hologramStation = createHologramProjectorStation(aniso);
  root.add(hologramStation.root);

  const isWalkableOnMezzanine = (x: number, z: number): boolean => {
    // Exclude Lift shaft footprint on Mezzanine deck
    if (
      x > LIFT_MIN_X - 0.35 &&
      x < LIFT_MAX_X + 0.35 &&
      z > LIFT_MIN_Z - 0.35 &&
      z < LIFT_MAX_Z + 0.35
    ) {
      return false;
    }
    // Exclude 3-Segment Command Console + 3 Gaming Chairs collider (x: -3.05..3.05, z: 9.45..11.85)
    if (x >= -3.05 && x <= 3.05 && z >= 9.45 && z <= 11.85) {
      return false;
    }
    // Exclude 3D Hologram Projector Pedestal collider on Front-East Deck
    if (
      x >= HOLOGRAM_FLOOR2_COLLIDER.minX &&
      x <= HOLOGRAM_FLOOR2_COLLIDER.maxX &&
      z >= HOLOGRAM_FLOOR2_COLLIDER.minZ &&
      z <= HOLOGRAM_FLOOR2_COLLIDER.maxZ
    ) {
      return false;
    }
    // Front Cross-Bridge (z: 8.65 .. 16.45, full width)
    if (
      x >= MEZZANINE_MIN_X + 0.7 &&
      x <= MEZZANINE_MAX_X - 0.7 &&
      z >= MEZZANINE_FRONT_MIN_Z + 0.55 &&
      z <= MEZZANINE_MAX_Z - 0.7
    ) {
      return true;
    }
    // West Wing Arm (x: -21.9 .. -16.8, z: -10.8 .. 8.7)
    if (
      x >= MEZZANINE_MIN_X + 0.7 &&
      x <= MEZZANINE_WEST_INNER_X - 0.55 &&
      z >= MEZZANINE_MIN_Z + 0.7 &&
      z <= MEZZANINE_FRONT_MIN_Z + 0.65
    ) {
      return true;
    }
    // East Wing Arm (x: +16.8 .. +21.9, z: -10.8 .. 8.7)
    if (
      x >= MEZZANINE_EAST_INNER_X + 0.55 &&
      x <= MEZZANINE_MAX_X - 0.7 &&
      z >= MEZZANINE_MIN_Z + 0.7 &&
      z <= MEZZANINE_FRONT_MIN_Z + 0.65
    ) {
      return true;
    }
    return false;
  };

  const dispose = () => {
    deckTex.dispose();
    liftSignTex.dispose();
    videotronTex.dispose();
    noSignalTex.dispose();
    leftLaptopTex.dispose();
    rightLaptopTex.dispose();
    tufResources.disposeAll();
    hologramStation.dispose();
  };

  return {
    root,
    deckGroup,
    elevatorInteractiveRoots,
    videotronInteractiveRoots,
    hologramInteractiveRoots: hologramStation.interactiveRoots,
    videotronScreenMesh: vtScreenFace,
    collisionBoxesFloor1: [
      // Panoramic Lift shaft footprint on Floor 1
      { minX: LIFT_MIN_X - 0.2, maxX: LIFT_MAX_X + 0.2, minZ: LIFT_MIN_Z - 0.2, maxZ: LIFT_MAX_Z + 0.2 },
      // East staircase footprint on Floor 1
      { minX: STAIR_MIN_X - 0.15, maxX: STAIR_MAX_X + 0.15, minZ: STAIR_START_Z - 0.2, maxZ: STAIR_TOP_LANDING_Z_END + 0.15 },
      // 8 slim interior support columns beneath the U-shaped Mezzanine
      { minX: -8.9, maxX: -8.3, minZ: 8.2, maxZ: 8.8 },
      { minX: 8.3, maxX: 8.9, minZ: 8.2, maxZ: 8.8 },
      { minX: -14.3, maxX: -13.7, minZ: 14.5, maxZ: 15.1 },
      { minX: 8.3, maxX: 8.9, minZ: 14.5, maxZ: 15.1 },
      { minX: -16.85, maxX: -16.25, minZ: 1.2, maxZ: 1.8 },
      { minX: -16.85, maxX: -16.25, minZ: -6.8, maxZ: -6.2 },
      { minX: 16.25, maxX: 16.85, minZ: 1.2, maxZ: 1.8 },
      { minX: 16.25, maxX: 16.85, minZ: -11.1, maxZ: -10.5 },
    ],
    isWalkableOnMezzanine,
    setElevatorPose,
    updateVideotronScreen,
    updateHologram: hologramStation.update,
    evaluateHologramPanelClick: hologramStation.evaluatePanelClick,
    setHdmiConnected,
    setLinkHighlight,
    setNightMode,
    dispose,
  };
}
