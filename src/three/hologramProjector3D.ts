import * as THREE from 'three';
import {
  HologramSubPartSpec,
  MEZZANINE_MODULE_MAP,
  MEZZANINE_MODULES,
  MezzanineModuleSpec,
} from '../data/mezzanineCatalog';
import {
  HologramScale,
  MezzaninePresetId,
  MezzanineStoreState,
  useMezzanineStore,
} from '../store/useMezzanineStore';
import { MEZZANINE_EYE_Y, MEZZANINE_TOP_Y } from './mezzanineConstants';
import {
  buildAccessFireSystem,
  buildCctvPidsSystem,
  buildFidsSystem,
  buildPasSystem,
  buildRadioIgcsSystem,
  buildWtmdSystem,
  buildXRaySystem,
  BuiltEquipmentUnit,
} from './proceduralModels';
import { Built42UNetworkRack, create42UNetworkRack } from './serverRack42U';

export const HOLOGRAM_STATION_WORLD = {
  x: 10.6,
  y: MEZZANINE_TOP_Y,
  z: 11.6,
  rotY: -0.22,
} as const;

export const HOLOGRAM_FLOOR2_COLLIDER = {
  minX: HOLOGRAM_STATION_WORLD.x - 1.45,
  maxX: HOLOGRAM_STATION_WORLD.x + 1.45,
  minZ: HOLOGRAM_STATION_WORLD.z - 1.15,
  maxZ: HOLOGRAM_STATION_WORLD.z + 1.15,
};

export interface HologramCameraPose {
  pos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
}

/** Computes world-space camera pose around the L2 Hologram Station for each preset. */
export function getHologramCameraPose(preset: MezzaninePresetId): HologramCameraPose {
  const origin = new THREE.Vector3(
    HOLOGRAM_STATION_WORLD.x,
    HOLOGRAM_STATION_WORLD.y,
    HOLOGRAM_STATION_WORLD.z
  );
  const rot = HOLOGRAM_STATION_WORLD.rotY;
  const toWorld = (lx: number, ly: number, lz: number) => {
    const v = new THREE.Vector3(lx, ly, lz);
    v.applyAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    v.add(origin);
    return { x: v.x, y: v.y, z: v.z };
  };

  switch (preset) {
    case 'l2_left_panel':
      return {
        pos: toWorld(-1.25, MEZZANINE_EYE_Y - MEZZANINE_TOP_Y, 2.35),
        lookAt: toWorld(-1.72, 1.88, -0.82),
      };
    case 'l2_center_showcase':
      return {
        pos: toWorld(0, MEZZANINE_EYE_Y - MEZZANINE_TOP_Y + 0.05, 2.25),
        lookAt: toWorld(0, 1.56, 0.0),
      };
    case 'l2_right_diagnostics':
      return {
        pos: toWorld(1.25, MEZZANINE_EYE_Y - MEZZANINE_TOP_Y, 2.35),
        lookAt: toWorld(1.72, 1.88, -0.82),
      };
    case 'l2_overview':
    default:
      return {
        pos: toWorld(0, MEZZANINE_EYE_Y - MEZZANINE_TOP_Y + 0.12, 3.25),
        lookAt: toWorld(0, 1.62, -0.25),
      };
  }
}

export interface HologramStationHandle {
  root: THREE.Group;
  interactiveRoots: THREE.Object3D[];
  update: (delta: number, elapsedSec: number) => void;
  evaluatePanelClick: (target: 'left_panel' | 'right_panel' | 'center_panel', uvX: number, uvY: number) => void;
  dispose: () => void;
}

const _colorTemp = new THREE.Color();

function createVolumetricBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x38bdf8) },
      uIntensity: { value: 0.85 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float edge = pow(1.0 - abs(dot(n, v)), 1.55);
        float verticalFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.42, 1.0, vUv.y));
        float scan = 0.72 + 0.28 * sin(vUv.y * 74.0 - uTime * 4.2);
        float wave = 0.8 + 0.2 * sin(vUv.x * 18.849 + uTime * 1.5);
        float alpha = (0.14 + edge * 0.42) * verticalFade * scan * wave * uIntensity;
        gl_FragColor = vec4(uColor * (0.95 + edge * 0.6), clamp(alpha, 0.0, 0.75));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createHologramGridTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const cy = 256;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 2;
  for (const r of [64, 128, 192, 242]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
    ctx.lineTo(cx + Math.cos(a) * 246, cy + Math.sin(a) * 246);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255, 219, 0, 0.75)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI / 2) + 0.22;
    ctx.beginPath();
    ctx.arc(cx, cy, 224, a0, a0 + 0.55);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createCalloutTexture(
  sub: HologramSubPartSpec,
  highlighted: boolean,
  accentHex: string,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 440;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = highlighted ? 'rgba(18, 24, 38, 0.96)' : 'rgba(10, 15, 28, 0.92)';
  ctx.fillRect(4, 4, 432, 120);

  ctx.strokeStyle = highlighted ? '#FFDB00' : accentHex;
  ctx.lineWidth = highlighted ? 5 : 3;
  ctx.strokeRect(4, 4, 432, 120);

  // Header strip
  ctx.fillStyle = highlighted ? '#FFDB00' : accentHex;
  ctx.font = '700 18px "IBM Plex Mono", monospace';
  ctx.fillText(sub.code, 18, 30);

  ctx.textAlign = 'right';
  ctx.fillStyle = highlighted ? '#f8fafc' : '#38bdf8';
  ctx.fillText(sub.statusTag, 422, 30);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  const title = sub.name_id.length > 29 ? `${sub.name_id.slice(0, 28)}…` : sub.name_id;
  ctx.fillText(title, 18, 66);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  const role = sub.role_id.length > 42 ? `${sub.role_id.slice(0, 41)}…` : sub.role_id;
  ctx.fillText(role, 18, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

interface HologramMatBaseState {
  color: THREE.Color;
  emissive: THREE.Color;
  emissiveIntensity: number;
  opacity: number;
}

interface ProjectedModelHandle {
  group: THREE.Group;
  subPartMeshes: Map<string, THREE.Mesh[]>;
  subPartAnchors: Map<string, THREE.Vector3>;
  allMeshes: THREE.Mesh[];
  floor1Unit?: BuiltEquipmentUnit;
  serverRack?: Built42UNetworkRack;
  dispose: () => void;
}

function resolveFloor1SubPartId(
  modelKind: MezzanineModuleSpec['modelKind'],
  obj: THREE.Object3D
): string {
  const compId = obj.userData.componentId as string | undefined;
  const rackUnitId = obj.userData.rackUnitId as string | undefined;
  const isOuter = Boolean(obj.userData.isOuterShell);

  switch (modelKind) {
    case 'xray_scanner':
      if (compId === 'comp-xray-conveyor' || compId === 'comp-xray-photocell') return 'xray-conveyor';
      if (
        compId === 'comp-xray-detector' ||
        compId === 'comp-xray-monoblock' ||
        compId === 'comp-xray-das' ||
        compId === 'comp-xray-pc'
      ) {
        return 'xray-array';
      }
      return 'xray-tunnel';

    case 'wtmd_hhmd':
      if (compId === 'comp-wtmd-tx' || compId === 'comp-wtmd-rx') return 'wtmd-coils';
      if (compId === 'comp-wtmd-power') return 'wtmd-hhmd';
      return 'wtmd-bridge';

    case 'pas_system':
      if (compId === 'comp-pas-aas') return 'pas-amp';
      if (compId === 'comp-pas-paging') return 'pas-call';
      return 'pas-routing';

    case 'pabx_ippbx':
      if (compId === 'comp-igcs-pabx') return 'pbx-trunk';
      if (compId === 'comp-radio-transceiver') return 'pbx-ext';
      return 'pbx-turret';

    case 'fids_telemetry':
      if (compId === 'comp-master-clock') return 'fids-clock';
      return 'fids-boards';

    case 'cctv_vms':
      if (compId === 'comp-cctv-cameras') return 'cctv-ptz';
      return 'cctv-vms';

    case 'switch_server':
      if (
        rackUnitId === 'unit_01' ||
        rackUnitId === 'unit_02' ||
        rackUnitId === 'unit_03' ||
        rackUnitId === 'unit_04' ||
        rackUnitId === 'unit_05' ||
        obj.userData.isRackCable
      ) {
        return 'net-switch';
      }
      return 'net-server';

    case 'ups_power':
      if (rackUnitId === 'unit_06' || rackUnitId === 'unit_07' || obj.userData.isUpsPedestal) {
        return 'ups-inverter';
      }
      if (compId === 'comp-fire-mcfa') return 'ups-relay';
      if (isOuter && !compId) return 'ups-battery';
      return 'ups-battery';
  }
}

function applyHoloMaterialTransform(
  mat: THREE.Material,
  accentColor: THREE.Color,
  isOuterShell: boolean,
  hasAlert: boolean
): THREE.Material {
  const cloned = mat.clone();
  if (
    cloned instanceof THREE.MeshStandardMaterial ||
    cloned instanceof THREE.MeshPhysicalMaterial
  ) {
    const hasMap = Boolean(cloned.map);
    const wasVeryTransparent = cloned.transparent && cloned.opacity < 0.55;
    if (hasMap) {
      cloned.color.lerp(accentColor, 0.24);
      if (!cloned.emissiveMap) {
        cloned.emissiveMap = cloned.map;
      }
      cloned.emissive.setHex(hasAlert ? 0xfca5a5 : 0xbae6fd);
      cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity, 0.52);
      cloned.transparent = true;
      cloned.opacity = isOuterShell ? 0.48 : 0.9;
    } else if (isOuterShell || wasVeryTransparent) {
      cloned.color.lerp(accentColor, 0.55);
      cloned.emissive.copy(accentColor);
      cloned.emissiveIntensity = 0.42;
      cloned.transparent = true;
      cloned.opacity = wasVeryTransparent ? Math.min(cloned.opacity, 0.32) : 0.28;
      cloned.depthWrite = false;
    } else {
      cloned.color.lerp(accentColor, 0.42);
      cloned.emissive.copy(accentColor);
      cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity * 0.7, 0.34);
      cloned.transparent = true;
      cloned.opacity = 0.86;
    }
    cloned.userData.holoBase = {
      color: cloned.color.clone(),
      emissive: cloned.emissive.clone(),
      emissiveIntensity: cloned.emissiveIntensity,
      opacity: cloned.opacity,
    } satisfies HologramMatBaseState;
  } else if (cloned instanceof THREE.MeshBasicMaterial) {
    cloned.color.lerp(accentColor, 0.38);
    cloned.transparent = true;
    cloned.opacity = Math.min(cloned.opacity || 0.85, 0.88);
    cloned.userData.holoBase = {
      color: cloned.color.clone(),
      emissive: accentColor.clone(),
      emissiveIntensity: 0.7,
      opacity: cloned.opacity,
    } satisfies HologramMatBaseState;
  }
  return cloned;
}

function applySubPartHighlightState(
  model: ProjectedModelHandle,
  selectedSubPartId: string | null,
  hasAlert: boolean
): void {
  const goldColor = new THREE.Color(0xfef08a);
  const goldEmissive = new THREE.Color(hasAlert ? 0xf87171 : 0xffdb00);

  for (const mesh of model.allMeshes) {
    const subId = mesh.userData.holoSubPartId as string | undefined;
    const isSelected = Boolean(selectedSubPartId && subId === selectedSubPartId);
    const hasSelection = Boolean(selectedSubPartId);

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const base = m.userData.holoBase as HologramMatBaseState | undefined;
      if (!base) continue;

      if (
        m instanceof THREE.MeshStandardMaterial ||
        m instanceof THREE.MeshPhysicalMaterial
      ) {
        if (isSelected) {
          m.color.copy(base.color).lerp(goldColor, 0.55);
          m.emissive.copy(goldEmissive);
          m.emissiveIntensity = 1.35;
          m.opacity = Math.max(base.opacity, 0.92);
        } else if (hasSelection) {
          m.color.copy(base.color);
          m.emissive.copy(base.emissive);
          m.emissiveIntensity = base.emissiveIntensity * 0.55;
          m.opacity = base.opacity * 0.68;
        } else {
          m.color.copy(base.color);
          m.emissive.copy(base.emissive);
          m.emissiveIntensity = base.emissiveIntensity;
          m.opacity = base.opacity;
        }
      } else if (m instanceof THREE.MeshBasicMaterial) {
        m.opacity = isSelected ? 0.96 : hasSelection ? base.opacity * 0.65 : base.opacity;
      }
    }
  }
}

/**
 * Instantiates the actual Floor 1 ELBAN 3D equipment assemblies as the visual
 * reference inside the L2 Hologram Projector, normalized & stylized as a volumetric hologram.
 */
function buildAirportTechHologramModel(
  mod: MezzanineModuleSpec,
  selectedSubPartId: string | null,
  hasAlert: boolean,
  aniso: number
): ProjectedModelHandle {
  const outerGroup = new THREE.Group();
  const modelHolder = new THREE.Group();
  outerGroup.add(modelHolder);

  const subPartMeshes = new Map<string, THREE.Mesh[]>();
  const subPartAnchors = new Map<string, THREE.Vector3>();
  const allMeshes: THREE.Mesh[] = [];
  const disposableSet = new Set<{ dispose: () => void }>();

  const accentHex = hasAlert ? '#ef4444' : mod.accentHex;
  const accentColor = new THREE.Color(accentHex);
  const edgeMat = new THREE.LineBasicMaterial({
    color: hasAlert ? 0xf87171 : accentColor,
    transparent: true,
    opacity: 0.42,
  });
  disposableSet.add(edgeMat);

  let floor1Unit: BuiltEquipmentUnit | undefined;
  let serverRack: Built42UNetworkRack | undefined;

  if (mod.modelKind === 'xray_scanner') {
    floor1Unit = buildXRaySystem(aniso);
    modelHolder.add(floor1Unit.root);
  } else if (mod.modelKind === 'wtmd_hhmd') {
    floor1Unit = buildWtmdSystem(aniso);
    modelHolder.add(floor1Unit.root);
  } else if (mod.modelKind === 'pas_system') {
    floor1Unit = buildPasSystem(aniso);
    modelHolder.add(floor1Unit.root);
  } else if (mod.modelKind === 'pabx_ippbx') {
    floor1Unit = buildRadioIgcsSystem();
    modelHolder.add(floor1Unit.root);
  } else if (mod.modelKind === 'fids_telemetry') {
    floor1Unit = buildFidsSystem(aniso);
    modelHolder.add(floor1Unit.root);
  } else if (mod.modelKind === 'cctv_vms') {
    floor1Unit = buildCctvPidsSystem(aniso);
    modelHolder.add(floor1Unit.root);
  } else if (mod.modelKind === 'switch_server') {
    serverRack = create42UNetworkRack(aniso, { compactMode: false });
    serverRack.frontDoorPivot.rotation.y = -1.05;
    serverRack.updateKvmPose(0.76);
    serverRack.updateUpsLcd(231, 100, 34, hasAlert);
    serverRack.updateKvmScreen('r360', hasAlert);
    serverRack.cablesGroup.traverse((c) => {
      c.userData.isRackCable = true;
    });
    modelHolder.add(serverRack.rootGroup);
  } else {
    // UPS & Protection Relay: Floor 1 42U APC Smart-UPS + 6-Way PDU alongside Floor 1 Access & MCFA Protection System
    floor1Unit = buildAccessFireSystem();
    floor1Unit.root.position.set(0.55, 0, 0);
    modelHolder.add(floor1Unit.root);

    serverRack = create42UNetworkRack(aniso, { compactMode: true });
    serverRack.updateUpsLcd(231, 100, 38, hasAlert);
    const u6 = serverRack.unitHandles.get('unit_06');
    const u7 = serverRack.unitHandles.get('unit_07');
    serverRack.rootGroup.children.forEach((child) => {
      child.visible = child === u6?.group || child === u7?.group;
    });
    serverRack.rootGroup.position.set(-1.35, 0.35, 0);
    serverRack.rootGroup.scale.setScalar(1.45);
    modelHolder.add(serverRack.rootGroup);

    // Compact pedestal housing around the Floor 1 APC Smart-UPS & PDU units
    const upsFrameGeo = new THREE.BoxGeometry(0.76, 0.44, 0.72);
    const upsFrameMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.45,
      metalness: 0.65,
    });
    disposableSet.add(upsFrameGeo);
    disposableSet.add(upsFrameMat);
    const upsFrame = new THREE.Mesh(upsFrameGeo, upsFrameMat);
    upsFrame.position.set(0, 0.34, 0.03);
    upsFrame.userData.isOuterShell = true;
    upsFrame.userData.isUpsPedestal = true;
    serverRack.rootGroup.add(upsFrame);
  }

  // Transform all Floor 1 meshes into holographic materials + tag sub-parts + compute tight bounds
  outerGroup.updateMatrixWorld(true);
  const tightBounds = new THREE.Box3();
  const meshBox = new THREE.Box3();
  const meshSize = new THREE.Vector3();
  const meshesToProcess: THREE.Mesh[] = [];

  modelHolder.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshesToProcess.push(obj as THREE.Mesh);
    }
  });

  for (const mesh of meshesToProcess) {
    if (!mesh.visible || mesh.userData.isWaveEffect) {
      if (mesh.userData.isWaveEffect) {
        mesh.visible = false;
      }
      continue;
    }

    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.isHologramStation = true;
    mesh.userData.hologramTarget = 'model';

    const subId = resolveFloor1SubPartId(mod.modelKind, mesh);
    mesh.userData.holoSubPartId = subId;
    const list = subPartMeshes.get(subId) ?? [];
    list.push(mesh);
    subPartMeshes.set(subId, list);
    allMeshes.push(mesh);

    // Track original geometry & textures for clean disposal
    disposableSet.add(mesh.geometry);
    const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const isOuter = Boolean(mesh.userData.isOuterShell);
    const newMats = origMats.map((m) => {
      const std = m as THREE.MeshStandardMaterial;
      if (std.map) disposableSet.add(std.map);
      if (std.emissiveMap) disposableSet.add(std.emissiveMap);
      disposableSet.add(m);
      const transformed = applyHoloMaterialTransform(m, accentColor, isOuter, hasAlert);
      disposableSet.add(transformed);
      return transformed;
    });
    mesh.material = Array.isArray(mesh.material) ? newMats : newMats[0];

    // Expand tight bounding box over actual Floor 1 equipment meshes
    meshBox.setFromObject(mesh);
    if (!meshBox.isEmpty()) {
      tightBounds.union(meshBox);
      meshBox.getSize(meshSize);
      const vCount = mesh.geometry.attributes.position?.count ?? 0;
      const maxDim = Math.max(meshSize.x, meshSize.y, meshSize.z);
      if (vCount > 0 && vCount <= 1600 && maxDim > 0.14) {
        const edgeGeo = new THREE.EdgesGeometry(mesh.geometry, 28);
        disposableSet.add(edgeGeo);
        const lines = new THREE.LineSegments(edgeGeo, edgeMat);
        lines.raycast = () => {};
        mesh.add(lines);
      }
    }
  }

  // Normalize Floor 1 assembly scale & position to sit centered inside the L2 Hologram beam cone
  const fullSize = new THREE.Vector3();
  const fullCenter = new THREE.Vector3();
  tightBounds.getSize(fullSize);
  tightBounds.getCenter(fullCenter);

  const fitScale = Math.min(
    1.26 / Math.max(fullSize.x, fullSize.z, 0.01),
    0.96 / Math.max(fullSize.y, 0.01)
  );
  modelHolder.scale.setScalar(fitScale);
  modelHolder.position.set(
    -fullCenter.x * fitScale,
    -fullCenter.y * fitScale,
    -fullCenter.z * fitScale
  );

  // Compute normalized 3D callout anchors per sub-part directly from Floor 1 mesh bounds
  outerGroup.updateMatrixWorld(true);
  for (const sub of mod.subParts) {
    const meshes = subPartMeshes.get(sub.id);
    if (meshes && meshes.length > 0) {
      const subBox = new THREE.Box3();
      for (const m of meshes) {
        meshBox.setFromObject(m);
        if (!meshBox.isEmpty()) subBox.union(meshBox);
      }
      const c = new THREE.Vector3();
      subBox.getCenter(c);
      c.x = THREE.MathUtils.clamp(c.x, -0.48, 0.48);
      c.y = THREE.MathUtils.clamp(c.y, -0.36, 0.38);
      c.z = THREE.MathUtils.clamp(c.z, -0.36, 0.36);
      subPartAnchors.set(sub.id, c);
    } else {
      subPartAnchors.set(sub.id, new THREE.Vector3(...sub.anchor));
    }
  }

  const handle: ProjectedModelHandle = {
    group: outerGroup,
    subPartMeshes,
    subPartAnchors,
    allMeshes,
    floor1Unit,
    serverRack,
    dispose: () => {
      if (serverRack) {
        serverRack.dispose();
      }
      for (const d of disposableSet) {
        d.dispose();
      }
    },
  };

  applySubPartHighlightState(handle, selectedSubPartId, hasAlert);
  return handle;
}

function drawLeftPanelCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: MezzanineStoreState,
  hoverRowIdx: number | null
) {
  ctx.fillStyle = '#070c17';
  ctx.fillRect(0, 0, w, h);

  // Frame
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Header
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(6, 6, w - 12, 68);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 17px "IBM Plex Mono", monospace';
  ctx.fillText('LEFT PANEL · KATALOG AIRPORT TECH', 22, 32);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Pilih & Proyeksikan ke Hologram', 22, 60);

  // 8 Module Rows (clickable UV rows!)
  const startY = 86;
  const rowH = 65;
  MEZZANINE_MODULES.forEach((mod, idx) => {
    const y = startY + idx * rowH;
    const isEquipped = s.mezzanine.equippedDeviceId === mod.id;
    const isSelected = s.mezzanine.selectedCandidateId === mod.id;
    const isHover = hoverRowIdx === idx;

    ctx.fillStyle = isEquipped
      ? 'rgba(6, 182, 212, 0.22)'
      : isHover || isSelected
        ? 'rgba(51, 65, 85, 0.72)'
        : 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(16, y, w - 32, rowH - 7);

    ctx.strokeStyle = isEquipped ? '#FFDB00' : isSelected ? '#38bdf8' : '#334155';
    ctx.lineWidth = isEquipped ? 3 : 1.5;
    ctx.strokeRect(16, y, w - 32, rowH - 7);

    ctx.fillStyle = mod.accentHex;
    ctx.font = '700 15px "IBM Plex Mono", monospace';
    ctx.fillText(`${idx + 1}. ${mod.code}`, 28, y + 22);

    ctx.textAlign = 'right';
    ctx.fillStyle = isEquipped ? '#FFDB00' : '#38bdf8';
    ctx.fillText(isEquipped ? '[ ACTIVE EQUIP ]' : '[ + SELECT ]', w - 28, y + 22);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
    const label = mod.name_id.length > 35 ? `${mod.name_id.slice(0, 34)}…` : mod.name_id;
    ctx.fillText(label, 28, y + 46);
  });

  // Footer instruction
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText('KLIK BARIS PERANGKAT UNTUK PROYEKSI 3D', 22, h - 18);
}

function drawCenterPanelCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: MezzanineStoreState
) {
  ctx.fillStyle = '#070c17';
  ctx.fillRect(0, 0, w, h);

  const equipped = s.mezzanine.equippedDeviceId
    ? MEZZANINE_MODULE_MAP[s.mezzanine.equippedDeviceId]
    : undefined;
  const hasAlert = s.diagnostics.floor1Alerts.some((a) => a.severity === 'ALARM') || s.diagnostics.actuatorActive;

  ctx.strokeStyle = hasAlert ? '#ef4444' : equipped ? equipped.accentHex : '#f59e0b';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Header
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(6, 6, w - 12, 74);
  ctx.fillStyle = '#FFDB00';
  ctx.font = '700 17px "IBM Plex Mono", monospace';
  ctx.fillText('CENTER SHOWCASE · 3D HOLOGRAM PROJECTOR', 24, 32);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    equipped ? equipped.name_id : 'PROYEKTOR SIAGA (TIDAK ADA PERANGKAT)',
    24,
    64,
    w - 48
  );

  // Telemetry chips row
  const chips = [
    `SKALA: ${s.mezzanine.hologramScale === 0 ? 'OFF' : `${s.mezzanine.hologramScale.toFixed(1)}x`} (Z)`,
    `ORBIT: ${s.mezzanine.orbitalRingsVisible ? 'ON' : 'OFF'}`,
    `LABEL 3D: ${s.mezzanine.show3DLabels ? 'ON' : 'OFF'}`,
    `ZOOM: ${s.mezzanine.hologramZoom.toFixed(1)}x`,
  ];
  chips.forEach((txt, i) => {
    const bx = 24 + i * 150;
    ctx.fillStyle = '#111827';
    ctx.fillRect(bx, 96, 140, 42);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, 96, 140, 42);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 15px "IBM Plex Mono", monospace';
    ctx.fillText(txt, bx + 10, 122);
  });

  // Device details & subparts
  if (equipped) {
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    const sum1 = equipped.summary_id.slice(0, 56);
    const sum2 = equipped.summary_id.slice(56, 112);
    ctx.fillText(sum1, 24, 174);
    if (sum2) ctx.fillText(sum2, 24, 200);

    ctx.fillStyle = '#FFDB00';
    ctx.font = '700 16px "IBM Plex Mono", monospace';
    ctx.fillText(`PROTOKOL: ${equipped.protocol}  ·  TEGANGAN: ${equipped.voltage}`, 24, 240);

    // Subparts preview
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('SUB-KOMPONEN AKTIF (3D CALLOUT):', 24, 278);
    equipped.subParts.slice(0, 3).forEach((sp, i) => {
      const sy = 292 + i * 52;
      const isActiveSub = s.mezzanine.selectedSubPartId === sp.id;
      ctx.fillStyle = isActiveSub ? 'rgba(255, 219, 0, 0.18)' : 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(24, sy, w - 48, 44);
      ctx.strokeStyle = isActiveSub ? '#FFDB00' : '#334155';
      ctx.strokeRect(24, sy, w - 48, 44);
      ctx.fillStyle = isActiveSub ? '#FFDB00' : '#38bdf8';
      ctx.font = '700 15px "IBM Plex Mono", monospace';
      ctx.fillText(`${sp.code} · ${sp.name_id}`, 36, sy + 27);
    });
  } else {
    ctx.fillStyle = '#fca5a5';
    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Status terputus (DISCONNECTED). Pilih perangkat di Left Panel.', 24, 200);
  }
}

function drawRightPanelCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  s: MezzanineStoreState,
  elapsedSec: number
) {
  ctx.fillStyle = '#070c17';
  ctx.fillRect(0, 0, w, h);

  const equipped = s.mezzanine.equippedDeviceId
    ? MEZZANINE_MODULE_MAP[s.mezzanine.equippedDeviceId]
    : undefined;
  const connected = s.diagnostics.connectionState !== 'DISCONNECTED' && Boolean(equipped);
  const hasAlert = s.diagnostics.floor1Alerts.some((a) => a.severity === 'ALARM');

  ctx.strokeStyle = !connected ? '#ef4444' : hasAlert ? '#f59e0b' : '#10b981';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  // Header
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(6, 6, w - 12, 68);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 17px "IBM Plex Mono", monospace';
  ctx.fillText('RIGHT DIAGNOSTICS · SINYAL & SKEMATIK', 22, 32);
  ctx.fillStyle = connected ? '#34d399' : '#f87171';
  ctx.font = '800 22px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${s.diagnostics.connectionState} · ${s.diagnostics.voltageReading.toFixed(1)}V · ${s.diagnostics.waveformFrequencyHz}Hz`,
    22,
    60
  );

  // Live Oscilloscope Area
  const sx = 20;
  const sy = 88;
  const sw = w - 40;
  const sh = 175;
  ctx.fillStyle = '#04070e';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 1;
  for (let gx = sx + 44; gx < sx + sw; gx += 44) {
    ctx.beginPath();
    ctx.moveTo(gx, sy);
    ctx.lineTo(gx, sy + sh);
    ctx.stroke();
  }
  for (let gy = sy + 35; gy < sy + sh; gy += 35) {
    ctx.beginPath();
    ctx.moveTo(sx, gy);
    ctx.lineTo(sx + sw, gy);
    ctx.stroke();
  }

  ctx.strokeStyle = connected ? equipped?.accentHex ?? '#38bdf8' : '#ef4444';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const phase = elapsedSec * 4.5;
  for (let x = 0; x <= sw; x += 3) {
    const t = x / sw;
    let yNorm = 0;
    if (connected && equipped) {
      const cycles = Math.max(2, s.diagnostics.waveformFrequencyHz * 0.12);
      const a = t * Math.PI * 2 * cycles + phase;
      if (equipped.waveform === 'square') yNorm = Math.sin(a) >= 0 ? 0.72 : -0.72;
      else if (equipped.waveform === 'pulse') yNorm = Math.sin(a) > 0.65 ? 0.85 : -0.25;
      else if (equipped.waveform === 'dual_carrier')
        yNorm = Math.sin(a) * 0.56 + Math.sin(a * 3.1) * 0.34;
      else yNorm = Math.sin(a) * 0.76;
    }
    const py = sy + sh * 0.5 - yNorm * (sh * 0.36);
    if (x === 0) ctx.moveTo(sx + x, py);
    else ctx.lineTo(sx + x, py);
  }
  ctx.stroke();

  // 4-Block Schematic Flow
  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 15px "IBM Plex Mono", monospace';
  ctx.fillText('DIAGRAM BLOK SKEMATIK:', 20, 290);

  const blocks = equipped?.schematicBlocks ?? ['BUS ISOLATED', 'NO CARRIER', 'STANDBY', 'OFFLINE'];
  blocks.forEach((blk, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const bx = 20 + col * 240;
    const by = 304 + row * 56;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx, by, 228, 46);
    ctx.strokeStyle = connected ? '#38bdf8' : '#7f1d1d';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, 228, 46);
    ctx.fillStyle = '#FFDB00';
    ctx.font = '700 15px "IBM Plex Mono", monospace';
    ctx.fillText(`${i + 1}. ${blk}`, bx + 12, by + 29);
  });

  // Alert / Interlock Status box
  const latestAlert = s.diagnostics.floor1Alerts[0];
  ctx.fillStyle = hasAlert ? 'rgba(127, 29, 29, 0.55)' : 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(20, 426, w - 40, 92);
  ctx.strokeStyle = hasAlert ? '#ef4444' : '#334155';
  ctx.strokeRect(20, 426, w - 40, 92);
  ctx.fillStyle = hasAlert ? '#fca5a5' : '#34d399';
  ctx.font = '700 15px "IBM Plex Mono", monospace';
  ctx.fillText(
    `SYNC TELEMETRI: VLAN ${s.diagnostics.ciscoVlanHealthPct.toFixed(1)}% · FW ${s.diagnostics.firmwareVersion}`,
    32,
    454
  );
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  const msg = latestAlert?.message_id ?? 'Nominal';
  ctx.fillText(msg.slice(0, 44), 32, 488);

  // Clickable DISCONNECT / RECONNECT Action Bar on 3D Panel
  ctx.fillStyle = connected ? '#b91c1c' : '#0284c7';
  ctx.fillRect(20, h - 88, w - 40, 62);
  ctx.strokeStyle = connected ? '#fca5a5' : '#7dd3fc';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, h - 88, w - 40, 62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px "IBM Plex Mono", monospace';
  ctx.fillText(connected ? '[ DISCONNECT DEVICE ]' : '[ RECONNECT / EQUIP ]', w * 0.5, h - 50);
  ctx.textAlign = 'left';
}

export function createHologramProjectorStation(maxAniso: number): HologramStationHandle {
  const root = new THREE.Group();
  root.position.set(
    HOLOGRAM_STATION_WORLD.x,
    HOLOGRAM_STATION_WORLD.y,
    HOLOGRAM_STATION_WORLD.z
  );
  root.rotation.y = HOLOGRAM_STATION_WORLD.rotY;

  const interactiveRoots: THREE.Object3D[] = [root];
  const aniso = Math.min(8, maxAniso);

  const matPedestalDark = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughness: 0.36,
    metalness: 0.78,
  });
  const matPedestalTrim = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.85,
  });
  const matPadRing = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const matPadCore = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.65,
    roughness: 0.15,
  });
  const matRingOrbit = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const matRingOrbitAccent = new THREE.MeshBasicMaterial({
    color: 0xffdb00,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  // 1. Sleek Pedestal Desk + Base Projector Pad (grounded cleanly at local y = 0)
  const plinthFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.08, 8), matPedestalDark);
  plinthFoot.position.y = 0.04;
  plinthFoot.castShadow = true;
  plinthFoot.receiveShadow = true;

  const pedestalColumn = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 0.74, 8), matPedestalDark);
  pedestalColumn.position.y = 0.45;
  pedestalColumn.castShadow = true;

  const tableDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.04, 0.08, 8), matPedestalDark);
  tableDeck.position.y = 0.86;
  tableDeck.castShadow = true;
  tableDeck.receiveShadow = true;

  const tableTrim = new THREE.Mesh(new THREE.TorusGeometry(1.14, 0.022, 8, 8), matPedestalTrim);
  tableTrim.rotation.x = Math.PI / 2;
  tableTrim.rotation.z = Math.PI / 8;
  tableTrim.position.y = 0.895;

  // Base Projector Pad Rings & Lens Emitters
  const padHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.045, 32), matPedestalTrim);
  padHousing.position.y = 0.92;

  const padEmissiveRing = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 10, 48), matPadRing);
  padEmissiveRing.rotation.x = Math.PI / 2;
  padEmissiveRing.position.y = 0.946;

  const padCoreDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.015, 32), matPadCore);
  padCoreDisc.position.y = 0.945;

  const holoGridTex = createHologramGridTexture(aniso);
  const matGridPlane = new THREE.MeshBasicMaterial({
    map: holoGridTex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const gridDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 1.32), matGridPlane);
  gridDisc.rotation.x = -Math.PI / 2;
  gridDisc.position.y = 0.962;
  gridDisc.raycast = () => {};

  // Front Console Buttons strip (Scale / Labels / Disconnect physical indicator keys)
  for (let b = -1; b <= 1; b++) {
    const keyMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.025, 0.09),
      b === 1 ? matPadCore : matPadRing
    );
    keyMesh.position.set(b * 0.24, 0.905, 0.92);
    root.add(keyMesh);
  }

  root.add(
    plinthFoot,
    pedestalColumn,
    tableDeck,
    tableTrim,
    padHousing,
    padEmissiveRing,
    padCoreDisc,
    gridDisc
  );
  root.traverse((o) => {
    o.userData.isHologramStation = true;
    o.userData.hologramTarget = 'pad';
  });

  // 2. Volumetric Beam Shader Cone
  const beamMat = createVolumetricBeamMaterial();
  const beamCone = new THREE.Mesh(
    new THREE.CylinderGeometry(1.02, 0.48, 1.56, 36, 1, true),
    beamMat
  );
  beamCone.position.y = 1.72;
  beamCone.renderOrder = 4;
  beamCone.raycast = () => {};
  root.add(beamCone);

  // 3. Orbital Holographic Rings Group
  const ringsGroup = new THREE.Group();
  ringsGroup.position.y = 1.54;
  const orbitRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.011, 8, 64), matRingOrbit);
  orbitRing1.rotation.x = Math.PI / 2 - 0.18;
  orbitRing1.raycast = () => {};
  const orbitRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.009, 8, 64), matRingOrbitAccent);
  orbitRing2.rotation.x = Math.PI / 2 + 0.22;
  orbitRing2.rotation.y = 0.4;
  orbitRing2.raycast = () => {};
  const orbitRingBase = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.012, 8, 64), matRingOrbit);
  orbitRingBase.rotation.x = Math.PI / 2;
  orbitRingBase.position.y = -0.48;
  orbitRingBase.raycast = () => {};
  ringsGroup.add(orbitRing1, orbitRing2, orbitRingBase);
  root.add(ringsGroup);

  // 4. Hologram Projected Model Holder & 3D Callouts Holder
  const hologramStage = new THREE.Group();
  hologramStage.position.y = 1.52;
  root.add(hologramStage);

  const calloutsGroup = new THREE.Group();
  hologramStage.add(calloutsGroup);

  // 5. 3-Panel Floating 3D HUD (Left Panel, Center Showcase, Right Diagnostics)
  const panelsGroup = new THREE.Group();
  root.add(panelsGroup);

  const createPanelMesh = (
    cw: number,
    ch: number,
    pw: number,
    ph: number,
    px: number,
    py: number,
    pz: number,
    rotY: number,
    target: 'left_panel' | 'center_panel' | 'right_panel'
  ) => {
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.94,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
    mesh.position.set(px, py, pz);
    mesh.rotation.y = rotY;
    mesh.userData.isHologramStation = true;
    mesh.userData.hologramTarget = target;
    panelsGroup.add(mesh);

    // Thin illuminated bezel behind floating holographic panel
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(pw + 0.05, ph + 0.05, 0.02),
      matPedestalDark
    );
    backing.position.set(px, py, pz);
    backing.rotation.y = rotY;
    backing.translateZ(-0.016);
    backing.userData.isHologramStation = true;
    backing.userData.hologramTarget = target;
    panelsGroup.add(backing);

    return { canvas, ctx, tex, mesh };
  };

  const leftPanel = createPanelMesh(512, 640, 1.18, 1.48, -1.62, 1.88, -0.82, 0.34, 'left_panel');
  const centerPanel = createPanelMesh(640, 480, 1.66, 1.24, 0, 2.04, -1.16, 0, 'center_panel');
  const rightPanel = createPanelMesh(512, 640, 1.18, 1.48, 1.62, 1.88, -0.82, -0.34, 'right_panel');

  let activeModel: ProjectedModelHandle | null = null;
  let lastBuildKey = '';
  let lastSubPartKey = '';
  let lastPanelKey = '';
  let lastScopeTick = -1;
  let lastClockSec = -1;
  const calloutDisposables: Array<{ dispose: () => void }> = [];

  const clearCallouts = () => {
    while (calloutsGroup.children.length > 0) {
      calloutsGroup.remove(calloutsGroup.children[0]);
    }
    for (const d of calloutDisposables) d.dispose();
    calloutDisposables.length = 0;
  };

  const clearActiveModel = () => {
    clearCallouts();
    if (activeModel) {
      hologramStage.remove(activeModel.group);
      activeModel.dispose();
      activeModel = null;
    }
  };

  const rebuildCallouts = (
    mod: MezzanineModuleSpec,
    model: ProjectedModelHandle,
    selectedSubPartId: string | null,
    hasAlert: boolean
  ) => {
    clearCallouts();
    const total = mod.subParts.length;
    mod.subParts.forEach((sub, idx) => {
      const highlighted = selectedSubPartId === sub.id;
      const tex = createCalloutTexture(sub, highlighted, hasAlert ? '#ef4444' : mod.accentHex, aniso);
      const spriteMat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMat);

      const anchor = model.subPartAnchors.get(sub.id) ?? new THREE.Vector3(...sub.anchor);
      // Fan callout sprites cleanly left/top/right around the Floor 1 hologram so they stay unobstructed
      const xSide = total === 2 ? (idx === 0 ? -0.68 : 0.68) : idx === 0 ? -0.7 : idx === 1 ? 0 : 0.7;
      const yLift = total === 3 && idx === 1 ? 0.56 : 0.24 - idx * 0.08;
      const labelPos = new THREE.Vector3(
        xSide === 0 ? anchor.x * 0.4 : xSide,
        Math.max(anchor.y + yLift, -0.18),
        anchor.z + 0.18
      );

      sprite.position.copy(labelPos);
      sprite.scale.set(0.56, 0.165, 1);
      sprite.userData.isHologramStation = true;
      sprite.userData.hologramTarget = 'model';
      sprite.userData.holoSubPartId = sub.id;

      const leaderEnd = anchor.clone().lerp(labelPos, 0.78);
      const lineGeo = new THREE.BufferGeometry().setFromPoints([anchor, leaderEnd]);
      const lineMat = new THREE.LineBasicMaterial({
        color: highlighted ? 0xffdb00 : hasAlert ? 0xef4444 : 0x7dd3fc,
        transparent: true,
        opacity: 0.9,
      });
      const leader = new THREE.Line(lineGeo, lineMat);
      leader.raycast = () => {};
      calloutsGroup.add(leader, sprite);
      calloutDisposables.push(tex, spriteMat, lineGeo, lineMat);
    });
  };

  const rebuildHologramProjection = (s: MezzanineStoreState) => {
    clearActiveModel();
    const equippedId = s.mezzanine.equippedDeviceId;
    if (!equippedId || s.mezzanine.hologramScale === 0) return;
    const mod = MEZZANINE_MODULE_MAP[equippedId];
    if (!mod) return;

    const hasAlert =
      s.diagnostics.floor1Alerts.some((a) => a.severity === 'ALARM') || s.diagnostics.actuatorActive;
    activeModel = buildAirportTechHologramModel(mod, s.mezzanine.selectedSubPartId, hasAlert, aniso);
    hologramStage.add(activeModel.group);
    rebuildCallouts(mod, activeModel, s.mezzanine.selectedSubPartId, hasAlert);
  };

  const evaluatePanelClick = (
    target: 'left_panel' | 'right_panel' | 'center_panel',
    uvX: number,
    uvY: number
  ) => {
    const store = useMezzanineStore.getState();
    const canvasY = (1 - uvY) * 640;

    if (target === 'left_panel') {
      const rowIdx = Math.floor((canvasY - 86) / 65);
      if (rowIdx >= 0 && rowIdx < MEZZANINE_MODULES.length) {
        const mod = MEZZANINE_MODULES[rowIdx];
        store.equipDevice(mod.id);
        return;
      }
    }

    if (target === 'right_panel') {
      if (canvasY >= 640 - 96 && uvX >= 0.04 && uvX <= 0.96) {
        if (store.mezzanine.equippedDeviceId) {
          store.disconnectDevice();
        } else {
          store.equipDevice(store.mezzanine.selectedCandidateId);
        }
        return;
      }
    }

    if (target === 'center_panel') {
      store.setDrawerOpen(true, 'inventory');
    }
  };

  const update = (delta: number, elapsedSec: number) => {
    const s = useMezzanineStore.getState();
    const equippedId = s.mezzanine.equippedDeviceId;
    const mod = equippedId ? MEZZANINE_MODULE_MAP[equippedId] : undefined;
    const connected = s.diagnostics.connectionState !== 'DISCONNECTED' && Boolean(mod);
    const hasAlert =
      s.diagnostics.floor1Alerts.some((a) => a.severity === 'ALARM') || s.diagnostics.actuatorActive;
    const holoActive = connected && s.mezzanine.hologramScale > 0;

    const buildKey = `${equippedId ?? 'NONE'}|${s.mezzanine.hologramScale === 0 ? 'OFF' : 'ON'}|${
      hasAlert ? 'ALR' : 'OK'
    }`;
    const subKey = `${buildKey}|${s.mezzanine.selectedSubPartId ?? 'NONE'}`;

    if (buildKey !== lastBuildKey) {
      lastBuildKey = buildKey;
      lastSubPartKey = subKey;
      lastClockSec = -1;
      rebuildHologramProjection(s);
    } else if (subKey !== lastSubPartKey && activeModel && mod) {
      lastSubPartKey = subKey;
      applySubPartHighlightState(activeModel, s.mezzanine.selectedSubPartId, hasAlert);
      rebuildCallouts(mod, activeModel, s.mezzanine.selectedSubPartId, hasAlert);
    }

    // Pad & Volumetric Cone reactivity
    if (!holoActive) {
      _colorTemp.setHex(s.diagnostics.connectionState === 'DISCONNECTED' ? 0xf59e0b : 0x334155);
      matPadRing.emissive.copy(_colorTemp);
      matPadRing.emissiveIntensity = 0.55;
      matPadCore.emissive.copy(_colorTemp);
      matPadCore.emissiveIntensity = 0.45;
      beamCone.visible = false;
      ringsGroup.visible = false;
    } else {
      _colorTemp.set(hasAlert ? '#ef4444' : mod?.accentHex ?? '#38bdf8');
      matPadRing.emissive.copy(_colorTemp);
      matPadRing.emissiveIntensity = 1.45 + Math.sin(elapsedSec * 3.2) * 0.25;
      matPadCore.emissive.copy(_colorTemp);
      matPadCore.emissiveIntensity = 1.65;
      beamCone.visible = true;
      beamMat.uniforms.uTime.value = elapsedSec;
      beamMat.uniforms.uColor.value.copy(_colorTemp);
      beamMat.uniforms.uIntensity.value = s.mezzanine.hologramScale === 1.5 ? 1.0 : 0.8;
      ringsGroup.visible = s.mezzanine.orbitalRingsVisible;
      orbitRing1.rotation.z = elapsedSec * 0.55;
      orbitRing2.rotation.z = -elapsedSec * 0.42;
    }

    gridDisc.rotation.z = elapsedSec * 0.16;

    // Hologram Stage scale, gentle levitation & interactive rotation
    if (activeModel) {
      const targetScale = s.mezzanine.hologramScale * s.mezzanine.hologramZoom * 0.94;
      hologramStage.scale.setScalar(targetScale);
      hologramStage.position.y = 1.54 + Math.sin(elapsedSec * 1.8) * 0.032;
      if (s.mezzanine.autoRotateHologram) {
        hologramStage.rotation.y += delta * 0.36;
      } else {
        hologramStage.rotation.y = s.mezzanine.hologramYawOffset;
      }

      // Live animations inherited directly from Floor 1 hardware rigs
      const anim = activeModel.floor1Unit?.animatedParts;
      if (anim?.conveyorBags) {
        for (const bag of anim.conveyorBags) {
          bag.position.x = ((elapsedSec * 0.52) % 1) * 4.3 - 2.35;
        }
      }
      if (anim?.ptzHead) {
        anim.ptzHead.rotation.y = Math.sin(elapsedSec * 0.9) * 0.85;
      }
      if (anim?.radarDish) {
        anim.radarDish.rotation.y = elapsedSec * 1.6;
      }
      const secNow = Math.floor(elapsedSec);
      if (secNow !== lastClockSec) {
        lastClockSec = secNow;
        const nowDate = new Date();
        anim?.fidsUpdater?.(nowDate);
        anim?.clockUpdater?.(nowDate);
      }

      if (anim?.pasRig) {
        const paActive = s.diagnostics.paRoutedZones.length > 0 || hasAlert;
        anim.pasRig.pttGlowRingMat.emissiveIntensity = paActive
          ? 1.55 + Math.sin(elapsedSec * 5) * 0.4
          : 0.45;
        anim.pasRig.rackPulseMats.forEach((m, idx) => {
          m.emissiveIntensity = paActive
            ? 0.75 + Math.sin(elapsedSec * 8 + idx * 0.7) * 0.5
            : 0.28;
        });
        anim.pasRig.streams.forEach((stream) => {
          stream.packets.forEach((pkt, pIdx) => {
            const t = (elapsedSec * (paActive ? 0.65 : 0.25) + pIdx / stream.packets.length) % 1;
            stream.curve.getPointAt(t, pkt.position);
          });
        });
      }

      if (activeModel.serverRack) {
        for (const imp of activeModel.serverRack.roofFanImpellers) {
          imp.rotation.y += delta * 8.5;
        }
        for (const runner of activeModel.serverRack.packetRunners) {
          const t = (elapsedSec * runner.speed + runner.offset) % 1;
          runner.curve.getPointAt(t, runner.mesh.position);
        }
        activeModel.serverRack.updateUpsLcd(
          Math.round(220 + s.diagnostics.voltageReading * 0.22),
          hasAlert ? 84 : 100,
          hasAlert ? 74 : 36,
          hasAlert
        );
      }
    }

    calloutsGroup.visible = s.mezzanine.show3DLabels && holoActive;
    panelsGroup.visible = s.mezzanine.showFloatingPanels;

    // Update 3-Panel Floating 3D HUD CanvasTextures
    if (panelsGroup.visible) {
      const panelKey = `${equippedId ?? 'NONE'}|${s.mezzanine.selectedCandidateId}|${
        s.mezzanine.selectedSubPartId ?? 'NONE'
      }|${s.mezzanine.hologramScale}|${s.mezzanine.hologramZoom}|${
        s.mezzanine.orbitalRingsVisible
      }|${s.mezzanine.show3DLabels}|${s.diagnostics.connectionState}|${
        s.diagnostics.voltageReading
      }|${s.diagnostics.waveformFrequencyHz}|${s.diagnostics.actuatorActive}|${
        s.diagnostics.floor1Alerts[0]?.id ?? ''
      }`;

      if (panelKey !== lastPanelKey) {
        lastPanelKey = panelKey;
        drawLeftPanelCanvas(leftPanel.ctx, 512, 640, s, null);
        leftPanel.tex.needsUpdate = true;

        drawCenterPanelCanvas(centerPanel.ctx, 640, 480, s);
        centerPanel.tex.needsUpdate = true;
      }

      const scopeTick = Math.floor(elapsedSec * 10);
      if (scopeTick !== lastScopeTick || panelKey !== lastPanelKey) {
        lastScopeTick = scopeTick;
        drawRightPanelCanvas(rightPanel.ctx, 512, 640, s, elapsedSec);
        rightPanel.tex.needsUpdate = true;
      }
    }
  };

  const dispose = () => {
    clearActiveModel();
    holoGridTex.dispose();
    beamMat.dispose();
    matPedestalDark.dispose();
    matPedestalTrim.dispose();
    matPadRing.dispose();
    matPadCore.dispose();
    matRingOrbit.dispose();
    matRingOrbitAccent.dispose();
    matGridPlane.dispose();
    leftPanel.tex.dispose();
    centerPanel.tex.dispose();
    rightPanel.tex.dispose();
    (leftPanel.mesh.material as THREE.Material).dispose();
    (centerPanel.mesh.material as THREE.Material).dispose();
    (rightPanel.mesh.material as THREE.Material).dispose();
    leftPanel.mesh.geometry.dispose();
    centerPanel.mesh.geometry.dispose();
    rightPanel.mesh.geometry.dispose();
  };

  return {
    root,
    interactiveRoots,
    update,
    evaluatePanelClick,
    dispose,
  };
}
