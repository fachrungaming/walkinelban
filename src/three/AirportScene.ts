import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EQUIPMENT_SYSTEMS } from '../data/curriculum';
import { AIRPORT_ZONES, ZONE_MAP } from '../data/zones';
import {
  HoverTelemetryData,
  LightCircuitId,
  LightCircuitState,
  MezzanineChairId,
  SubsystemLayer,
  SystemId,
  TimeOfDayMode,
  ZoneId,
} from '../types/elban';
import {
  CameraPov3D,
  createDefaultWindowsState,
  MILESTONE_CAMERAS,
  MilestoneRenderContext,
  WindowsDesktopState,
} from '../types/windowsVideotron';
import {
  buildEquipmentBySystem,
  buildTocEvaluationDesk,
  buildWalkInEntranceGate,
  BuiltEquipmentUnit,
  createBidsDisplayUnit,
  createBoschPasRack,
  createCeilingSpeakerUnit,
  createColumnSpeakerUnit,
  createHikvisionFisheyeCamera,
  createHornSpeakerUnit,
  createSonyFixedBulletCamera,
  PasSpeakerHandle,
  WalkInEntranceGateHandle,
} from './proceduralModels';
import {
  createApronAsphaltTexture,
  createCeilingSpeakerGrilleTexture,
  createColumnSpeakerGrilleTexture,
  createFacadeLouverTexture,
  createFacadeStoneTexture,
  createHikvisionFisheyeBandTexture,
  createHikvisionNvrFrontTexture,
  createSonyIpelaFrontFaceTexture,
  createSonyIpelaSideTexture,
  createTerrazzoFloorTexture,
  createTorajaWoodPilasterTexture,
  createVideotronTexture,
  createZoneSignTexture,
} from './proceduralTextures';
import { PasBroadcastMode } from '../utils/audioSynth';
import {
  BUILDING_HEIGHT_2X,
  CEILING_UNDERSIDE_2X,
  createEmptyMezzanineStructure,
  isPointUnderMezzanine,
  LIFT_CENTER_X,
  LIFT_CENTER_Z,
  LIFT_MAX_X,
  MEZZANINE_EYE_Y,
  MEZZANINE_TOP_Y,
  MEZZANINE_UNDERSIDE_Y,
  MezzanineStructureHandle,
} from './mezzanineStructure';
import { getHologramCameraPose } from './hologramProjector3D';
import { MezzaninePresetId, useMezzanineStore } from '../store/useMezzanineStore';
import { Built42UNetworkRack, create42UNetworkRack } from './serverRack42U';
import { createAfterDraw, detectSoftwareGl, disposeObject3D } from './webglUtils';
import { evaluateVideotronUvInteraction } from './windowsVideotronCanvas';

export type FloorLevel = 'L1' | 'L2';

export interface AirportSceneCallbacks {
  onZoneChange: (zoneId: ZoneId) => void;
  onFloorChange?: (floor: FloorLevel) => void;
  onSeatedChairChange?: (chairId: MezzanineChairId | null) => void;
  onCameraPovChange?: (camId: string | null) => void;
  onVideotronFocusChange?: (focused: boolean) => void;
  onHologramFocusChange?: (focused: boolean) => void;
  onOpenHologramHud?: () => void;
  onIntroStateChange: (playing: boolean) => void;
  onIntroZoneChange?: (zoneId: ZoneId) => void;
  onTourStateChange?: (touring: boolean, stageLabel_id?: string, stageLabel_en?: string) => void;
  onHoverTelemetry: (data: HoverTelemetryData | null) => void;
  onSelectSystem: (systemId: SystemId, componentId?: string) => void;
  onOpenTocModal: () => void;
  onOpenServerRackTwin?: () => void;
  onOpenWindowsVideotron?: (target?: HoverTelemetryData['consoleTarget']) => void;
  onWindowsStatePatch?: (patch: Partial<WindowsDesktopState>) => void;
  onToggleLightCircuit?: (circuitId: LightCircuitId) => void;
  onContextLost?: () => void;
}

interface CollisionBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface CullableEntry {
  object: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  radius: number;
}

// Balanced view distance constants: clear near-to-mid visibility, gentle far-distance haze & high FPS
const DAY_FOG_NEAR = 18.0;
const DAY_FOG_FAR = 56.0;
const NIGHT_FOG_NEAR = 16.0;
const NIGHT_FOG_FAR = 50.0;
const CAMERA_FAR_CLIP = 72.0;
const MAX_INTERACT_DIST = 34.0;
const LIFT_PORTAL_X = LIFT_MAX_X + 1.45; // -5.71m: clear standing spot directly outside +X Lift doors on L1 & L2

// Pre-allocated vectors for zero-GC animation loop
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _up = new THREE.Vector3(0, 1, 0);

function computeCameraPovFromMount(
  pos: [number, number, number],
  rotY: number,
  pitchX: number,
  forwardOffset: number,
  lookDistance: number,
  fov: number,
  verticalOffset = 0
): CameraPov3D {
  const cosP = Math.cos(pitchX);
  const fx = Math.sin(rotY) * cosP;
  const fy = -Math.sin(pitchX);
  const fz = Math.cos(rotY) * cosP;
  const px = pos[0] + fx * forwardOffset;
  const py = pos[1] + verticalOffset + fy * forwardOffset;
  const pz = pos[2] + fz * forwardOffset;
  return {
    pos: { x: px, y: py, z: pz },
    lookAt: {
      x: px + fx * lookDistance,
      y: py + fy * lookDistance,
      z: pz + fz * lookDistance,
    },
    fov,
  };
}

export class AirportSceneController {
  private container: HTMLElement;
  private callbacks: AirportSceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private afterDraw: (cb: () => void) => void;
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  // Navigation & camera state
  private yaw = 0;
  private pitch = 0;
  private keys = new Set<string>();
  private isDragging = false;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Smooth camera transition (teleport or floor walk)
  private transitionActive = false;
  private transitionGoalPos = new THREE.Vector3();
  private transitionGoalYaw = 0;
  private transitionGoalPitch = 0;
  private transitionWithLook = false;

  // Cinematic Intro spline (30-second real-time full tour of all 9 terminal zones)
  private introPlaying = true;
  private introProgress = 0;
  private introDuration = 30; // seconds (real-time)
  private introStartTimeMs: number | null = null;
  private lastIntroZone: ZoneId | null = null;
  private readonly introZoneSequence: ZoneId[] = [
    'lobby',
    'scp',
    'baggage',
    'comms',
    'perimeter',
    'server',
    'concourse',
    'restricted',
    'toc',
  ];
  private introPosCurve: THREE.CatmullRomCurve3;
  private introLookCurve: THREE.CatmullRomCurve3;

  // Voice-triggered Multi-Floor Cinematic Tour starting from the user's current position & following Lift SOP
  private tourActive = false;
  private tourPhase: 'floor2_spline' | 'lift_to_l1' | 'floor1_spline' | 'lift_to_l2' = 'floor1_spline';
  private tourPhaseStartMs = 0;
  private tourProgress = 0;
  private tourDuration = 25;
  private tourReturnToL2AfterL1 = true;
  private tourStartTimeMs: number | null = null;
  private tourStartCamPos = new THREE.Vector3();
  private tourStartYaw = 0;
  private tourStartPitch = 0;
  private lastTourStageIdx = -1;
  private activeTourStages: Array<{
    label_id: string;
    label_en: string;
    floor: FloorLevel;
    zoneId: ZoneId;
  }> = [];
  private tourPosCurve: THREE.CatmullRomCurve3;
  private tourLookCurve: THREE.CatmullRomCurve3;

  // Scene objects & interactivity
  private floorMesh!: THREE.Mesh;
  private floorReticle!: THREE.Mesh;
  private equipmentUnits = new Map<SystemId, BuiltEquipmentUnit>();
  private interactiveRoots: THREE.Object3D[] = [];
  private collisionBoxes: CollisionBox[] = [];
  private baggageCarouselBags: THREE.Object3D[] = [];
  private raycaster = new THREE.Raycaster();
  private lastRaycastMs = 0;
  private hoveredObject: THREE.Object3D | null = null;
  private hoveredAnimatingSet = new Set<THREE.Object3D>();
  private activeZoneId: ZoneId = 'lobby';
  private activeLayerFilter: SubsystemLayer | 'ALL' = 'ALL';
  private lastClockTickSec = -1;
  private bidsUpdater: ((d: Date) => void) | null = null;

  // Public Address System (PAS / AAS) distributed zone speaker registry
  private pasZoneSpeakers = new Map<ZoneId, PasSpeakerHandle[]>();
  private pasActiveZones = new Set<ZoneId>();
  private pasBroadcastMode: PasBroadcastMode | 'idle' = 'idle';
  private entranceGate: WalkInEntranceGateHandle | null = null;
  private serverRoomRacks: Built42UNetworkRack[] = [];
  private baggageHallGroup: THREE.Group | null = null;
  private serverRoomGroup: THREE.Group | null = null;
  private mezzanineStructure: MezzanineStructureHandle | null = null;
  private windowsDesktopState: WindowsDesktopState = createDefaultWindowsState();
  private lastVideotronDrawSec = -1;
  private currentFloor: FloorLevel = 'L1';
  private seatedChairId: MezzanineChairId | null = null;
  private activeCameraPovId: string | null = null;
  private activeCameraBaseFov = 58;
  private targetFov = 58;
  private savedPrePovPose: {
    pos: THREE.Vector3;
    yaw: number;
    pitch: number;
    floor: FloorLevel;
    fov: number;
  } | null = null;
  private videotronFocusMode = false;
  private savedPreVideotronPose: {
    pos: THREE.Vector3;
    yaw: number;
    pitch: number;
    floor: FloorLevel;
    fov: number;
  } | null = null;
  private hologramFocusMode = false;
  private savedPreHologramPose: {
    pos: THREE.Vector3;
    yaw: number;
    pitch: number;
    floor: FloorLevel;
    fov: number;
  } | null = null;
  private transitionStartPos = new THREE.Vector3();
  private transitionArcBoost = 0;
  private elevatorCabinY = 0;
  private elevatorDoorL1Open = 0;
  private elevatorDoorL2Open = 0;
  private elevatorRide: {
    active: boolean;
    fromFloor: FloorLevel;
    toFloor: FloorLevel;
    elapsed: number;
    startCamPos: THREE.Vector3;
    startYaw: number;
    startPitch: number;
    onComplete?: () => void;
  } | null = null;

  // Zero-GC distance culling & shadow frustum tracking for high FPS
  private cullableEntries: CullableEntry[] = [];
  private visibleInteractiveRoots: THREE.Object3D[] = [];
  private lastCullCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  private lastShadowAnchorX = Infinity;
  private lastShadowAnchorZ = Infinity;

  // Day/Night & Room Lighting Switchboard state
  private hemiLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private nightSkyGroup: THREE.Group | null = null;
  private exteriorCoveLedMat: THREE.MeshStandardMaterial | null = null;
  private timeOfDay: TimeOfDayMode = 'day';
  private lightCircuits: LightCircuitState = {
    lobby_concourse: true,
    scp_baggage: true,
    restricted_server: true,
    toc: true,
    exterior: true,
  };
  private circuitLights = new Map<LightCircuitId, THREE.PointLight[]>();
  private circuitPanelMats = new Map<LightCircuitId, THREE.MeshStandardMaterial[]>();
  private wallSwitchRockers = new Map<
    LightCircuitId,
    Array<{ rocker: THREE.Mesh; ledMat: THREE.MeshStandardMaterial }>
  >();

  // Bound event listeners for clean removal
  private onResizeBound: () => void;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onContextLostBound: (e: Event) => void;

  constructor(container: HTMLElement, callbacks: AirportSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcbd9e8);
    this.scene.fog = new THREE.Fog(0xcbd9e8, DAY_FOG_NEAR, DAY_FOG_FAR);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(58, width / height, 0.12, CAMERA_FAR_CLIP);
    this.camera.rotation.order = 'YXZ';
    this.raycaster.far = MAX_INTERACT_DIST;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Studio RoomEnvironment reflection map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.afterDraw = createAfterDraw(this.renderer, (id) => {
      this.frameId = id;
    }, 80);

    // Setup Lighting Rig (warm key + cool hemisphere fill + rim)
    this.setupLighting();

    // Build Virtual Airport Terminal Architecture + Airside Apron + 6 ElBan Systems + TOC
    this.buildAirportEnvironment();

    // 30-second real-time Intro fly-through spline sweeping smoothly across all 9 terminal zones without clipping obstacles
    this.introPosCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.55, 28.2),      // 1. Lobby & Gerbang Utama
      new THREE.Vector3(0, 2.25, 19.4),      // Entering Walk-In ElBan Gate
      new THREE.Vector3(-5.6, 2.4, 11.5),    // 2. Security Checkpoint (SCP)
      new THREE.Vector3(-6.2, 2.45, -1.2),   // 6. Baggage Claim Hall
      new THREE.Vector3(-4.5, 2.5, -8.8),    // 8. Pos Komunikasi & Crash Car
      new THREE.Vector3(0.0, 2.55, -9.6),    // 3. Perimeter Airside (PIDS)
      new THREE.Vector3(6.8, 2.4, -3.6),     // 7. Ruang Server & Rack ElBan
      new THREE.Vector3(3.8, 2.55, 1.8),     // 5. Concourse & Boarding Gate
      new THREE.Vector3(6.2, 2.4, 7.6),      // 4. Area Terbatas & Safety
      new THREE.Vector3(6.8, 2.3, 13.6),     // 9. Ruang TOC (Evaluasi)
      new THREE.Vector3(1.8, 2.2, 18.8),     // Smooth exit through main gate
      new THREE.Vector3(0, 1.9, 26.8),       // Settle at Lobby overview
    ]);
    this.introLookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 3.2, 16.5),
      new THREE.Vector3(0, 2.6, 10.6),
      new THREE.Vector3(-12.5, 1.5, 5.5),
      new THREE.Vector3(-12.8, 1.9, -7.5),
      new THREE.Vector3(-16.0, 1.6, -14.2),
      new THREE.Vector3(0.0, 2.1, -17.5),
      new THREE.Vector3(14.5, 1.6, -7.5),
      new THREE.Vector3(0.0, 2.1, -2.8),
      new THREE.Vector3(11.8, 1.6, 5.5),
      new THREE.Vector3(14.2, 1.6, 14.2),
      new THREE.Vector3(0, 2.8, 16.8),
      new THREE.Vector3(0, 3.05, 16.8),
    ]);

    // Initial placeholder curves (rebuilt dynamically from current camera pose whenever tour starts)
    this.tourPosCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.25, 22.0),
      new THREE.Vector3(LIFT_PORTAL_X, 1.75, LIFT_CENTER_Z),
    ]);
    this.tourLookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 2.5, 12.0),
      new THREE.Vector3(LIFT_CENTER_X, 1.75, LIFT_CENTER_Z),
    ]);

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind listeners
    this.onResizeBound = this.handleResize.bind(this);
    this.onPointerDownBound = this.handlePointerDown.bind(this);
    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerUpBound = this.handlePointerUp.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost?.();
    };

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointermove', this.onPointerMoveBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    el.addEventListener('wheel', this.onWheelBound, { passive: false });
    el.addEventListener('webglcontextlost', this.onContextLostBound);

    this.callbacks.onIntroStateChange(true);
    this.tick();
  }

  private setupLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x94a3b8, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff7ed, 1.45);
    this.keyLight.position.set(12, 22, 14);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      // Balanced shadow frustum centered around camera for crisp foreground/midground shadows & high FPS
      this.keyLight.shadow.camera.left = -20;
      this.keyLight.shadow.camera.right = 20;
      this.keyLight.shadow.camera.top = 20;
      this.keyLight.shadow.camera.bottom = -20;
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 56;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.fillLight = new THREE.DirectionalLight(0xbfdbfe, 0.55);
    this.fillLight.position.set(-18, 14, -14);
    this.scene.add(this.fillLight);

    // Procedural Night Sky Starfield & Moon (tracks camera inside CAMERA_FAR_CLIP so stars stay crisp at Night)
    const skyGroup = new THREE.Group();
    const starCount = 360;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      // Deterministic pseudo-random distribution across upper sky hemisphere
      const u = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
      const v = Math.abs((Math.sin(i * 78.233) * 19341.1234) % 1);
      const theta = u * Math.PI * 2;
      const phi = Math.acos(0.16 + v * 0.84); // strictly above horizon
      const r = 58.0;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.48,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    stars.renderOrder = -2;

    // Soft glowing Moon positioned over the northern Makassar sky inside the sky dome radius
    const moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(2.1, 28),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3, depthWrite: false, fog: false })
    );
    moonDisc.position.set(14.5, 22.5, -49.5);
    moonDisc.renderOrder = -1;
    const moonHalo = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 28),
      new THREE.MeshBasicMaterial({
        color: 0x93c5fd,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        fog: false,
      })
    );
    moonHalo.position.set(14.5, 22.5, -49.7);
    moonHalo.renderOrder = -2;

    skyGroup.add(stars, moonHalo, moonDisc);
    skyGroup.visible = false;
    this.nightSkyGroup = skyGroup;
    this.scene.add(skyGroup);
  }

  private buildAirportEnvironment(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 1. Main Terminal & Exterior Entry Plaza White & White-Grey Checkerboard Ceramic Tile Floor (z = -17.5..30.5)
    const ceramicFloorTex = createTerrazzoFloorTexture(maxAniso);
    ceramicFloorTex.repeat.set(38, 40); // True ~60x60cm square tiles across 46m x 48m walkable floor
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: ceramicFloorTex,
      roughness: 0.18,
      metalness: 0.05,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.85,
    });
    this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 48), floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.set(0, 0, 6.5);
    this.floorMesh.receiveShadow = true;
    this.floorMesh.userData.isWalkableFloor = true;
    this.scene.add(this.floorMesh);

    // Wayfinding guiding stripes on floor (offset +0.02m to prevent Z-fighting)
    const pathMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.4,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const centralPath = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 30), pathMat);
    centralPath.rotation.x = -Math.PI / 2;
    centralPath.position.set(0, 0.015, 2.5);
    const crossPath = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.36), pathMat);
    crossPath.rotation.x = -Math.PI / 2;
    crossPath.position.set(0, 0.015, 6.0);
    const northPath = new THREE.Mesh(new THREE.PlaneGeometry(30, 0.36), pathMat);
    northPath.rotation.x = -Math.PI / 2;
    northPath.position.set(-1, 0.015, -7.2);
    this.scene.add(centralPath, crossPath, northPath);

    // Click-to-teleport floor reticle
    this.floorReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.36, 28),
      new THREE.MeshBasicMaterial({ color: 0x0284c7, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    this.floorReticle.rotation.x = -Math.PI / 2;
    this.floorReticle.position.y = 0.03;
    this.floorReticle.visible = false;
    this.scene.add(this.floorReticle);

    // 2. Outdoor Airside Apron & Horizon Terrain extending far beyond terminal (natural perimeter)
    const apronTex = createApronAsphaltTexture(maxAniso);
    const apronMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 110),
      new THREE.MeshStandardMaterial({ map: apronTex, roughness: 0.88, metalness: 0.05 })
    );
    apronMesh.rotation.x = -Math.PI / 2;
    apronMesh.position.set(0, -0.04, -62);
    apronMesh.receiveShadow = true;
    this.scene.add(apronMesh);

    // Distant Airside Runway & Grass Berm extending horizon naturally
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x647a67, roughness: 0.95 });
    const leftGrass = new THREE.Mesh(new THREE.PlaneGeometry(180, 120), grassMat);
    leftGrass.rotation.x = -Math.PI / 2;
    leftGrass.position.set(0, -0.06, -110);
    this.scene.add(leftGrass);

    // Airside Perimeter Security Fence stretching across north apron
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.7 });
    const fenceWireMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.6, wireframe: true });
    for (let x = -28; x <= 28; x += 4) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), fenceMat);
      post.position.set(x, 1.4, -19.2);
      this.scene.add(post);
    }
    const fenceMesh = new THREE.Mesh(new THREE.PlaneGeometry(56, 2.5, 28, 4), fenceWireMat);
    fenceMesh.position.set(0, 1.35, -19.2);
    this.scene.add(fenceMesh);

    // 3. Terminal Architecture: Structural Columns, Soaring Steel Roof Trusses & North Glazing
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6, metalness: 0.08 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.36, metalness: 0.75 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });

    // Side architectural walls raised to 2x height (14.40 m), terminating cleanly at exterior front facade (z = 17.36)
    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, BUILDING_HEIGHT_2X, 33.0), wallMat);
    westWall.position.set(-22.8, BUILDING_HEIGHT_2X * 0.5, 0.86);
    const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, BUILDING_HEIGHT_2X, 33.0), wallMat);
    eastWall.position.set(22.8, BUILDING_HEIGHT_2X * 0.5, 0.86);
    this.scene.add(westWall, eastWall);

    // North Airside Curtain Glazing raised to 2x height (14.32 m); center Floor 1 remains open for Perimeter access, upper center glazed for Mezzanine
    const northGlassL = new THREE.Mesh(new THREE.BoxGeometry(16, CEILING_UNDERSIDE_2X, 0.12), glassMat);
    northGlassL.position.set(-14.5, CEILING_UNDERSIDE_2X * 0.5, -11.5);
    const northGlassR = new THREE.Mesh(new THREE.BoxGeometry(16, CEILING_UNDERSIDE_2X, 0.12), glassMat);
    northGlassR.position.set(14.5, CEILING_UNDERSIDE_2X * 0.5, -11.5);
    const northUpperCenterH = CEILING_UNDERSIDE_2X - MEZZANINE_UNDERSIDE_Y;
    const northGlassCenterUpper = new THREE.Mesh(new THREE.BoxGeometry(13.0, northUpperCenterH, 0.12), glassMat);
    northGlassCenterUpper.position.set(0, MEZZANINE_UNDERSIDE_Y + northUpperCenterH * 0.5, -11.5);
    const northMidTransom = new THREE.Mesh(new THREE.BoxGeometry(46, 0.24, 0.28), steelMat);
    northMidTransom.position.set(0, MEZZANINE_UNDERSIDE_Y + 0.12, -11.5);
    const northHeaderBeam = new THREE.Mesh(new THREE.BoxGeometry(46, 0.24, 0.28), steelMat);
    northHeaderBeam.position.set(0, CEILING_UNDERSIDE_2X - 0.12, -11.5);
    this.scene.add(northGlassL, northGlassR, northGlassCenterUpper, northMidTransom, northHeaderBeam);

    // Solid Acoustic Terminal Plafon raised to 2x height (underside y = 14.32 m)
    const plafonMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.78,
      metalness: 0.04,
    });
    const plafonSlab = new THREE.Mesh(new THREE.BoxGeometry(46.0, 0.16, 27.5), plafonMat);
    plafonSlab.position.set(0, CEILING_UNDERSIDE_2X + 0.08, 2.05);
    plafonSlab.receiveShadow = true;
    this.scene.add(plafonSlab);

    // Front soffit closing the 2x indoor roof cleanly to the 2x exterior louver parapet
    const frontRoofSlope = new THREE.Mesh(new THREE.BoxGeometry(46.0, 0.14, 1.78), plafonMat);
    frontRoofSlope.position.set(0, CEILING_UNDERSIDE_2X - 0.11, 16.58);
    frontRoofSlope.rotation.x = 0.22;
    this.scene.add(frontRoofSlope);

    // Structural columns & ceiling trusses scaled cleanly to 2x building height
    const indoorTrussZs = [-11.5, -1.5, 8.5, 15.5];
    for (const z of indoorTrussZs) {
      const truss = new THREE.Mesh(new THREE.BoxGeometry(45.5, 0.22, 0.28), steelMat);
      truss.position.set(0, CEILING_UNDERSIDE_2X - 0.11, z);
      this.scene.add(truss);

      [-22.2, 22.2].forEach((x) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, CEILING_UNDERSIDE_2X, 16), steelMat);
        col.position.set(x, CEILING_UNDERSIDE_2X * 0.5, z);
        this.scene.add(col);
      });
    }
    // Controllable Multi-Zone Recessed Plafon LED Luminaires & Real-Time Overhead Room Lights (at 2x ceiling height)
    const addRoomFixture = (
      circuitId: LightCircuitId,
      x: number,
      z: number,
      w: number,
      d: number,
      emissiveHex: number,
      withPointLight: boolean,
      lightColor: number,
      lightDist: number
    ) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: emissiveHex,
        emissiveIntensity: 0.72,
        roughness: 0.25,
      });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.032, d), mat);
      panel.position.set(x, CEILING_UNDERSIDE_2X - 0.012, z);
      this.scene.add(panel);
      const mats = this.circuitPanelMats.get(circuitId) ?? [];
      mats.push(mat);
      this.circuitPanelMats.set(circuitId, mats);

      if (withPointLight) {
        const pt = new THREE.PointLight(lightColor, 0, lightDist + 10, 1.35);
        pt.position.set(x, CEILING_UNDERSIDE_2X - 0.9, z);
        this.scene.add(pt);
        const lights = this.circuitLights.get(circuitId) ?? [];
        lights.push(pt);
        this.circuitLights.set(circuitId, lights);
      }
    };

    // Circuit 1: Lobby & Central Concourse
    addRoomFixture('lobby_concourse', 0, 12.0, 14, 1.35, 0xe0f2fe, true, 0xf0f9ff, 26);
    addRoomFixture('lobby_concourse', 0, 3.5, 14, 1.35, 0xe0f2fe, false, 0xf0f9ff, 26);
    addRoomFixture('lobby_concourse', 0, -6.5, 14, 1.35, 0xe0f2fe, true, 0xf0f9ff, 26);

    // Circuit 2: SCP & Baggage Claim (West Wing)
    addRoomFixture('scp_baggage', -13.2, 5.2, 7.2, 1.2, 0xf8fafc, true, 0xf8fafc, 22);
    addRoomFixture('scp_baggage', -13.2, -6.5, 7.2, 1.2, 0xf8fafc, true, 0xf8fafc, 22);

    // Circuit 3: Area Terbatas & Server Room (East Wing)
    addRoomFixture('restricted_server', 13.2, 5.2, 7.2, 1.2, 0xe0f2fe, true, 0xe0f2fe, 22);
    addRoomFixture('restricted_server', 14.2, -6.8, 6.8, 1.2, 0xe0f2fe, true, 0xe0f2fe, 22);

    // Circuit 4: Ruang TOC (South-East Evaluation Room)
    addRoomFixture('toc', 14.5, 13.8, 5.8, 1.15, 0xfef3c7, true, 0xfef3c7, 18);

    // 3b. Grand Walk-In ElBan Entrance Gate (Bandara Internasional Sultan Hasanuddin Makassar) integrated into front exterior facade
    this.entranceGate = buildWalkInEntranceGate(maxAniso);
    this.entranceGate.group.position.set(0, 0, 17.6);
    this.scene.add(this.entranceGate.group);

    // 3c. Exterior Front Building Facade (Travertine + Carved Toraja Wood Pilasters + Golden Cove LED + Dark Louver Fascia) & Sunlit Outdoor Arrival Plaza
    this.buildExteriorFacadeAndPlaza(maxAniso);

    // 3d. Physical Clickable 3D Wall Light Switch Panels inside the Terminal Hall
    this.buildWallLightSwitchPanels(maxAniso);

    // Apply initial Day lighting & active room circuit intensities
    this.applyLightingState();

    // 4. Lobby Videotron & Overview Board (Zone 1)
    const videoGroup = new THREE.Group();
    const videoFrame = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.4, 0.24), steelMat);
    videoFrame.position.set(0, 3.3, 10.6);
    const videoTex = createVideotronTexture(maxAniso);
    const videoFace = new THREE.Mesh(
      new THREE.PlaneGeometry(6.9, 3.1),
      new THREE.MeshStandardMaterial({ map: videoTex, emissiveMap: videoTex, emissive: 0xffffff, emissiveIntensity: 0.52, roughness: 0.2 })
    );
    videoFace.position.set(0, 3.3, 10.74);
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.7, 12), steelMat);
    legL.position.set(-2.6, 0.85, 10.6);
    const legR = legL.clone();
    legR.position.set(2.6, 0.85, 10.6);
    videoGroup.add(videoFrame, videoFace, legL, legR);
    videoGroup.traverse((o) => {
      o.userData.systemId = 'sys-fids-pas';
      o.userData.componentId = 'comp-fids-displays';
    });
    this.scene.add(videoGroup);
    this.interactiveRoots.push(videoGroup);
    this.registerCullable(videoGroup, 0, 2.5, 10.6, 4.2);
    this.collisionBoxes.push({ minX: -3.6, maxX: 3.6, minZ: 10.1, maxZ: 11.1 });

    // 5. Place Hero ElBan Equipment Systems (sys-bids is mounted overhead in buildBaggageClaimHall)
    for (const sys of EQUIPMENT_SYSTEMS) {
      if (sys.id === 'sys-bids') continue;
      const built = buildEquipmentBySystem(sys.id, maxAniso);
      built.root.position.set(sys.worldPosition.x, sys.worldPosition.y, sys.worldPosition.z);
      // Orient units nicely toward central concourse/walkways
      if (sys.id === 'sys-xray') built.root.rotation.y = 0.85;
      if (sys.id === 'sys-wtmd') built.root.rotation.y = 0.85 - Math.PI / 2;
      if (sys.id === 'sys-access-fire') built.root.rotation.y = -0.38;
      if (sys.id === 'sys-radio-igcs') built.root.rotation.y = 0.55;

      this.scene.add(built.root);
      this.equipmentUnits.set(sys.id, built);
      this.interactiveRoots.push(built.root);
      this.registerCullable(built.root, sys.worldPosition.x, sys.worldPosition.y + 1.4, sys.worldPosition.z, 3.8);

      const halfX = sys.id === 'sys-fids-pas' ? 0.65 : sys.id === 'sys-pas' ? 1.55 : 1.5;
      const halfZ = sys.id === 'sys-fids-pas' ? 0.45 : sys.id === 'sys-pas' ? 0.78 : 1.3;
      this.collisionBoxes.push({
        minX: sys.worldPosition.x - halfX,
        maxX: sys.worldPosition.x + halfX,
        minZ: sys.worldPosition.z - halfZ,
        maxZ: sys.worldPosition.z + halfZ,
      });
    }

    // 6. Baggage Claim Carousel + BIDS + 360° Fisheye Camera (Zone 6)
    this.buildBaggageClaimHall(maxAniso);

    // 7. Server Room Raised Floor & 3x 42U ElBan Racks (Zone 7)
    this.buildServerRoom(maxAniso);

    // 8. TOC Evaluation Console Desk (Zone 9)
    const tocDesk = buildTocEvaluationDesk(maxAniso);
    tocDesk.position.set(14.5, 0, 14.2);
    tocDesk.rotation.y = -0.82;
    this.scene.add(tocDesk);
    this.interactiveRoots.push(tocDesk);
    this.registerCullable(tocDesk, 14.5, 1.1, 14.2, 3.2);
    this.collisionBoxes.push({ minX: 12.6, maxX: 16.4, minZ: 12.8, maxZ: 15.6 });

    // 8b. Distributed Terminal Surveillance Grid: Sony IPELA Fixed Bullet & Hikvision Fisheye in Every Corner
    this.buildDistributedCctvNetwork(maxAniso);

    // 8c. Distributed 100V Public Address System (PAS / AAS) Speakers Across All 9 Terminal Zones
    this.buildDistributedPasSpeakers(maxAniso);

    // 8d. Interior Side-Wall Cultural & Informational Displays Across the 6 Architectural Wall Bays (3 Left + 3 Right)
    this.buildWallBayDisplays(maxAniso);

    // 9. Overhead Zone Wayfinding Signage for All Key Zones
    const signs: Array<{ title: string; sub: string; pos: [number, number, number]; rotY: number; color: string }> = [
      { title: 'SECURITY CHECKPOINT (SCP)', sub: 'WTMD · HHMD · X-RAY', pos: [-12.5, 3.85, 5.5], rotY: 0.85 - Math.PI / 2, color: '#0284c7' },
      { title: 'AREA TERBATAS & SAFETY', sub: 'ACCESS CONTROL · MCFA FIRE', pos: [12.0, 3.8, 5.5], rotY: -0.38, color: '#dc2626' },
      { title: 'CONCOURSE · GATE A1–B5', sub: 'FIDS · MASTER CLOCK · PAS', pos: [0, 4.3, -3.2], rotY: 0, color: '#4f46e5' },
      { title: 'BAGGAGE CLAIM HALL', sub: 'BIDS BELT 7 · FISHEYE CCTV', pos: [-12.8, 3.8, -7.5], rotY: 0.35, color: '#f59e0b' },
      { title: 'RUANG SERVER ELBAN', sub: 'NVR · FIBER · PAS/AAS · PABX', pos: [14.5, 3.8, -7.5], rotY: -0.45, color: '#0d9488' },
      { title: 'PERIMETER AIRSIDE (PIDS)', sub: 'RADAR SCANNING · PTZ CCTV', pos: [0, 4.2, -16.2], rotY: 0, color: '#0d9488' },
      { title: 'POS RADIO & CRASH CAR', sub: 'HT · MOBILE RIG · IGCS', pos: [-17.2, 3.8, -14.2], rotY: 0.55, color: '#059669' },
      { title: 'RUANG TOC · EVALUASI', sub: 'LOGBOOK & UJI KOMPETENSI', pos: [14.2, 3.6, 14.2], rotY: -0.82, color: '#0284c7' },
    ];
    for (const s of signs) {
      const signTex = createZoneSignTexture(s.title, s.sub, s.color, maxAniso);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 0.96, 0.12),
        [
          steelMat, steelMat, steelMat, steelMat,
          new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3 }),
          new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3 }),
        ]
      );
      board.position.set(s.pos[0], s.pos[1], s.pos[2]);
      board.rotation.y = s.rotY;
      this.scene.add(board);
      this.registerCullable(board, s.pos[0], s.pos[1], s.pos[2], 2.4);
    }

    // 10. Lantai 2 (Mezanin Kosong Berbentuk U — Area 0.5x Lantai 1 + Lift Akses + Videotron Windows & Laptop Mezanin)
    this.mezzanineStructure = createEmptyMezzanineStructure(maxAniso);
    this.scene.add(this.mezzanineStructure.root);
    for (const r of this.mezzanineStructure.elevatorInteractiveRoots) {
      this.interactiveRoots.push(r);
    }
    for (const r of this.mezzanineStructure.videotronInteractiveRoots) {
      this.interactiveRoots.push(r);
    }
    for (const r of this.mezzanineStructure.hologramInteractiveRoots) {
      this.interactiveRoots.push(r);
    }
    for (const box of this.mezzanineStructure.collisionBoxesFloor1) {
      this.collisionBoxes.push(box);
    }
  }

  private buildExteriorFacadeAndPlaza(maxAniso: number): void {
    const extGroup = new THREE.Group();

    const stoneTex = createFacadeStoneTexture(maxAniso);
    stoneTex.repeat.set(3.2, 1);
    const pilasterTex = createTorajaWoodPilasterTexture(maxAniso);
    const louverTex = createFacadeLouverTexture(maxAniso);
    louverTex.repeat.set(3.4, 1);

    const matStoneExt = new THREE.MeshStandardMaterial({
      map: stoneTex,
      roughness: 0.72,
      metalness: 0.06,
    });
    const matInteriorDrywall = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.65,
      metalness: 0.05,
    });
    const matPilasterFace = new THREE.MeshStandardMaterial({
      map: pilasterTex,
      roughness: 0.56,
      metalness: 0.14,
    });
    const matDarkTeak = new THREE.MeshStandardMaterial({
      color: 0x3b2416,
      roughness: 0.62,
      metalness: 0.12,
    });
    const matLouverFace = new THREE.MeshStandardMaterial({
      map: louverTex,
      roughness: 0.42,
      metalness: 0.52,
    });
    const matCharcoalMetal = new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.38,
      metalness: 0.68,
    });
    const matBronzeTrim = new THREE.MeshStandardMaterial({
      color: 0x5c4632,
      roughness: 0.44,
      metalness: 0.58,
    });
    const matWarmCoveLed = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    });
    this.exteriorCoveLedMat = matWarmCoveLed;

    // Warm Exterior Arrival Plaza Architectural Lighting (controlled by 'exterior' circuit, dramatic at Night!)
    [-8.5, 8.5].forEach((ex) => {
      const extLight = new THREE.PointLight(0xfde68a, 0, 26, 1.45);
      extLight.position.set(ex, 5.1, 21.8);
      this.scene.add(extLight);
      const list = this.circuitLights.get('exterior') ?? [];
      list.push(extLight);
      this.circuitLights.set('exterior', list);
    });
    const matTransomGlass = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });

    const FACADE_Z = 17.36;
    const WALL_THICK = 0.46;
    const LOWER_H = 5.26;

    // 1. Left & Right Flanking Lower Exterior Facade Walls (Warm Travertine Sandstone + Interior Backing)
    // Spans x = -23.0..-3.72 and x = +3.72..+23.0 (tucks seamlessly behind the glowing arch shoulders, portal stays 100% open)
    const wingWidth = 19.28;
    const wingCenterOffset = 3.72 + wingWidth / 2; // 13.36
    const wingMaterials = [
      matStoneExt,        // +X
      matStoneExt,        // -X
      matBronzeTrim,      // +Y
      matBronzeTrim,      // -Y
      matStoneExt,        // +Z (Exterior face)
      matInteriorDrywall, // -Z (Indoor terminal wall)
    ];

    [-1, 1].forEach((side) => {
      const cx = side * wingCenterOffset;
      const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, LOWER_H, WALL_THICK), wingMaterials);
      lowerWall.position.set(cx, LOWER_H / 2, FACADE_Z);
      lowerWall.castShadow = true;
      lowerWall.receiveShadow = true;
      extGroup.add(lowerWall);

      // Continuous Warm Golden-Amber Architectural Cove Lighting along top cornice & bottom base plinth
      const topCove = new THREE.Mesh(new THREE.BoxGeometry(wingWidth - 0.1, 0.085, 0.08), matWarmCoveLed);
      topCove.position.set(cx, LOWER_H - 0.02, FACADE_Z + WALL_THICK / 2 + 0.04);
      const baseCove = new THREE.Mesh(new THREE.BoxGeometry(wingWidth - 0.1, 0.075, 0.08), matWarmCoveLed);
      baseCove.position.set(cx, 0.06, FACADE_Z + WALL_THICK / 2 + 0.045);

      // Dark bronze architectural plinth curb & overhanging cornice drip ledge
      const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(wingWidth, 0.12, WALL_THICK + 0.16), matBronzeTrim);
      basePlinth.position.set(cx, 0.06, FACADE_Z + 0.04);
      const corniceLedge = new THREE.Mesh(new THREE.BoxGeometry(wingWidth + 0.06, 0.12, WALL_THICK + 0.24), matBronzeTrim);
      corniceLedge.position.set(cx, LOWER_H + 0.07, FACADE_Z + 0.08);
      extGroup.add(topCove, baseCove, basePlinth, corniceLedge);

      // 4 Symmetrical Carved Toraja Wood Architectural Pilasters per side (matching reference facade rhythm)
      const pilasterOffsets = [6.75, 11.0, 15.25, 19.5];
      const pilasterMats = [
        matDarkTeak,
        matDarkTeak,
        matDarkTeak,
        matDarkTeak,
        matPilasterFace,
        matDarkTeak,
      ];
      for (const px of pilasterOffsets) {
        const pilaster = new THREE.Mesh(new THREE.BoxGeometry(1.36, LOWER_H - 0.2, 0.11), pilasterMats);
        pilaster.position.set(side * px, LOWER_H / 2, FACADE_Z + WALL_THICK / 2 + 0.055);
        pilaster.castShadow = true;
        pilaster.receiveShadow = true;
        extGroup.add(pilaster);
      }

      // Upper Dark Charcoal Horizontal Louver Fascia Band (y = 5.38..6.86)
      // Extends neatly inward to x = ±3.35 right beside the circular ATNOS & AIRPORT TECHNOLOGY shoulder emblems
      const louverW = 19.75; // 3.35 .. 23.10
      const louverH = 1.48;
      const louverCx = side * (3.35 + louverW / 2);
      const louverMats = [
        matCharcoalMetal,
        matCharcoalMetal,
        matCharcoalMetal,
        matCharcoalMetal,
        matLouverFace,
        matInteriorDrywall,
      ];
      const louverBand = new THREE.Mesh(new THREE.BoxGeometry(louverW, louverH, WALL_THICK + 0.12), louverMats);
      louverBand.position.set(louverCx, LOWER_H + 0.13 + louverH / 2, FACADE_Z + 0.04);
      louverBand.castShadow = true;
      louverBand.receiveShadow = true;

      // Crisp Dark Steel Roof Parapet Coping Cap crowning lower facade level
      const parapetCap = new THREE.Mesh(new THREE.BoxGeometry(louverW + 0.1, 0.14, WALL_THICK + 0.34), matCharcoalMetal);
      parapetCap.position.set(louverCx, LOWER_H + 0.13 + louverH + 0.07, FACADE_Z + 0.08);

      // Upper 2nd-Story Terminal Curtain Glazing & Sandstone Piers (y = 7.0..12.6) + 2x Louver Crown (y = 12.6..14.40)
      const upperGlassH = 5.6;
      const upperGlassY = 7.0 + upperGlassH * 0.5;
      const upperWingGlass = new THREE.Mesh(
        new THREE.BoxGeometry(louverW - 0.6, upperGlassH, 0.14),
        matTransomGlass
      );
      upperWingGlass.position.set(louverCx, upperGlassY, FACADE_Z - 0.04);

      for (const px of pilasterOffsets) {
        const upperPier = new THREE.Mesh(new THREE.BoxGeometry(1.36, upperGlassH + 0.2, WALL_THICK), wingMaterials);
        upperPier.position.set(side * px, upperGlassY, FACADE_Z);
        extGroup.add(upperPier);
      }

      const upperLouverH = 1.66;
      const upperLouverY = 12.6 + upperLouverH * 0.5;
      const upperLouverBand = new THREE.Mesh(
        new THREE.BoxGeometry(louverW, upperLouverH, WALL_THICK + 0.14),
        louverMats
      );
      upperLouverBand.position.set(louverCx, upperLouverY, FACADE_Z + 0.04);
      const upperParapetCap = new THREE.Mesh(
        new THREE.BoxGeometry(louverW + 0.1, 0.18, WALL_THICK + 0.36),
        matCharcoalMetal
      );
      upperParapetCap.position.set(louverCx, BUILDING_HEIGHT_2X - 0.05, FACADE_Z + 0.08);
      extGroup.add(louverBand, parapetCap, upperWingGlass, upperLouverBand, upperParapetCap);

      // Exterior side-corner architectural return cladding extended cleanly to 2x height
      const sideReturnLower = new THREE.Mesh(new THREE.BoxGeometry(0.16, 12.6, 12.0), matStoneExt);
      sideReturnLower.position.set(side * 23.06, 6.3, FACADE_Z - 5.9);
      const sideReturnUpper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.84, 12.2), matCharcoalMetal);
      sideReturnUpper.position.set(side * 23.08, 13.48, FACADE_Z - 5.9);
      extGroup.add(sideReturnLower, sideReturnUpper);
    });

    // Central sealing spandrel & 2nd-story center curtain glass closing cleanly up to 2x height (y = 14.40 m)
    const centerSpandrel = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.24, 0.28), matCharcoalMetal);
    centerSpandrel.position.set(0, 4.86, FACADE_Z - 0.06);
    const centerTransom = new THREE.Mesh(new THREE.BoxGeometry(6.72, 7.1, 0.1), matTransomGlass);
    centerTransom.position.set(0, 9.0, FACADE_Z - 0.18);
    const centerMidBeam = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 0.36), matCharcoalMetal);
    centerMidBeam.position.set(0, 6.94, FACADE_Z - 0.06);
    const centerUpperCrown = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 1.72, WALL_THICK + 0.12),
      [matCharcoalMetal, matCharcoalMetal, matCharcoalMetal, matCharcoalMetal, matLouverFace, matInteriorDrywall]
    );
    centerUpperCrown.position.set(0, 13.43, FACADE_Z + 0.02);
    const centerParapet = new THREE.Mesh(new THREE.BoxGeometry(6.85, 0.18, 0.56), matCharcoalMetal);
    centerParapet.position.set(0, BUILDING_HEIGHT_2X - 0.05, FACADE_Z + 0.06);
    extGroup.add(centerSpandrel, centerTransom, centerMidBeam, centerUpperCrown, centerParapet);

    // Solid wing collision boxes across the full left & right facade walls so entry goes exclusively through the central gate portal
    this.collisionBoxes.push(
      { minX: -23.2, maxX: -3.55, minZ: 16.65, maxZ: 18.45 },
      { minX: 3.55, maxX: 23.2, minZ: 16.65, maxZ: 18.45 }
    );

    // 2. Outdoor Arrival Forecourt Granite Apron, Drop-Off Kerbside Roadway & Distant Landscaped Horizon (No Void)
    const forecourtMat = new THREE.MeshStandardMaterial({ color: 0xd4d9e0, roughness: 0.78, metalness: 0.04 });
    const forecourtApron = new THREE.Mesh(new THREE.PlaneGeometry(180, 18), forecourtMat);
    forecourtApron.rotation.x = -Math.PI / 2;
    forecourtApron.position.set(0, -0.02, 26.5);
    forecourtApron.receiveShadow = true;
    extGroup.add(forecourtApron);

    // Tactile raised kerbstone edging between pedestrian entry plaza and drop-off roadway
    const kerbMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7, metalness: 0.08 });
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(180, 0.16, 0.45), kerbMat);
    kerb.position.set(0, 0.04, 31.35);
    kerb.receiveShadow = true;
    extGroup.add(kerb);

    // Airport Drop-Off Asphalt Roadway + White Dashed Lane Markings + Central Pedestrian Zebra Crossing
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.06 });
    const dropOffRoad = new THREE.Mesh(new THREE.PlaneGeometry(180, 12.5), roadMat);
    dropOffRoad.rotation.x = -Math.PI / 2;
    dropOffRoad.position.set(0, -0.032, 37.8);
    dropOffRoad.receiveShadow = true;
    extGroup.add(dropOffRoad);

    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    for (let sx = -44; sx <= 44; sx += 5.5) {
      if (Math.abs(sx) < 4.5) continue; // keep center clean for zebra crosswalk
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.18), stripeMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(sx, -0.015, 37.8);
      extGroup.add(dash);
    }
    // Pedestrian Zebra Crosswalk aligned directly with the Walk-In ElBan Entrance Gate
    for (let zx = -2.4; zx <= 2.41; zx += 0.8) {
      const zebra = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 6.2), stripeMat);
      zebra.rotation.x = -Math.PI / 2;
      zebra.position.set(zx, -0.012, 36.2);
      extGroup.add(zebra);
    }

    // Distant South Landscaped Tropical Lawn extending cleanly to horizon fog
    const southGrassMat = new THREE.MeshStandardMaterial({ color: 0x647a67, roughness: 0.95 });
    const southGrass = new THREE.Mesh(new THREE.PlaneGeometry(180, 110), southGrassMat);
    southGrass.rotation.x = -Math.PI / 2;
    southGrass.position.set(0, -0.055, 99);
    extGroup.add(southGrass);

    // 3. Composite Tropical Airport Palm Planter Islands (4x flanking exterior plaza, leaving central sightline open)
    const matPlanterStone = new THREE.MeshStandardMaterial({ color: 0xc2b29b, roughness: 0.72, metalness: 0.05 });
    const matSoil = new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.96 });
    const matTrunk = new THREE.MeshStandardMaterial({ color: 0x6b5344, roughness: 0.88 });
    const matFrond = new THREE.MeshStandardMaterial({ color: 0x3f7d47, roughness: 0.65, side: THREE.DoubleSide });
    const matShrub = new THREE.MeshStandardMaterial({ color: 0x4d8b55, roughness: 0.78 });

    const palmCoords: Array<[number, number, number]> = [
      [-12.6, 23.8, 0.4],
      [12.6, 23.8, -0.5],
      [-19.2, 26.2, 1.1],
      [19.2, 26.2, -1.2],
    ];

    for (const [px, pz, rotSeed] of palmCoords) {
      const planterGroup = new THREE.Group();
      planterGroup.position.set(px, 0, pz);

      const planterBox = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.56, 2.35), matPlanterStone);
      planterBox.position.y = 0.28;
      planterBox.castShadow = true;
      planterBox.receiveShadow = true;
      const planterRim = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 2.5), matBronzeTrim);
      planterRim.position.y = 0.58;
      const soilPad = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.06, 2.12), matSoil);
      soilPad.position.y = 0.56;
      planterGroup.add(planterBox, planterRim, soilPad);

      // Low ornamental tropical shrubs clustered around trunk base
      for (let s = 0; s < 4; s++) {
        const sa = (s / 4) * Math.PI * 2 + rotSeed;
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), matShrub);
        bush.scale.set(1.15, 0.72, 1.15);
        bush.position.set(Math.cos(sa) * 0.58, 0.72, Math.sin(sa) * 0.58);
        planterGroup.add(bush);
      }

      // Multi-segment gently tapering tropical palm trunk
      const segHeights = [0.85, 0.9, 0.9, 0.85, 0.8];
      let curY = 0.58;
      segHeights.forEach((sh, idx) => {
        const rBot = 0.18 - idx * 0.018;
        const rTop = 0.16 - idx * 0.018;
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, sh, 10), matTrunk);
        seg.position.set(Math.sin(rotSeed) * idx * 0.03, curY + sh / 2, Math.cos(rotSeed) * idx * 0.03);
        seg.castShadow = true;
        planterGroup.add(seg);
        curY += sh - 0.02;
      });

      // Crown & 9 arching procedural palm fronds
      const crownX = Math.sin(rotSeed) * 0.12;
      const crownZ = Math.cos(rotSeed) * 0.12;
      for (let f = 0; f < 9; f++) {
        const fa = (f / 9) * Math.PI * 2 + rotSeed;
        const frondPivot = new THREE.Group();
        frondPivot.position.set(crownX, curY + 0.05, crownZ);
        frondPivot.rotation.y = fa;

        const innerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 1.25), matFrond);
        innerBlade.position.set(0, 0.22, 0.62);
        innerBlade.rotation.x = -0.34;
        const outerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 1.15), matFrond);
        outerBlade.position.set(0, 0.12, 1.66);
        outerBlade.rotation.x = 0.42;
        frondPivot.add(innerBlade, outerBlade);
        planterGroup.add(frondPivot);
      }

      extGroup.add(planterGroup);
      this.registerCullable(planterGroup, px, 2.5, pz, 4.2);
      this.collisionBoxes.push({
        minX: px - 1.38,
        maxX: px + 1.38,
        minZ: pz - 1.38,
        maxZ: pz + 1.38,
      });
    }

    // 4. Sleek Architectural Pathway Bollard Lights lining the exterior arrival plaza approach
    const bollardZs = [21.2, 24.8, 28.4];
    [-7.6, 7.6].forEach((bx) => {
      for (const bz of bollardZs) {
        const bollardGroup = new THREE.Group();
        const bBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.06, 14), matCharcoalMetal);
        bBase.position.set(bx, 0.03, bz);
        const bBody = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.72, 14), matCharcoalMetal);
        bBody.position.set(bx, 0.42, bz);
        bBody.castShadow = true;
        const bGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.14, 14), matWarmCoveLed);
        bGlow.position.set(bx, 0.84, bz);
        const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 14), matCharcoalMetal);
        bCap.position.set(bx, 0.935, bz);
        bollardGroup.add(bBase, bBody, bGlow, bCap);
        extGroup.add(bollardGroup);
        this.registerCullable(bollardGroup, bx, 0.5, bz, 1.4);
      }
    });

    // 5. Twin Brushed-Steel Airport Arrival Flagpoles flanking outer forecourt
    const matPole = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.84 });
    const matFlagBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55, side: THREE.DoubleSide });
    const matFlagGold = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55, side: THREE.DoubleSide });
    [-16.2, 16.2].forEach((fx, i) => {
      const poleGroup = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.35, 16), matPlanterStone);
      ped.position.set(fx, 0.175, 29.5);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, 8.6, 14), matPole);
      mast.position.set(fx, 4.6, 29.5);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), matBronzeTrim);
      finial.position.set(fx, 8.95, 29.5);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.95), i === 0 ? matFlagBlue : matFlagGold);
      flag.position.set(fx + 0.85, 8.2, 29.5);
      poleGroup.add(ped, mast, finial, flag);
      extGroup.add(poleGroup);
      this.registerCullable(poleGroup, fx, 4.5, 29.5, 4.8);
    });

    this.scene.add(extGroup);
  }

  private buildBaggageClaimHall(maxAniso: number): void {
    const group = new THREE.Group();
    group.position.set(-12.8, 0, -7.5);

    const matSteel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 });
    const matRubber = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.1 });

    // Oval Carousel Base & Moving Belt
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.45, 0.52, 28), matSteel);
    base.position.y = 0.26;
    const beltRing = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.32, 12, 36), matRubber);
    beltRing.rotation.x = Math.PI / 2;
    beltRing.scale.set(1, 1, 0.22);
    beltRing.position.y = 0.56;

    // Overhead Authentic InJourney Airports BIDS Display Monitor (Belt 7 · Front, Side & Rear Reference Match)
    const bidsAssembly = new THREE.Group();
    bidsAssembly.rotation.y = 0.78;

    // Twin brushed-steel architectural mast columns rising from carousel island into rear VESA bracket
    const matMast = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.36, metalness: 0.78 });
    const mastBasePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.08, 20), matSteel);
    mastBasePlate.position.set(0, 0.56, -0.14);
    const mastL = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 2.02, 16), matMast);
    mastL.position.set(-0.15, 1.56, -0.14);
    const mastR = mastL.clone();
    mastR.position.x = 0.15;
    const mastCrossbar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.06), matMast);
    mastCrossbar.position.set(0, 2.55, -0.14);

    const bidsUnit = createBidsDisplayUnit(maxAniso);
    bidsUnit.group.scale.setScalar(1.65);
    bidsUnit.group.position.set(0, 2.56, 0);
    this.bidsUpdater = bidsUnit.updater;

    bidsAssembly.add(mastBasePlate, mastL, mastR, mastCrossbar, bidsUnit.group);
    bidsAssembly.traverse((o) => {
      o.userData.systemId = 'sys-bids';
      o.userData.componentId = 'comp-bids-display';
    });

    // Ceiling Hikvision Vandal Fisheye 360° Camera mounted FLUSH onto 2x Atrium Plafon (y = 14.32 m)
    const fisheyeMount = new THREE.Group();
    fisheyeMount.position.set(0, CEILING_UNDERSIDE_2X, 0.55);
    const fisheyeDome = createHikvisionFisheyeCamera(maxAniso, 0.45);
    fisheyeDome.scale.setScalar(1.65);
    fisheyeDome.rotation.y = 0.42;
    fisheyeMount.add(fisheyeDome);
    const bagCamPose = computeCameraPovFromMount(
      [-12.8, CEILING_UNDERSIDE_2X, -6.95],
      0.42,
      0.45,
      0.25,
      16,
      66,
      -0.36
    );
    fisheyeMount.traverse((o) => {
      o.userData.systemId = 'sys-cctv-pids';
      o.userData.componentId = 'comp-cctv-cameras';
      o.userData.cameraPovId = 'cam-l1-baggage-concourse';
      o.userData.cameraPovPose = bagCamPose;
    });

    // Moving luggage items orbiting the carousel
    const bagColors = [0x1d4ed8, 0xb91c1c, 0x0f766e, 0xd97706];
    for (let i = 0; i < 4; i++) {
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.34, 0.4),
        new THREE.MeshStandardMaterial({ color: bagColors[i], roughness: 0.55 })
      );
      bag.userData.angleOffset = (i / 4) * Math.PI * 2;
      bag.position.y = 0.78;
      this.baggageCarouselBags.push(bag);
      group.add(bag);
    }

    group.add(base, beltRing, bidsAssembly, fisheyeMount);
    group.traverse((o) => {
      if (!o.userData.systemId) {
        o.userData.systemId = 'sys-bids';
        o.userData.componentId = 'comp-bids-display';
      }
    });
    this.baggageHallGroup = group;
    this.scene.add(group);
    this.interactiveRoots.push(group);
    this.registerCullable(group, -12.8, 1.8, -7.5, 4.6);
    this.collisionBoxes.push({ minX: -15.3, maxX: -10.3, minZ: -10.0, maxZ: -5.0 });
  }

  private buildServerRoom(maxAniso: number): void {
    const group = new THREE.Group();
    group.position.set(14.8, 0, -7.6);
    group.rotation.y = -0.45;

    // Raised anti-static server room platform with illuminated blue cold-aisle trim
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.14, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.52, metalness: 0.35 })
    );
    platform.position.y = 0.07;
    platform.receiveShadow = true;
    group.add(platform);

    const trimStrip = new THREE.Mesh(
      new THREE.BoxGeometry(6.48, 0.025, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 })
    );
    trimStrip.position.set(0, 0.135, 1.595);
    group.add(trimStrip);

    // 3x Authentic 42U Network Racks (Patch Panel, MikroTik CRS326 & CCR2004, 18.5" KVM, Dell R360, APC Smart-UPS 3000VA, 6-Way Schuko PDU)
    const rackConfigs: Array<{
      x: number;
      sysId: SystemId;
      compId: string;
      frontDoorAngle: number;
      kvmOpen: number;
    }> = [
      { x: -1.95, sysId: 'sys-cctv-pids', compId: 'comp-cctv-nvr', frontDoorAngle: -0.28, kvmOpen: 0 },
      { x: -0.65, sysId: 'sys-pas', compId: 'comp-pas-aas', frontDoorAngle: -0.92, kvmOpen: 0.72 },
      { x: 0.65, sysId: 'sys-radio-igcs', compId: 'comp-igcs-pabx', frontDoorAngle: -0.24, kvmOpen: 0 },
    ];

    for (const cfg of rackConfigs) {
      const builtRack = create42UNetworkRack(maxAniso, { compactMode: true });
      builtRack.rootGroup.position.set(cfg.x, 0.14, 0);
      builtRack.frontDoorPivot.rotation.y = cfg.frontDoorAngle;
      builtRack.updateKvmPose(cfg.kvmOpen);
      builtRack.rootGroup.traverse((c) => {
        c.userData.systemId = cfg.sysId;
        c.userData.componentId = cfg.compId;
        c.userData.isServerRackTwin = true;
      });
      group.add(builtRack.rootGroup);
      this.serverRoomRacks.push(builtRack);
    }

    // 4th Dedicated Rack: Authentic BOSCH 42U PAS/AAS Power Amplifier & OMNEO Rack
    const boschPasRack = createBoschPasRack(maxAniso);
    boschPasRack.group.position.set(2.12, 0.14, 0);
    boschPasRack.group.traverse((c) => {
      c.userData.systemId = 'sys-pas';
      c.userData.componentId = 'comp-pas-aas';
    });
    group.add(boschPasRack.group);

    group.userData.isMultiItemGroup = true;
    this.serverRoomGroup = group;
    this.scene.add(group);
    this.interactiveRoots.push(group);
    this.registerCullable(group, 14.8, 1.5, -7.6, 5.2);
    this.collisionBoxes.push({ minX: 11.4, maxX: 18.2, minZ: -9.8, maxZ: -5.4 });
  }

  private buildDistributedCctvNetwork(maxAniso: number): void {
    const netGroup = new THREE.Group();
    const matBracket = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.72 });

    // Create shared procedural textures once for this WebGL context (8x lower VRAM & faster startup)
    const sharedSonyTextures = {
      right: createSonyIpelaSideTexture(maxAniso, 'right'),
      left: createSonyIpelaSideTexture(maxAniso, 'left'),
      front: createSonyIpelaFrontFaceTexture(maxAniso),
    };
    const sharedFisheyeBand = createHikvisionFisheyeBandTexture(maxAniso);

    const CEILING_Y = 7.16;
    const CEILING_ATRIUM_Y = CEILING_UNDERSIDE_2X;

    // 1. 12x SONY IPELA Fixed Bullet Cameras (L1 Perimeter, Exterior North Apron, Exterior South Facade, & L2 Mezanin U)
    const fixedPlacements: Array<{
      pos: [number, number, number];
      rotY: number;
      pitchX: number;
      label: string;
      povId: string;
      forwardOffset?: number;
      lookDist?: number;
      fov?: number;
    }> = [
      { pos: [-22.45, CEILING_Y - 0.19, 15.2], rotY: 2.38, pitchX: 0.4, label: 'SW Lobby', povId: 'cam-l1-scp-elban' },
      { pos: [22.45, CEILING_Y - 0.19, 15.2], rotY: -2.35, pitchX: 0.42, label: 'SE TOC', povId: 'cam-l1-server-panel' },
      { pos: [-22.45, CEILING_Y - 0.19, 7.6], rotY: 1.42, pitchX: 0.44, label: 'West SCP', povId: 'cam-l1-scp-elban', lookDist: 13, fov: 60 },
      { pos: [22.45, CEILING_Y - 0.19, 7.8], rotY: -1.38, pitchX: 0.42, label: 'East Access', povId: 'cam-l1-server-panel' },
      { pos: [-22.45, MEZZANINE_UNDERSIDE_Y - 0.19, -4.2], rotY: 1.18, pitchX: 0.4, label: 'WNW Baggage', povId: 'cam-l1-baggage-concourse', lookDist: 15, fov: 62 },
      { pos: [22.45, MEZZANINE_UNDERSIDE_Y - 0.19, -4.4], rotY: -1.2, pitchX: 0.42, label: 'ENE Server', povId: 'cam-l1-server-panel' },
      { pos: [-22.0, MEZZANINE_UNDERSIDE_Y - 0.19, -11.2], rotY: 2.72, pitchX: 0.36, label: 'NW Apron', povId: 'cam-ext-perimeter', forwardOffset: 1.05, lookDist: 14, fov: 60 },
      { pos: [22.0, MEZZANINE_UNDERSIDE_Y - 0.19, -11.2], rotY: -2.68, pitchX: 0.36, label: 'NE Airside', povId: 'cam-ext-perimeter', forwardOffset: 1.05, lookDist: 14, fov: 60 },
      // Exterior South Facade Cameras (EXT-01) flanking the main Walk-In Gate looking outward to Plaza
      { pos: [-5.2, 6.1, 17.68], rotY: 0.28, pitchX: 0.24, label: 'Exterior Gate West', povId: 'cam-ext-facade', lookDist: 18, fov: 60 },
      { pos: [5.2, 6.1, 17.68], rotY: -0.28, pitchX: 0.24, label: 'Exterior Gate East', povId: 'cam-ext-facade', lookDist: 18, fov: 60 },
      // Lantai 2 (Mezanin U) Corner & Videotron Observation Cameras (L2-01, L2-03)
      { pos: [-19.4, 11.4, 16.9], rotY: 2.15, pitchX: 0.32, label: 'L2 Mezanin Console', povId: 'cam-l2-mezanin-console', lookDist: 15, fov: 60 },
      { pos: [0, 11.45, 16.85], rotY: Math.PI, pitchX: 0.12, label: 'L2 Toward Videotron', povId: 'cam-l2-videotron', lookDist: 27, fov: 54 },
    ];

    fixedPlacements.forEach((cfg) => {
      const mount = new THREE.Group();
      mount.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);

      const wallPad = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.34, 0.05), matBracket);
      wallPad.position.y = 0.02;
      wallPad.rotation.y = cfg.rotY;
      mount.add(wallPad);

      const cam = createSonyFixedBulletCamera(maxAniso, sharedSonyTextures);
      cam.scale.setScalar(1.45);
      cam.rotation.order = 'YXZ';
      cam.rotation.y = cfg.rotY;
      cam.rotation.x = cfg.pitchX;
      mount.add(cam);

      const exactPose = computeCameraPovFromMount(
        cfg.pos,
        cfg.rotY,
        cfg.pitchX,
        cfg.forwardOffset ?? 0.86,
        cfg.lookDist ?? 15,
        cfg.fov ?? 60
      );
      mount.traverse((o) => {
        o.userData.cameraPovId = cfg.povId;
        o.userData.cameraPovPose = exactPose;
      });
      netGroup.add(mount);
      this.registerCullable(mount, cfg.pos[0], cfg.pos[1], cfg.pos[2], 1.8);
    });

    // 2. 8x HIKVISION Vandal Fisheye Dome Cameras (L1 Soffit / Atrium + L2 Mezanin U Wings)
    const fisheyePlacements: Array<{
      pos: [number, number, number];
      rotY: number;
      lensTiltX: number;
      povId: string;
      lookDist?: number;
      fov?: number;
    }> = [
      { pos: [-12.4, isPointUnderMezzanine(-12.4, 5.5) ? MEZZANINE_UNDERSIDE_Y : CEILING_ATRIUM_Y, 5.5], rotY: -0.72, lensTiltX: 0.62, povId: 'cam-l1-scp-elban' },
      { pos: [0, isPointUnderMezzanine(0, 14.5) ? MEZZANINE_UNDERSIDE_Y : CEILING_ATRIUM_Y, 14.5], rotY: Math.PI, lensTiltX: 0.48, povId: 'cam-l1-baggage-concourse' },
      { pos: [0, isPointUnderMezzanine(0, -1.2) ? MEZZANINE_UNDERSIDE_Y : CEILING_ATRIUM_Y, -1.2], rotY: 0.25, lensTiltX: 0.42, povId: 'cam-l1-baggage-concourse' },
      { pos: [12.2, isPointUnderMezzanine(12.2, 5.5) ? MEZZANINE_UNDERSIDE_Y : CEILING_ATRIUM_Y, 5.5], rotY: -0.38, lensTiltX: 0.65, povId: 'cam-l1-server-panel' },
      { pos: [14.8, isPointUnderMezzanine(14.8, -7.6) ? MEZZANINE_UNDERSIDE_Y : CEILING_ATRIUM_Y, -7.6], rotY: -0.5, lensTiltX: 0.55, povId: 'cam-l1-server-panel', lookDist: 10, fov: 64 },
      { pos: [14.5, isPointUnderMezzanine(14.5, 14.2) ? MEZZANINE_UNDERSIDE_Y : CEILING_ATRIUM_Y, 14.2], rotY: -0.82, lensTiltX: 0.6, povId: 'cam-l1-server-panel' },
      // L2 Mezanin U ceiling domes over West & East U-wings
      { pos: [-19.4, CEILING_ATRIUM_Y, -6.5], rotY: 0.65, lensTiltX: 0.52, povId: 'cam-l2-mezanin-wings', lookDist: 16, fov: 66 },
      { pos: [19.4, CEILING_ATRIUM_Y, -6.5], rotY: -0.65, lensTiltX: 0.52, povId: 'cam-l2-mezanin-wings', lookDist: 16, fov: 66 },
    ];

    fisheyePlacements.forEach((cfg) => {
      const fish = createHikvisionFisheyeCamera(maxAniso, cfg.lensTiltX, sharedFisheyeBand);
      fish.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      fish.scale.setScalar(1.65);
      fish.rotation.y = cfg.rotY;
      const exactPose = computeCameraPovFromMount(
        cfg.pos,
        cfg.rotY,
        cfg.lensTiltX,
        0.25,
        cfg.lookDist ?? 15,
        cfg.fov ?? 66,
        -0.36
      );
      fish.traverse((o) => {
        o.userData.cameraPovId = cfg.povId;
        o.userData.cameraPovPose = exactPose;
      });
      netGroup.add(fish);
      this.registerCullable(fish, cfg.pos[0], cfg.pos[1], cfg.pos[2], 1.8);
    });

    netGroup.traverse((o) => {
      o.userData.systemId = 'sys-cctv-pids';
      o.userData.componentId = 'comp-cctv-cameras';
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = false;
        o.receiveShadow = true;
      }
    });

    netGroup.userData.isMultiItemGroup = true;
    this.scene.add(netGroup);
    this.interactiveRoots.push(netGroup);
  }

  private buildDistributedPasSpeakers(maxAniso: number): void {
    const pasNetGroup = new THREE.Group();
    const matConduit = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.72 });
    const matMast = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.36, metalness: 0.78 });

    // Create shared procedural textures once for this WebGL context
    const sharedCeilingTex = createCeilingSpeakerGrilleTexture(maxAniso);
    const sharedColumnTex = createColumnSpeakerGrilleTexture(maxAniso);

    const registerSpeaker = (zoneId: ZoneId, handle: PasSpeakerHandle) => {
      const list = this.pasZoneSpeakers.get(zoneId) ?? [];
      list.push(handle);
      this.pasZoneSpeakers.set(zoneId, list);
    };

    const CEILING_Y = 7.16;
    const CEILING_SPK_SCALE = 1.68;

    // 1. Flush-Mount 100V Ceiling Speakers recessed cleanly into Front Mezzanine Soffit (z >= MEZZANINE_MIN_Z) or 2x Plafon (z < MEZZANINE_MIN_Z)
    const ceilingPlacements: Array<{ zone: ZoneId; pos: [number, number] }> = [
      { zone: 'lobby', pos: [-5.5, 13.8] },
      { zone: 'lobby', pos: [5.5, 13.8] },
      { zone: 'scp', pos: [-11.6, 3.6] },
      { zone: 'concourse', pos: [-6.4, 1.4] },
      { zone: 'concourse', pos: [6.4, 1.4] },
      { zone: 'concourse', pos: [-5.8, -6.2] },
      { zone: 'concourse', pos: [5.8, -6.2] },
      { zone: 'baggage', pos: [-12.8, -4.6] },
      { zone: 'baggage', pos: [-15.4, -9.2] },
      { zone: 'restricted', pos: [11.6, 3.4] },
      { zone: 'server', pos: [13.2, -7.2] },
      { zone: 'server', pos: [16.8, -7.2] },
      { zone: 'toc', pos: [14.5, 11.4] },
    ];

    ceilingPlacements.forEach((cfg) => {
      const spk = createCeilingSpeakerUnit(maxAniso, sharedCeilingTex);
      spk.group.scale.setScalar(CEILING_SPK_SCALE);
      const mountY = isPointUnderMezzanine(cfg.pos[0], cfg.pos[1]) ? MEZZANINE_UNDERSIDE_Y : CEILING_UNDERSIDE_2X;
      spk.group.position.set(cfg.pos[0], mountY + 0.09 * CEILING_SPK_SCALE, cfg.pos[1]);
      spk.group.traverse((c) => {
        if (!c.userData.isWaveEffect) c.userData.componentId = 'comp-pas-ceiling';
      });
      pasNetGroup.add(spk.group);
      this.registerCullable(spk.group, cfg.pos[0], mountY, cfg.pos[1], 1.8);
      registerSpeaker(cfg.zone, spk);
    });

    // 2. Brushed-Aluminum 100V Wall Column Line-Array Speakers (wall-mounted on side/north walls)
    const COLUMN_SPK_SCALE = 1.38;
    const COLUMN_TOP_Y = CEILING_Y - 0.396 * COLUMN_SPK_SCALE;
    const COLUMN_NORTH_Y = MEZZANINE_UNDERSIDE_Y - 0.42 * COLUMN_SPK_SCALE;
    const columnPlacements: Array<{
      zone: ZoneId;
      pos: [number, number, number];
      rotY: number;
      pitchX: number;
    }> = [
      { zone: 'lobby', pos: [-22.65, COLUMN_TOP_Y, 14.5], rotY: Math.PI / 2 - 0.16, pitchX: 0.24 },
      { zone: 'lobby', pos: [22.65, COLUMN_TOP_Y, 14.5], rotY: -Math.PI / 2 + 0.16, pitchX: 0.24 },
      { zone: 'scp', pos: [-22.65, COLUMN_TOP_Y, 5.2], rotY: Math.PI / 2, pitchX: 0.26 },
      { zone: 'scp', pos: [-22.65, COLUMN_TOP_Y, 1.0], rotY: Math.PI / 2 + 0.12, pitchX: 0.26 },
      { zone: 'concourse', pos: [-3.4, COLUMN_NORTH_Y, -11.35], rotY: 0.16, pitchX: 0.24 },
      { zone: 'concourse', pos: [3.4, COLUMN_NORTH_Y, -11.35], rotY: -0.16, pitchX: 0.24 },
      { zone: 'baggage', pos: [-22.65, COLUMN_NORTH_Y, -7.8], rotY: Math.PI / 2 - 0.12, pitchX: 0.26 },
      { zone: 'restricted', pos: [22.65, COLUMN_TOP_Y, 5.2], rotY: -Math.PI / 2, pitchX: 0.26 },
      { zone: 'toc', pos: [22.65, COLUMN_TOP_Y, 15.2], rotY: -Math.PI / 2 - 0.22, pitchX: 0.24 },
    ];

    columnPlacements.forEach((cfg) => {
      const spk = createColumnSpeakerUnit(maxAniso, sharedColumnTex);
      spk.group.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      spk.group.scale.setScalar(COLUMN_SPK_SCALE);
      spk.group.rotation.order = 'YXZ';
      spk.group.rotation.y = cfg.rotY;
      spk.group.rotation.x = cfg.pitchX;
      spk.group.traverse((c) => {
        if (!c.userData.isWaveEffect) c.userData.componentId = 'comp-pas-column';
      });
      pasNetGroup.add(spk.group);
      this.registerCullable(spk.group, cfg.pos[0], cfg.pos[1], cfg.pos[2], 2.0);
      registerSpeaker(cfg.zone, spk);
    });

    // 3. Weatherproof IP65 Re-Entrant Horn Trumpet Speakers (OUTDOOR Airside Apron Zones Only)
    const hornPlacements: Array<{
      zone: ZoneId;
      pos: [number, number, number];
      rotY: number;
      pitchX: number;
      mastHeight: number;
    }> = [
      // Airside Perimeter Security Fence Masts (2x outdoor)
      { zone: 'perimeter', pos: [-6.5, 4.1, -17.3], rotY: 0.38, pitchX: 0.22, mastHeight: 4.2 },
      { zone: 'perimeter', pos: [6.5, 4.1, -17.3], rotY: -0.38, pitchX: 0.22, mastHeight: 4.2 },
      // Pos Radio & Crash Car Apron Bay Masts (2x outdoor)
      { zone: 'comms', pos: [-21.4, 4.0, -14.8], rotY: 1.05, pitchX: 0.22, mastHeight: 4.1 },
      { zone: 'comms', pos: [-13.2, 4.0, -17.2], rotY: -0.58, pitchX: 0.22, mastHeight: 4.1 },
    ];

    hornPlacements.forEach((cfg) => {
      const hornAssembly = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, cfg.mastHeight, 12), matMast);
      pole.position.set(cfg.pos[0], cfg.mastHeight / 2, cfg.pos[2]);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.14, 14), matConduit);
      base.position.set(cfg.pos[0], 0.07, cfg.pos[2]);
      hornAssembly.add(pole, base);

      const spk = createHornSpeakerUnit();
      spk.group.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      spk.group.scale.setScalar(1.45);
      spk.group.rotation.order = 'YXZ';
      spk.group.rotation.y = cfg.rotY;
      spk.group.rotation.x = cfg.pitchX;
      spk.group.traverse((c) => {
        if (!c.userData.isWaveEffect) c.userData.componentId = 'comp-pas-horn';
      });
      hornAssembly.add(spk.group);
      pasNetGroup.add(hornAssembly);
      this.registerCullable(hornAssembly, cfg.pos[0], cfg.mastHeight * 0.5, cfg.pos[2], 2.8);
      registerSpeaker(cfg.zone, spk);
    });

    pasNetGroup.traverse((o) => {
      if (o.userData.isWaveEffect) return;
      o.userData.systemId = 'sys-pas';
      if (!o.userData.componentId) {
        o.userData.componentId = 'comp-pas-aas';
      }
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = false;
        o.receiveShadow = true;
      }
    });

    pasNetGroup.userData.isMultiItemGroup = true;
    this.scene.add(pasNetGroup);
    this.interactiveRoots.push(pasNetGroup);
  }

  private buildWallLightSwitchPanels(maxAniso: number): void {
    const circuits: Array<{ id: LightCircuitId; shortLabel: string }> = [
      { id: 'lobby_concourse', shortLabel: 'LOBBY' },
      { id: 'scp_baggage', shortLabel: 'SCP' },
      { id: 'restricted_server', shortLabel: 'SERVER' },
      { id: 'toc', shortLabel: 'TOC' },
      { id: 'exterior', shortLabel: 'LUAR' },
    ];

    // Procedural brushed faceplate header graphic
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 512;
    labelCanvas.height = 128;
    const ctx = labelCanvas.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 0, 512, 10);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAKLAR LAMPU RUANGAN', 256, 62);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillText('ELBAN LIGHTING CONTROL · 220V AC', 256, 102);
    const labelTex = new THREE.CanvasTexture(labelCanvas);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    labelTex.anisotropy = Math.min(8, maxAniso);

    const matPlate = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.32 });
    const matBezel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 });
    const matRocker = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.1 });
    const matHeader = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.35, metalness: 0.15 });

    const createPanelInstance = (pos: [number, number, number], rotY: number) => {
      const panelGroup = new THREE.Group();
      panelGroup.position.set(pos[0], pos[1], pos[2]);
      panelGroup.rotation.y = rotY;

      const backBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.055), matBezel);
      const facePlate = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.5, 0.025), matPlate);
      facePlate.position.z = 0.032;
      const headerBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.16), matHeader);
      headerBadge.position.set(0, 0.15, 0.047);
      panelGroup.add(backBox, facePlate, headerBadge);

      circuits.forEach((c, idx) => {
        const sx = -0.3 + idx * 0.15;
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.21, 0.02), matBezel);
        slot.position.set(sx, -0.08, 0.044);

        const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.17, 0.032), matRocker);
        rocker.position.set(sx, -0.08, 0.056);
        rocker.rotation.x = -0.24; // ON position tilted upward

        const ledMat = new THREE.MeshStandardMaterial({
          color: 0x10b981,
          emissive: 0x10b981,
          emissiveIntensity: 1.4,
          roughness: 0.2,
        });
        const pilotLed = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.016, 0.012), ledMat);
        pilotLed.position.set(sx, 0.042, 0.052);

        [slot, rocker, pilotLed].forEach((m) => {
          m.userData.lightSwitchCircuitId = c.id;
        });

        const reg = this.wallSwitchRockers.get(c.id) ?? [];
        reg.push({ rocker, ledMat });
        this.wallSwitchRockers.set(c.id, reg);

        panelGroup.add(slot, rocker, pilotLed);
      });

      // Tag housing itself to default to lobby_concourse if user clicks panel frame
      backBox.userData.lightSwitchCircuitId = 'lobby_concourse';
      facePlate.userData.lightSwitchCircuitId = 'lobby_concourse';
      headerBadge.userData.lightSwitchCircuitId = 'lobby_concourse';

      this.scene.add(panelGroup);
      this.interactiveRoots.push(panelGroup);
      this.registerCullable(panelGroup, pos[0], pos[1], pos[2], 1.5);
    };

    // Mount 3 accessible physical 3D Light Switch Panels inside the terminal hall:
    // 1. Inside Main Entrance Gate Right Wall (immediately accessible on entering hall)
    createPanelInstance([5.8, 1.45, 17.1], Math.PI);
    // 2. Inside Main Entrance Gate Left Wall (symmetrical twin switchboard)
    createPanelInstance([-5.8, 1.45, 17.1], Math.PI);
    // 3. TOC Room East Wall beside Evaluation Console
    createPanelInstance([22.56, 1.45, 12.6], -Math.PI / 2);
  }

  private buildWallBayDisplays(maxAniso: number): void {
    type WallBayId = 'left-1' | 'left-2' | 'left-3' | 'right-1' | 'right-2' | 'right-3';

    interface WallBaySlot {
      id: WallBayId;
      x: number;
      zCenter: number;
      rotY: number;
      maxWidth: number;
      maxHeight: number;
    }

    interface CropRect {
      left?: number;
      right?: number;
      top?: number;
      bottom?: number;
    }

    interface WallBayArtwork {
      bayId: WallBayId;
      imageUrl: string;
      removeWhiteBg?: boolean;
      crop?: CropRect;
      mountStyle: 'floor' | 'wall' | 'booth3d';
      centerY?: number;
      widthScale?: number;
    }

    // 6 architectural wall bays bounded by the 4 structural columns at z = [15.5, 8.5, -1.5, -11.5]
    const baySlots: Record<WallBayId, WallBaySlot> = {
      'left-1': { id: 'left-1', x: -22.54, zCenter: 12.0, rotY: Math.PI / 2, maxWidth: 6.1, maxHeight: 4.8 },
      'left-2': { id: 'left-2', x: -22.56, zCenter: 3.5, rotY: Math.PI / 2, maxWidth: 8.8, maxHeight: 4.8 },
      'left-3': { id: 'left-3', x: -22.54, zCenter: -6.5, rotY: Math.PI / 2, maxWidth: 8.8, maxHeight: 4.8 },
      'right-1': { id: 'right-1', x: 22.54, zCenter: 12.0, rotY: -Math.PI / 2, maxWidth: 6.1, maxHeight: 4.8 },
      'right-2': { id: 'right-2', x: 22.54, zCenter: 3.5, rotY: -Math.PI / 2, maxWidth: 8.8, maxHeight: 4.8 },
      'right-3': { id: 'right-3', x: 22.54, zCenter: -6.5, rotY: -Math.PI / 2, maxWidth: 8.8, maxHeight: 4.8 },
    };

    const artworks: WallBayArtwork[] = [
      {
        // Dinding pertama sebelah kiri (Sekat 1 Barat — Lobby): I Love Sulsel · Pulau Kapoposang
        bayId: 'left-1',
        imageUrl: '/assets/aistudio/Desain_Tanpa_Judul__4__52063f24.png',
        removeWhiteBg: true,
        mountStyle: 'floor',
        widthScale: 0.98,
      },
      {
        // Dinding kedua sebelah kiri (Sekat 2 Barat — SCP): I Love Sulsel · Pembuatan Kapal Pinisi Pantai Mandala Ria (3D Booth)
        bayId: 'left-2',
        imageUrl: '/assets/aistudio/Desain_Tanpa_Judul__10__982a5063.png',
        removeWhiteBg: true,
        crop: { left: 0.098, right: 0.882, top: 0.04, bottom: 0.806 },
        mountStyle: 'booth3d',
        widthScale: 0.78,
      },
    ];

    // Shared procedural textures for 3D exhibition booth woodwork & carved charcoal side lattice
    const createBoothWoodTexture = (): THREE.CanvasTexture => {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const grad = ctx.createLinearGradient(0, 0, 512, 0);
      grad.addColorStop(0, '#7c5d3f');
      grad.addColorStop(0.5, '#8a6847');
      grad.addColorStop(1, '#735538');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 256);
      for (let y = 0; y < 256; y += 3) {
        const alpha = 0.04 + ((Math.sin(y * 0.45) + 1) * 0.04);
        ctx.fillStyle = y % 6 === 0 ? `rgba(38,22,10,${alpha})` : `rgba(180,145,105,${alpha * 0.6})`;
        ctx.fillRect(0, y, 512, 2);
      }
      ctx.strokeStyle = 'rgba(42,26,14,0.22)';
      ctx.lineWidth = 2;
      for (let y = 42; y < 256; y += 42) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = Math.min(8, maxAniso);
      return tex;
    };

    const createCarvedLatticeSideTexture = (): THREE.CanvasTexture => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 512;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#1f2329';
      ctx.fillRect(0, 0, 256, 512);
      const cell = 64;
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 4; col++) {
          const ox = col * cell;
          const oy = row * cell;
          ctx.strokeStyle = '#646b75';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(ox + 6, oy + 6);
          ctx.lineTo(ox + cell - 6, oy + cell - 6);
          ctx.moveTo(ox + cell - 6, oy + 6);
          ctx.lineTo(ox + 6, oy + cell - 6);
          ctx.stroke();

          ctx.strokeStyle = '#8b939e';
          ctx.lineWidth = 3;
          ctx.strokeRect(ox + 10, oy + 10, cell - 20, cell - 20);

          ctx.fillStyle = '#474e57';
          ctx.beginPath();
          ctx.arc(ox + cell / 2, oy + cell / 2, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 2.2);
      tex.anisotropy = Math.min(8, maxAniso);
      return tex;
    };

    let sharedBoothWoodMat: THREE.MeshStandardMaterial | null = null;
    let sharedBoothLatticeMat: THREE.MeshStandardMaterial | null = null;
    let sharedBoothDarkMat: THREE.MeshStandardMaterial | null = null;
    let sharedBoothRopeMat: THREE.MeshStandardMaterial | null = null;
    let sharedSpotLensMat: THREE.MeshStandardMaterial | null = null;

    const ensureBoothMaterials = () => {
      if (!sharedBoothWoodMat) {
        sharedBoothWoodMat = new THREE.MeshStandardMaterial({
          map: createBoothWoodTexture(),
          roughness: 0.62,
          metalness: 0.05,
        });
        sharedBoothLatticeMat = new THREE.MeshStandardMaterial({
          map: createCarvedLatticeSideTexture(),
          roughness: 0.72,
          metalness: 0.12,
        });
        sharedBoothDarkMat = new THREE.MeshStandardMaterial({
          color: 0x181c22,
          roughness: 0.42,
          metalness: 0.55,
        });
        sharedBoothRopeMat = new THREE.MeshStandardMaterial({
          color: 0x4b4238,
          roughness: 0.88,
          metalness: 0.04,
        });
        sharedSpotLensMat = new THREE.MeshStandardMaterial({
          color: 0xfffbeb,
          emissive: 0xfef3c7,
          emissiveIntensity: 1.6,
          roughness: 0.2,
        });
      }
    };

    const build3DBoothFrame = (bayGroup: THREE.Group, finalW: number, finalH: number): number => {
      ensureBoothMaterials();
      const stageH = 0.16;
      const stageD = 1.16;
      const stageW = finalW + 0.92;
      const cabinetD = 0.26;
      const cabinetW = finalW * 0.9;
      const cabinetH = finalH * 0.87;

      // 1. Protruding Teak Wooden Floor Stage Deck resting flush on terminal ceramic floor (y = 0)
      const stageDeck = new THREE.Mesh(
        new THREE.BoxGeometry(stageW, stageH, stageD),
        sharedBoothWoodMat!
      );
      stageDeck.position.set(0, stageH / 2, stageD / 2);
      stageDeck.castShadow = true;
      stageDeck.receiveShadow = true;
      bayGroup.add(stageDeck);

      // Subtle dark recessed toe-kick shadow strip under front/sides of deck
      const toeKick = new THREE.Mesh(
        new THREE.BoxGeometry(stageW - 0.1, 0.03, stageD - 0.06),
        sharedBoothDarkMat!
      );
      toeKick.position.set(0, 0.015, stageD / 2);
      bayGroup.add(toeKick);

      // 2. 3D Architectural Backing Cabinet with Carved Charcoal Geometric Lattice Side Returns
      const cabinetMats = [
        sharedBoothLatticeMat!, // +X (right side visible at angle)
        sharedBoothLatticeMat!, // -X (left side visible at angle)
        sharedBoothDarkMat!,    // +Y top
        sharedBoothDarkMat!,    // -Y bottom
        sharedBoothDarkMat!,    // +Z front (covered by mural)
        sharedBoothDarkMat!,    // -Z rear against wall
      ];
      const cabinetBox = new THREE.Mesh(
        new THREE.BoxGeometry(cabinetW, cabinetH, cabinetD),
        cabinetMats
      );
      cabinetBox.position.set(0, stageH + cabinetH / 2, cabinetD / 2);
      cabinetBox.castShadow = true;
      cabinetBox.receiveShadow = true;
      bayGroup.add(cabinetBox);

      // 3. 4x Square Teak Corner Stanchion Posts & Draped Side Ropes (matching front & side references)
      const postH = 0.56;
      const postGeo = new THREE.BoxGeometry(0.072, postH, 0.072);
      const halfSpanX = stageW / 2 - 0.14;
      const rearPostX = stageW / 2 - 0.28;
      const frontPostZ = stageD - 0.11;
      const rearPostZ = cabinetD + 0.08;

      [-1, 1].forEach((side) => {
        const frontPost = new THREE.Mesh(postGeo, sharedBoothWoodMat!);
        frontPost.position.set(side * halfSpanX, stageH + postH / 2, frontPostZ);
        frontPost.castShadow = true;
        frontPost.receiveShadow = true;

        const rearPost = new THREE.Mesh(postGeo, sharedBoothWoodMat!);
        rearPost.position.set(side * rearPostX, stageH + postH / 2, rearPostZ);
        rearPost.castShadow = true;
        rearPost.receiveShadow = true;

        // Catenary braided cord sagging gently between rear and front posts
        const pStart = new THREE.Vector3(side * rearPostX, stageH + postH - 0.12, rearPostZ);
        const pEnd = new THREE.Vector3(side * halfSpanX, stageH + postH - 0.12, frontPostZ);
        const pMid = new THREE.Vector3(
          (pStart.x + pEnd.x) * 0.5,
          stageH + postH - 0.27,
          (pStart.z + pEnd.z) * 0.5
        );
        const ropeCurve = new THREE.QuadraticBezierCurve3(pStart, pMid, pEnd);
        const ropeMesh = new THREE.Mesh(
          new THREE.TubeGeometry(ropeCurve, 14, 0.011, 7, false),
          sharedBoothRopeMat!
        );
        bayGroup.add(frontPost, rearPost, ropeMesh);
      });

      // 4. 4x Matte-Black Top Exhibition Gooseneck Spotlights angled onto the display
      const spotXs = [-0.41, -0.17, 0.19, 0.41];
      const spotY = stageH + cabinetH + 0.03;
      const armGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8);
      const hoodGeo = new THREE.CylinderGeometry(0.036, 0.026, 0.11, 12);
      const lensGeo = new THREE.CircleGeometry(0.031, 12);
      for (const nx of spotXs) {
        const spotGroup = new THREE.Group();
        spotGroup.position.set(nx * finalW, spotY, cabinetD * 0.72);

        const arm = new THREE.Mesh(armGeo, sharedBoothDarkMat!);
        arm.rotation.x = Math.PI / 2 - 0.22;
        arm.position.set(0, 0.05, 0.2);

        const hood = new THREE.Mesh(hoodGeo, sharedBoothDarkMat!);
        hood.rotation.x = Math.PI / 2 + 0.55;
        hood.position.set(0, 0.07, 0.41);

        const lens = new THREE.Mesh(lensGeo, sharedSpotLensMat!);
        lens.rotation.x = Math.PI / 2 + 0.55;
        lens.position.set(0, 0.025, 0.435);

        spotGroup.add(arm, hood, lens);
        bayGroup.add(spotGroup);
      }

      return stageH;
    };

    const processImageToTexture = (
      img: HTMLImageElement,
      removeWhiteBg: boolean,
      crop?: CropRect
    ): { texture: THREE.CanvasTexture; aspect: number } => {
      const srcL = Math.round((crop?.left ?? 0) * img.naturalWidth);
      const srcR = Math.round((crop?.right ?? 1) * img.naturalWidth);
      const srcT = Math.round((crop?.top ?? 0) * img.naturalHeight);
      const srcB = Math.round((crop?.bottom ?? 1) * img.naturalHeight);
      const srcW = Math.max(1, srcR - srcL);
      const srcH = Math.max(1, srcB - srcT);

      const maxTexW = 1600;
      const scale = Math.min(1, maxTexW / srcW);
      const w = Math.max(1, Math.round(srcW * scale));
      const h = Math.max(1, Math.round(srcH * scale));

      const workCanvas = document.createElement('canvas');
      workCanvas.width = w;
      workCanvas.height = h;
      const wctx = workCanvas.getContext('2d', { willReadFrequently: removeWhiteBg })!;
      wctx.drawImage(img, srcL, srcT, srcW, srcH, 0, 0, w, h);

      let outCanvas = workCanvas;

      if (removeWhiteBg) {
        const imgData = wctx.getImageData(0, 0, w, h);
        const data = imgData.data;
        const total = w * h;
        const visited = new Uint8Array(total);
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;

        const isBgWhite = (idx: number): boolean => {
          const o = idx * 4;
          const r = data[o];
          const g = data[o + 1];
          const b = data[o + 2];
          if (r < 236 || g < 236 || b < 236) return false;
          const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
          const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
          return maxC - minC <= 18;
        };

        const enqueue = (idx: number) => {
          if (visited[idx]) return;
          if (!isBgWhite(idx)) return;
          visited[idx] = 1;
          queue[tail++] = idx;
        };

        // Seed flood-fill strictly from outer border so interior white text/badges stay 100% opaque
        for (let x = 0; x < w; x++) {
          enqueue(x);
          enqueue((h - 1) * w + x);
        }
        for (let y = 1; y < h - 1; y++) {
          enqueue(y * w);
          enqueue(y * w + (w - 1));
        }

        while (head < tail) {
          const cur = queue[head++];
          data[cur * 4 + 3] = 0;
          const cx = cur % w;
          const cy = (cur - cx) / w;
          if (cx > 0) enqueue(cur - 1);
          if (cx < w - 1) enqueue(cur + 1);
          if (cy > 0) enqueue(cur - w);
          if (cy < h - 1) enqueue(cur + w);
        }

        // Soft 1-pixel edge de-fringe around cleared border to prevent bright white halo
        for (let y = 1; y < h - 1; y++) {
          const row = y * w;
          for (let x = 1; x < w - 1; x++) {
            const idx = row + x;
            if (visited[idx]) continue;
            if (
              visited[idx - 1] ||
              visited[idx + 1] ||
              visited[idx - w] ||
              visited[idx + w]
            ) {
              const o = idx * 4;
              const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
              if (lum > 210) {
                const softA = Math.max(0, Math.min(255, Math.round((255 - lum) * 5.2)));
                data[o + 3] = Math.min(data[o + 3], softA);
              }
            }
          }
        }

        wctx.putImageData(imgData, 0, 0);

        // Compute tight bounding box of non-transparent display artwork for exact floor/stage alignment
        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
        for (let y = 0; y < h; y++) {
          const row = y * w;
          for (let x = 0; x < w; x++) {
            if (data[(row + x) * 4 + 3] > 24) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        if (maxX > minX && maxY > minY) {
          const pad = 3;
          const sx = Math.max(0, minX - pad);
          const sy = Math.max(0, minY - pad);
          const cw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
          const ch = Math.min(h - sy, maxY - minY + 1 + pad * 2);
          const cropCanvas = document.createElement('canvas');
          cropCanvas.width = cw;
          cropCanvas.height = ch;
          const cctx = cropCanvas.getContext('2d')!;
          cctx.drawImage(workCanvas, sx, sy, cw, ch, 0, 0, cw, ch);
          outCanvas = cropCanvas;
        }
      }

      const texture = new THREE.CanvasTexture(outCanvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, maxAniso);
      texture.needsUpdate = true;
      return { texture, aspect: outCanvas.width / Math.max(1, outCanvas.height) };
    };

    for (const art of artworks) {
      const slot = baySlots[art.bayId];
      if (!slot) continue;

      const bayGroup = new THREE.Group();
      bayGroup.position.set(slot.x, 0, slot.zCenter);
      bayGroup.rotation.y = slot.rotY;

      const targetW = slot.maxWidth * (art.widthScale ?? 0.96);
      const initH = Math.min(slot.maxHeight, targetW / 1.75);

      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.5,
        metalness: 0.04,
        transparent: Boolean(art.removeWhiteBg),
        alphaTest: art.removeWhiteBg ? 0.12 : 0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });

      const panelMesh = new THREE.Mesh(new THREE.PlaneGeometry(targetW, initH), mat);
      panelMesh.position.set(
        0,
        art.mountStyle === 'floor' ? initH / 2 + 0.01 : (art.centerY ?? 2.65),
        art.mountStyle === 'booth3d' ? 0.275 : 0
      );
      panelMesh.receiveShadow = true;
      panelMesh.visible = false; // Show cleanly once image texture finishes loading
      bayGroup.add(panelMesh);

      this.scene.add(bayGroup);
      this.registerCullable(bayGroup, slot.x, initH * 0.5, slot.zCenter, Math.max(targetW, initH) * 0.65);

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (this.disposed) return;
        const { texture, aspect } = processImageToTexture(img, Boolean(art.removeWhiteBg), art.crop);
        let finalW = targetW;
        let finalH = finalW / aspect;
        if (finalH > slot.maxHeight) {
          finalH = slot.maxHeight;
          finalW = finalH * aspect;
        }
        panelMesh.geometry.dispose();
        panelMesh.geometry = new THREE.PlaneGeometry(finalW, finalH);

        if (art.mountStyle === 'booth3d') {
          const stageH = build3DBoothFrame(bayGroup, finalW, finalH);
          panelMesh.position.set(0, stageH + finalH / 2 - 0.02, 0.272);
        } else {
          panelMesh.position.y =
            art.mountStyle === 'floor' ? finalH / 2 + 0.01 : (art.centerY ?? 2.65);
        }

        mat.map = texture;
        mat.emissiveMap = texture;
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = 0.14;
        mat.needsUpdate = true;
        panelMesh.visible = true;
      };
      img.src = art.imageUrl;
    }
  }

  private applyLightingState(): void {
    const isNight = this.timeOfDay === 'night';
    const indoorCircuits: LightCircuitId[] = ['lobby_concourse', 'scp_baggage', 'restricted_server', 'toc'];
    const activeIndoorCount = indoorCircuits.filter((id) => this.lightCircuits[id]).length;
    const indoorRatio = activeIndoorCount / indoorCircuits.length;

    // 1. Sky, Near-Clarity Horizon Fog & Night Starfield/Moon
    const skyHex = isNight ? 0x060d1c : 0xcbd9e8;
    (this.scene.background as THREE.Color).setHex(skyHex);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(skyHex);
      this.scene.fog.near = isNight ? NIGHT_FOG_NEAR : DAY_FOG_NEAR;
      this.scene.fog.far = isNight ? NIGHT_FOG_FAR : DAY_FOG_FAR;
    }
    if (this.nightSkyGroup) {
      this.nightSkyGroup.visible = isNight;
      if (isNight) {
        this.nightSkyGroup.position.copy(this.camera.position);
      }
    }

    // 2. Main Global Sky & Sun/Moon Rig + Environment IBL Intensity
    if (isNight) {
      this.hemiLight.color.setHex(0x1e3a5f);
      this.hemiLight.groundColor.setHex(0x0b1220);
      this.hemiLight.intensity = 0.24 + indoorRatio * 0.22;

      this.keyLight.color.setHex(0x93c5fd);
      this.keyLight.intensity = 0.36;

      this.fillLight.color.setHex(0x1e293b);
      this.fillLight.intensity = 0.16;

      this.renderer.toneMappingExposure = 0.96;
      this.scene.environmentIntensity = 0.16 + indoorRatio * 0.34;
    } else {
      this.hemiLight.color.setHex(0xdbeafe);
      this.hemiLight.groundColor.setHex(0x94a3b8);
      this.hemiLight.intensity = 0.72 + indoorRatio * 0.22;

      this.keyLight.color.setHex(0xfff7ed);
      this.keyLight.intensity = 1.45;

      this.fillLight.color.setHex(0xbfdbfe);
      this.fillLight.intensity = 0.55;

      this.renderer.toneMappingExposure = 1.08;
      this.scene.environmentIntensity = 0.76 + indoorRatio * 0.24;
    }

    // 3. Per-Circuit Indoor Luminaires & PointLights
    (Object.keys(this.lightCircuits) as LightCircuitId[]).forEach((circuitId) => {
      const isOn = this.lightCircuits[circuitId];
      const mats = this.circuitPanelMats.get(circuitId);
      if (mats) {
        mats.forEach((m) => {
          m.emissiveIntensity = isOn ? (isNight ? 1.45 : 0.72) : 0.02;
          m.color.setHex(isOn ? 0xffffff : 0x64748b);
        });
      }

      const lights = this.circuitLights.get(circuitId);
      if (lights) {
        const targetIntensity = !isOn
          ? 0
          : circuitId === 'exterior'
            ? isNight
              ? 28
              : 5
            : isNight
              ? 36
              : 9;
        lights.forEach((l) => {
          l.userData.baseIntensity = targetIntensity;
          l.intensity = targetIntensity;
          l.visible = targetIntensity > 0;
        });
      }

      // Sync physical 3D wall switch rockers & pilot LEDs
      const rockers = this.wallSwitchRockers.get(circuitId);
      if (rockers) {
        rockers.forEach(({ rocker, ledMat }) => {
          rocker.rotation.x = isOn ? -0.24 : 0.24;
          ledMat.color.setHex(isOn ? 0x10b981 : 0xf97316);
          ledMat.emissive.setHex(isOn ? 0x10b981 : 0xf97316);
          ledMat.emissiveIntensity = isNight ? 1.85 : 1.15;
        });
      }
    });

    // 4. Exterior Golden LED Coves & Bollards
    if (this.exteriorCoveLedMat) {
      const extOn = this.lightCircuits.exterior;
      this.exteriorCoveLedMat.emissiveIntensity = extOn ? (isNight ? 2.45 : 1.55) : 0.05;
      this.exteriorCoveLedMat.color.setHex(extOn ? 0xfef3c7 : 0x475569);
    }

    // 5. Mezzanine Deck overhead lights
    this.mezzanineStructure?.setNightMode(isNight);

    // Re-evaluate distance light & mesh culling after Day/Night or switchboard updates
    this.updateViewDistanceCulling(true);
  }

  private registerCullable(object: THREE.Object3D, x: number, y: number, z: number, radius: number): void {
    this.cullableEntries.push({ object, x, y, z, radius });
  }

  private isObjectTreeVisible(obj: THREE.Object3D): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  private getVisibleInteractiveRoots(): THREE.Object3D[] {
    this.visibleInteractiveRoots.length = 0;
    for (let i = 0; i < this.interactiveRoots.length; i++) {
      const root = this.interactiveRoots[i];
      if (root.visible) {
        this.visibleInteractiveRoots.push(root);
      }
    }
    return this.visibleInteractiveRoots;
  }

  private updateViewDistanceCulling(force = false): void {
    const cx = this.camera.position.x;
    const cy = this.camera.position.y;
    const cz = this.camera.position.z;

    if (!force) {
      const mdx = cx - this.lastCullCamPos.x;
      const mdy = cy - this.lastCullCamPos.y;
      const mdz = cz - this.lastCullCamPos.z;
      if (mdx * mdx + mdy * mdy + mdz * mdz < 0.025) {
        return;
      }
    }
    this.lastCullCamPos.set(cx, cy, cz);

    const fogFar = this.timeOfDay === 'night' ? NIGHT_FOG_FAR : DAY_FOG_FAR;

    // 1. Hide distant detailed geometry strictly beyond full fog-obscurity distance (zero visual pop-in, high FPS)
    for (let i = 0; i < this.cullableEntries.length; i++) {
      const entry = this.cullableEntries[i];
      const dx = entry.x - cx;
      const dy = entry.y - cy;
      const dz = entry.z - cz;
      const maxDist = fogFar + entry.radius + 1.0;
      const shouldBeVisible = dx * dx + dy * dy + dz * dz <= maxDist * maxDist;
      if (entry.object.visible !== shouldBeVisible) {
        entry.object.visible = shouldBeVisible;
      }
    }

    // Clear hover state if hovered target moved beyond visible distance
    if (this.hoveredObject && !this.isObjectTreeVisible(this.hoveredObject)) {
      this.setHoveredObject(null);
      this.callbacks.onHoverTelemetry(null);
    }

    // 2. Smoothly fade and disable far PointLights to slash per-pixel PBR shading cost
    const lightFadeStart = fogFar - 14.0;
    const lightFadeEnd = fogFar + 2.0;
    const lightFadeSpan = lightFadeEnd - lightFadeStart;
    this.circuitLights.forEach((lights) => {
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i];
        const baseIntensity = (l.userData.baseIntensity as number) ?? 0;
        if (baseIntensity <= 0) {
          l.visible = false;
          l.intensity = 0;
          continue;
        }
        const dx = l.position.x - cx;
        const dz = l.position.z - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq >= lightFadeEnd * lightFadeEnd) {
          l.visible = false;
          l.intensity = 0;
        } else if (distSq <= lightFadeStart * lightFadeStart) {
          l.visible = true;
          l.intensity = baseIntensity;
        } else {
          const dist = Math.sqrt(distSq);
          const falloff = 1 - (dist - lightFadeStart) / lightFadeSpan;
          l.visible = true;
          l.intensity = baseIntensity * falloff;
        }
      }
    });

    // 3. Keep directional shadow frustum anchored tightly near the viewer for razor-sharp close shadows
    if (!this.isSoftwareGl && this.keyLight) {
      const anchorX = Math.round(cx);
      const anchorZ = Math.round(cz);
      if (anchorX !== this.lastShadowAnchorX || anchorZ !== this.lastShadowAnchorZ) {
        this.lastShadowAnchorX = anchorX;
        this.lastShadowAnchorZ = anchorZ;
        this.keyLight.target.position.set(anchorX, 0, anchorZ);
        this.keyLight.position.set(anchorX + 12, 22, anchorZ + 14);
        this.keyLight.target.updateMatrixWorld();
      }
    }
  }

  // ==================== PUBLIC CONTROLS ====================

  private getVideotronRenderContext(): MilestoneRenderContext {
    const switchesOnCount = Object.values(this.lightCircuits).filter(Boolean).length;
    return {
      isNight: this.timeOfDay === 'night',
      activeLayer: this.activeLayerFilter,
      pasActive: this.pasBroadcastMode !== 'idle',
      switchesOnCount,
      hdmiConnected: this.windowsDesktopState.hdmiConnected,
      active3DCamId: this.activeCameraPovId,
      ptzZoom: this.windowsDesktopState.milestoneZoom,
      ptzPanX: this.windowsDesktopState.milestonePanX,
      ptzPanY: this.windowsDesktopState.milestonePanY,
    };
  }

  public setTimeOfDay(mode: TimeOfDayMode): void {
    this.timeOfDay = mode;
    this.applyLightingState();
    const elapsed = this.clock.getElapsedTime();
    this.lastVideotronDrawSec = elapsed;
    this.mezzanineStructure?.updateVideotronScreen(
      this.windowsDesktopState,
      elapsed,
      this.getVideotronRenderContext(),
      true
    );
  }

  public setLightCircuits(state: LightCircuitState): void {
    this.lightCircuits = { ...state };
    this.applyLightingState();
    const elapsed = this.clock.getElapsedTime();
    this.lastVideotronDrawSec = elapsed;
    this.mezzanineStructure?.updateVideotronScreen(
      this.windowsDesktopState,
      elapsed,
      this.getVideotronRenderContext(),
      true
    );
  }

  public setPasBroadcastState(activeZones: ZoneId[], mode: PasBroadcastMode | 'idle'): void {
    this.pasActiveZones = new Set(mode === 'idle' ? [] : activeZones);
    this.pasBroadcastMode = mode;

    const isEmergency = mode === 'emergency';
    const activeColorHex = isEmergency ? 0xef4444 : 0x38bdf8;

    this.pasZoneSpeakers.forEach((handles, zoneId) => {
      const isZoneActive = this.pasActiveZones.has(zoneId);
      handles.forEach((spk) => {
        if (!isZoneActive) {
          spk.waveRing.visible = false;
          spk.waveRing.scale.setScalar(1);
          spk.statusLedMat.color.setHex(0x10b981);
          spk.statusLedMat.emissive.setHex(0x10b981);
          spk.statusLedMat.emissiveIntensity = 0.35;
        } else {
          spk.waveRing.visible = true;
          const waveMat = spk.waveRing.material as THREE.MeshBasicMaterial;
          waveMat.color.setHex(activeColorHex);
          spk.statusLedMat.color.setHex(activeColorHex);
          spk.statusLedMat.emissive.setHex(activeColorHex);
          spk.statusLedMat.emissiveIntensity = 1.65;
        }
      });
    });

    const elapsed = this.clock.getElapsedTime();
    this.lastVideotronDrawSec = elapsed;
    this.mezzanineStructure?.updateVideotronScreen(
      this.windowsDesktopState,
      elapsed,
      this.getVideotronRenderContext()
    );
  }

  public rideElevator(targetFloor?: FloorLevel, onComplete?: () => void): void {
    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }
    this.clearTourState();
    this.clearSeatedState();
    this.clearCameraPovState();
    this.clearVideotronFocusState();

    const toFloor: FloorLevel = targetFloor ?? (this.currentFloor === 'L1' ? 'L2' : 'L1');
    if (this.currentFloor === toFloor && !this.elevatorRide?.active) {
      if (onComplete) {
        onComplete();
      } else if (toFloor === 'L2') {
        this.startCameraTransition(
          { x: 0, y: MEZZANINE_EYE_Y, z: 13.4 },
          { x: 0, y: 5.8, z: -7.5 },
          0
        );
      } else {
        const zone = ZONE_MAP[this.activeZoneId] ?? ZONE_MAP.lobby;
        this.startCameraTransition(zone.cameraPosition, zone.cameraTarget, 0);
      }
      return;
    }

    const fromFloor: FloorLevel = toFloor === 'L2' ? 'L1' : 'L2';
    this.transitionActive = false;
    this.transitionArcBoost = 0;
    this.currentFloor = toFloor;
    this.callbacks.onFloorChange?.(toFloor);

    this.elevatorRide = {
      active: true,
      fromFloor,
      toFloor,
      elapsed: 0,
      startCamPos: this.camera.position.clone(),
      startYaw: this.yaw,
      startPitch: this.pitch,
      onComplete,
    };
  }

  public setWindowsDesktopState(state: WindowsDesktopState): void {
    this.windowsDesktopState = state;
    const elapsed = this.clock.getElapsedTime();
    this.lastVideotronDrawSec = elapsed;
    this.mezzanineStructure?.updateVideotronScreen(
      state,
      elapsed,
      this.getVideotronRenderContext(),
      true
    );
  }

  public setVideotronLinkHighlight(active: boolean): void {
    this.mezzanineStructure?.setLinkHighlight(active);
  }

  private clearVideotronFocusState(): void {
    if (this.videotronFocusMode) {
      this.videotronFocusMode = false;
      this.savedPreVideotronPose = null;
      this.targetFov = 58;
      this.callbacks.onVideotronFocusChange?.(false);
    }
  }

  private enterVideotronFocusPose(): void {
    if (!this.videotronFocusMode) {
      this.savedPreVideotronPose = {
        pos: this.camera.position.clone(),
        yaw: this.yaw,
        pitch: this.pitch,
        floor: 'L2',
        fov: this.targetFov,
      };
    }
    this.videotronFocusMode = true;
    this.currentFloor = 'L2';
    this.callbacks.onFloorChange?.('L2');
    this.callbacks.onVideotronFocusChange?.(true);
    this.targetFov = 52;
    this.startCameraTransition(
      { x: 0, y: 9.85, z: -1.75 },
      { x: 0, y: 9.85, z: -11.2 },
      0
    );
  }

  private clearHologramFocusState(): void {
    if (this.hologramFocusMode) {
      this.hologramFocusMode = false;
      this.savedPreHologramPose = null;
      this.targetFov = 58;
      this.callbacks.onHologramFocusChange?.(false);
    }
  }

  private enterHologramFocusPose(preset: MezzaninePresetId): void {
    if (preset === 'l1_videotron') {
      this.clearHologramFocusState();
      this.setFloorLevel('L1');
      return;
    }
    if (!this.hologramFocusMode) {
      this.savedPreHologramPose = {
        pos: this.camera.position.clone(),
        yaw: this.yaw,
        pitch: this.pitch,
        floor: 'L2',
        fov: this.targetFov,
      };
    }
    this.hologramFocusMode = true;
    this.currentFloor = 'L2';
    this.callbacks.onFloorChange?.('L2');
    this.callbacks.onHologramFocusChange?.(true);
    useMezzanineStore.getState().setCameraPreset(preset);
    const pose = getHologramCameraPose(preset);
    this.targetFov = preset === 'l2_overview' ? 54 : 46;
    this.startCameraTransition(pose.pos, pose.lookAt, 0);
  }

  public focusHologramStation(preset: MezzaninePresetId = 'l2_overview'): void {
    if (preset === 'l1_videotron') {
      this.clearHologramFocusState();
      this.setFloorLevel('L1');
      return;
    }
    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }
    this.clearTourState();
    this.clearSeatedState();
    this.clearCameraPovState();
    this.clearVideotronFocusState();

    if (this.currentFloor !== 'L2') {
      this.rideElevator('L2', () => this.enterHologramFocusPose(preset));
      return;
    }
    this.elevatorRide = null;
    this.elevatorCabinY = MEZZANINE_TOP_Y;
    this.elevatorDoorL1Open = 0;
    this.elevatorDoorL2Open = 0;
    this.mezzanineStructure?.setElevatorPose(this.elevatorCabinY, 0, 0);
    this.enterHologramFocusPose(preset);
  }

  public exitHologramFocus(): void {
    if (!this.hologramFocusMode) return;
    const saved = this.savedPreHologramPose;
    this.hologramFocusMode = false;
    this.savedPreHologramPose = null;
    this.targetFov = saved?.fov ?? 58;
    this.callbacks.onHologramFocusChange?.(false);

    if (saved) {
      this.currentFloor = saved.floor;
      this.callbacks.onFloorChange?.(saved.floor);
      this.startCameraTransition(
        { x: saved.pos.x, y: saved.pos.y, z: saved.pos.z },
        undefined,
        0.25
      );
      this.transitionGoalYaw = saved.yaw;
      this.transitionGoalPitch = saved.pitch;
      this.transitionWithLook = true;
    }
  }

  public focusVideotronScreen(): void {
    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }
    this.clearTourState();
    this.clearSeatedState();
    this.clearCameraPovState();
    this.clearHologramFocusState();

    if (this.currentFloor !== 'L2') {
      this.rideElevator('L2', () => this.enterVideotronFocusPose());
      return;
    }
    this.elevatorRide = null;
    this.enterVideotronFocusPose();
  }

  public exitVideotronFocus(): void {
    if (!this.videotronFocusMode) return;
    const saved = this.savedPreVideotronPose;
    this.videotronFocusMode = false;
    this.savedPreVideotronPose = null;
    this.targetFov = saved?.fov ?? 58;
    this.callbacks.onVideotronFocusChange?.(false);

    if (saved) {
      this.currentFloor = saved.floor;
      this.callbacks.onFloorChange?.(saved.floor);
      this.startCameraTransition(
        { x: saved.pos.x, y: saved.pos.y, z: saved.pos.z },
        undefined,
        0.4
      );
      this.transitionGoalYaw = saved.yaw;
      this.transitionGoalPitch = saved.pitch;
      this.transitionWithLook = true;
    } else {
      this.focusMezzanineConsole(false);
    }
  }

  private clearCameraPovState(): void {
    if (this.activeCameraPovId !== null) {
      this.activeCameraPovId = null;
      this.targetFov = 58;
      this.savedPrePovPose = null;
      this.callbacks.onCameraPovChange?.(null);
    }
  }

  public jumpToCameraPov(camId: string, customPose?: CameraPov3D): void {
    const camDef = MILESTONE_CAMERAS.find((c) => c.id === camId);
    if (!camDef) return;
    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }
    this.clearTourState();
    this.clearSeatedState();
    this.clearVideotronFocusState();
    this.elevatorRide = null;

    if (this.activeCameraPovId === null) {
      this.savedPrePovPose = {
        pos: this.camera.position.clone(),
        yaw: this.yaw,
        pitch: this.pitch,
        floor: this.currentFloor,
        fov: this.targetFov,
      };
    }

    const pose = customPose ?? camDef.pov3D;
    const nextFloor: FloorLevel = pose.pos.y >= MEZZANINE_TOP_Y - 0.5 ? 'L2' : 'L1';
    this.currentFloor = nextFloor;
    this.callbacks.onFloorChange?.(nextFloor);

    this.activeCameraPovId = camDef.id;
    this.activeCameraBaseFov = pose.fov;
    this.targetFov = pose.fov;
    this.callbacks.onCameraPovChange?.(camDef.id);
    this.startCameraTransition(pose.pos, pose.lookAt, 0.2);

    const elapsed = this.clock.getElapsedTime();
    this.lastVideotronDrawSec = elapsed;
    this.mezzanineStructure?.updateVideotronScreen(
      this.windowsDesktopState,
      elapsed,
      this.getVideotronRenderContext(),
      true
    );
  }

  public setCameraPovZoom(zoom: number): void {
    if (!this.activeCameraPovId) return;
    this.targetFov = THREE.MathUtils.clamp(
      this.activeCameraBaseFov / Math.max(0.8, Math.min(2.8, zoom)),
      22,
      72
    );
  }

  public exitCameraPov(): void {
    if (this.activeCameraPovId === null) return;
    const saved = this.savedPrePovPose;
    this.activeCameraPovId = null;
    this.targetFov = saved?.fov ?? 58;
    this.savedPrePovPose = null;
    this.callbacks.onCameraPovChange?.(null);

    if (saved) {
      this.currentFloor = saved.floor;
      this.callbacks.onFloorChange?.(saved.floor);
      this.startCameraTransition(
        { x: saved.pos.x, y: saved.pos.y, z: saved.pos.z },
        undefined,
        0.5
      );
      this.transitionGoalYaw = saved.yaw;
      this.transitionGoalPitch = saved.pitch;
      this.transitionWithLook = true;
    } else {
      this.setFloorLevel(this.currentFloor);
    }

    const elapsed = this.clock.getElapsedTime();
    this.lastVideotronDrawSec = elapsed;
    this.mezzanineStructure?.updateVideotronScreen(
      this.windowsDesktopState,
      elapsed,
      this.getVideotronRenderContext(),
      true
    );
  }

  private clearSeatedState(): void {
    if (this.seatedChairId !== null) {
      this.seatedChairId = null;
      this.callbacks.onSeatedChairChange?.(null);
    }
  }

  private enterSeatedChairPose(
    chairId: MezzanineChairId,
    seatPos: { x: number; y: number; z: number },
    lookTarget: { x: number; y: number; z: number }
  ): void {
    this.currentFloor = 'L2';
    this.callbacks.onFloorChange?.('L2');
    this.seatedChairId = chairId;
    this.callbacks.onSeatedChairChange?.(chairId);
    this.startCameraTransition(seatPos, lookTarget, 0);
  }

  public sitInChair(
    chairId: MezzanineChairId,
    seatPos: { x: number; y: number; z: number },
    lookTarget: { x: number; y: number; z: number }
  ): void {
    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }
    this.clearTourState();
    this.clearCameraPovState();
    this.clearVideotronFocusState();

    if (this.currentFloor !== 'L2') {
      this.rideElevator('L2', () => this.enterSeatedChairPose(chairId, seatPos, lookTarget));
      return;
    }

    this.elevatorRide = null;
    this.elevatorCabinY = MEZZANINE_TOP_Y;
    this.elevatorDoorL1Open = 0;
    this.elevatorDoorL2Open = 0;
    this.mezzanineStructure?.setElevatorPose(this.elevatorCabinY, 0, 0);
    this.enterSeatedChairPose(chairId, seatPos, lookTarget);
  }

  public standUpFromChair(): void {
    if (this.seatedChairId === null) return;
    this.clearSeatedState();
    const standX = THREE.MathUtils.clamp(this.camera.position.x, -2.6, 2.6);
    this.startCameraTransition({
      x: standX,
      y: MEZZANINE_EYE_Y,
      z: 12.18,
    });
  }

  public focusMezzanineConsole(highlightLink = true): void {
    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }
    this.clearTourState();
    this.clearSeatedState();
    this.clearCameraPovState();
    this.clearVideotronFocusState();

    if (this.currentFloor !== 'L2') {
      this.rideElevator('L2', () => {
        this.mezzanineStructure?.setLinkHighlight(highlightLink);
        this.startCameraTransition(
          { x: 0, y: MEZZANINE_EYE_Y, z: 13.4 },
          { x: 0, y: 5.8, z: -7.5 },
          0
        );
      });
      return;
    }

    this.elevatorRide = null;
    this.elevatorCabinY = MEZZANINE_TOP_Y;
    this.elevatorDoorL1Open = 0;
    this.elevatorDoorL2Open = 0;
    this.mezzanineStructure?.setElevatorPose(this.elevatorCabinY, 0, 0);
    this.mezzanineStructure?.setLinkHighlight(highlightLink);

    this.currentFloor = 'L2';
    this.callbacks.onFloorChange?.('L2');
    this.startCameraTransition(
      { x: 0, y: MEZZANINE_EYE_Y, z: 13.4 },
      { x: 0, y: 5.8, z: -7.5 },
      0
    );
  }

  public setFloorLevel(floor: FloorLevel): void {
    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }
    this.clearTourState();
    this.clearSeatedState();
    this.clearCameraPovState();
    this.clearVideotronFocusState();
    this.clearHologramFocusState();

    // SOP: Crossing between Floor 1 and Floor 2 MUST use the Panoramic Glass Lift
    if (this.currentFloor !== floor) {
      this.rideElevator(
        floor,
        floor === 'L2'
          ? () =>
              this.startCameraTransition(
                { x: 0, y: MEZZANINE_EYE_Y, z: 13.4 },
                { x: 0, y: 5.8, z: -7.5 },
                0
              )
          : undefined
      );
      return;
    }

    this.elevatorRide = null;
    this.elevatorCabinY = floor === 'L2' ? MEZZANINE_TOP_Y : 0;
    this.elevatorDoorL1Open = 0;
    this.elevatorDoorL2Open = 0;
    this.mezzanineStructure?.setElevatorPose(this.elevatorCabinY, 0, 0);

    if (floor === 'L2') {
      this.startCameraTransition(
        { x: 0, y: MEZZANINE_EYE_Y, z: 13.4 },
        { x: 0, y: 5.8, z: -7.5 },
        0
      );
    } else {
      const zone = ZONE_MAP[this.activeZoneId] ?? ZONE_MAP.lobby;
      this.startCameraTransition(zone.cameraPosition, zone.cameraTarget, 0);
    }
  }

  private buildDynamicFloor1Tour(
    startPos: THREE.Vector3,
    startLook: THREE.Vector3,
    includeLiftAtEnd: boolean
  ): void {
    const waypoints: Array<{
      pos: [number, number, number];
      look: [number, number, number];
      zoneId: ZoneId;
      label_id: string;
      label_en: string;
    }> = [
      { pos: [0, 2.25, 22.0], look: [0, 2.5, 12.0], zoneId: 'lobby', label_id: 'Lobby & Gerbang Walk-In ElBan (L1)', label_en: 'Lobby & Walk-In ElBan Gate (L1)' },
      { pos: [-5.8, 2.25, 11.2], look: [-12.5, 1.45, 5.5], zoneId: 'scp', label_id: 'Area SCP & Mesin X-Ray (L1)', label_en: 'SCP & X-Ray Scanner Area (L1)' },
      { pos: [-6.2, 2.35, -1.5], look: [-12.8, 1.85, -7.5], zoneId: 'baggage', label_id: 'Baggage Claim & BIDS (L1)', label_en: 'Baggage Claim & BIDS (L1)' },
      { pos: [0.0, 2.45, -8.8], look: [0.0, 2.1, -17.5], zoneId: 'perimeter', label_id: 'Perimeter PIDS & Pos Radio (L1)', label_en: 'Perimeter PIDS & Radio Bay (L1)' },
      { pos: [6.8, 2.35, -3.5], look: [14.5, 1.6, -7.5], zoneId: 'server', label_id: 'Ruang Server & Rak 42U (L1)', label_en: 'Server Room & 42U Rack (L1)' },
      { pos: [3.4, 2.45, 2.2], look: [0.0, 2.2, -3.0], zoneId: 'concourse', label_id: 'Concourse, FIDS & PAS Audio (L1)', label_en: 'Concourse, FIDS & PAS Audio (L1)' },
      { pos: [6.6, 2.25, 12.6], look: [14.2, 1.55, 14.2], zoneId: 'toc', label_id: 'Ruang Evaluasi TOC (L1)', label_en: 'TOC Evaluation Room (L1)' },
    ];

    const safeStart = new THREE.Vector3(
      THREE.MathUtils.clamp(startPos.x, -20.5, 20.5),
      THREE.MathUtils.clamp(startPos.y, 1.7, 2.6),
      THREE.MathUtils.clamp(startPos.z, -15.5, 28.5)
    );

    let nearestIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < waypoints.length; i++) {
      const dx = safeStart.x - waypoints[i].pos[0];
      const dz = safeStart.z - waypoints[i].pos[2];
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        nearestIdx = i;
      }
    }

    const pts: THREE.Vector3[] = [];
    const looks: THREE.Vector3[] = [];
    const stages: Array<{ label_id: string; label_en: string; floor: FloorLevel; zoneId: ZoneId }> = [];

    const pushPt = (
      p: THREE.Vector3,
      l: THREE.Vector3,
      stage: { label_id: string; label_en: string; floor: FloorLevel; zoneId: ZoneId }
    ) => {
      if (pts.length > 0 && pts[pts.length - 1].distanceToSquared(p) < 0.35) {
        return;
      }
      pts.push(p);
      looks.push(l);
      stages.push(stage);
    };

    const firstWp = waypoints[nearestIdx];
    const firstStage = {
      label_id: firstWp.label_id,
      label_en: firstWp.label_en,
      floor: 'L1' as FloorLevel,
      zoneId: firstWp.zoneId,
    };
    pushPt(safeStart, startLook.clone(), firstStage);

    // Avoid crossing central FIDS island (x: -3.6..3.6, z: 10.1..11.1) when entering nearest waypoint
    if (bestDistSq > 5.0) {
      const targetX = firstWp.pos[0];
      const targetZ = firstWp.pos[2];
      if (
        (safeStart.z - 10.6) * (targetZ - 10.6) < 0 &&
        (Math.abs(safeStart.x) < 4.1 || Math.abs(targetX) < 4.1)
      ) {
        const sideX = safeStart.x < 0 || targetX < 0 ? -4.8 : 4.8;
        pushPt(
          new THREE.Vector3(sideX, 2.25, 10.6),
          new THREE.Vector3(targetX, 1.8, targetZ),
          firstStage
        );
      }
      pushPt(
        new THREE.Vector3(...firstWp.pos),
        new THREE.Vector3(...firstWp.look),
        firstStage
      );
    }

    for (let step = 1; step < waypoints.length; step++) {
      const prevIdx = (nearestIdx + step - 1) % waypoints.length;
      const idx = (nearestIdx + step) % waypoints.length;
      const wp = waypoints[idx];
      const stage = {
        label_id: wp.label_id,
        label_en: wp.label_en,
        floor: 'L1' as FloorLevel,
        zoneId: wp.zoneId,
      };
      // When wrapping from TOC (East-Front) to Lobby (Outside Gate), steer cleanly through the Walk-In Gate opening
      if (prevIdx === 6 && idx === 0) {
        pushPt(
          new THREE.Vector3(0.0, 2.25, 17.6),
          new THREE.Vector3(0.0, 2.6, 12.0),
          stage
        );
      }
      pushPt(new THREE.Vector3(...wp.pos), new THREE.Vector3(...wp.look), stage);
    }

    if (includeLiftAtEnd) {
      const lastIdx = (nearestIdx + waypoints.length - 1) % waypoints.length;
      const liftStage = {
        label_id: 'SOP 1: Berjalan Menuju Lift Kaca (L1)',
        label_en: 'SOP 1: Walking to Glass Lift (L1)',
        floor: 'L1' as FloorLevel,
        zoneId: 'lobby' as ZoneId,
      };
      const liftLook = new THREE.Vector3(LIFT_CENTER_X, 1.85, LIFT_CENTER_Z);

      if (lastIdx === 6) {
        pushPt(new THREE.Vector3(0.0, 1.95, 13.04), liftLook.clone(), liftStage);
      } else if (lastIdx === 0) {
        pushPt(new THREE.Vector3(-2.5, 2.0, 16.5), liftLook.clone(), liftStage);
      } else if (lastIdx === 2) {
        pushPt(new THREE.Vector3(-5.6, 2.0, 6.5), liftLook.clone(), liftStage);
      } else if (lastIdx === 3) {
        pushPt(new THREE.Vector3(-4.8, 2.1, 3.0), liftLook.clone(), liftStage);
        pushPt(new THREE.Vector3(-4.8, 1.85, 13.04), liftLook.clone(), liftStage);
      } else if (lastIdx === 4) {
        pushPt(new THREE.Vector3(4.5, 2.1, 6.5), new THREE.Vector3(0.0, 2.0, 12.0), liftStage);
        pushPt(new THREE.Vector3(0.5, 1.95, 13.04), liftLook.clone(), liftStage);
      } else if (lastIdx === 5) {
        pushPt(new THREE.Vector3(4.8, 2.1, 9.0), new THREE.Vector3(0.0, 2.0, 12.5), liftStage);
        pushPt(new THREE.Vector3(1.5, 1.95, 13.04), liftLook.clone(), liftStage);
      }
      pushPt(
        new THREE.Vector3(LIFT_PORTAL_X, 1.75, LIFT_CENTER_Z),
        new THREE.Vector3(LIFT_CENTER_X, 1.75, LIFT_CENTER_Z),
        liftStage
      );
    }

    if (pts.length < 2) {
      pts.push(new THREE.Vector3(0, 2.25, 14.0));
      looks.push(new THREE.Vector3(0, 2.2, 4.0));
      stages.push(firstStage);
    }

    this.tourPosCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);
    this.tourLookCurve = new THREE.CatmullRomCurve3(looks, false, 'catmullrom', 0.35);
    this.activeTourStages = stages;
    this.tourDuration = THREE.MathUtils.clamp(this.tourPosCurve.getLength() * 0.27, 16, 27);
  }

  private buildDynamicFloor2Tour(startPos: THREE.Vector3, startLook: THREE.Vector3): void {
    const safeStart = new THREE.Vector3(
      THREE.MathUtils.clamp(startPos.x, -21.2, 21.2),
      MEZZANINE_EYE_Y,
      THREE.MathUtils.clamp(startPos.z, -10.2, 16.0)
    );
    // Keep clear of 3-laptop console collider (|x| <= 3.1, z: 9.45..11.85) & lift shaft (x: -9.64..-7.16, z: 11.8..14.28)
    if (Math.abs(safeStart.x) <= 3.2 && safeStart.z >= 9.2 && safeStart.z < 12.2) {
      safeStart.z = 12.5;
    }
    if (safeStart.x > -10.0 && safeStart.x < -6.8 && safeStart.z > 11.4 && safeStart.z < 14.7) {
      safeStart.x = LIFT_PORTAL_X;
      safeStart.z = LIFT_CENTER_Z;
    }

    const pts: THREE.Vector3[] = [];
    const looks: THREE.Vector3[] = [];
    const stages: Array<{ label_id: string; label_en: string; floor: FloorLevel; zoneId: ZoneId }> = [];

    const stageConsole = {
      label_id: 'Mezanin U · Konsol Multi-Laptop & Videotron (L2)',
      label_en: 'U-Mezzanine · Multi-Laptop Console & Videotron (L2)',
      floor: 'L2' as FloorLevel,
      zoneId: 'concourse' as ZoneId,
    };
    const stageEast = {
      label_id: 'Sayap Timur Mezanin U (L2)',
      label_en: 'U-Mezzanine East Wing (L2)',
      floor: 'L2' as FloorLevel,
      zoneId: 'server' as ZoneId,
    };
    const stageWest = {
      label_id: 'Sayap Barat Mezanin U (L2)',
      label_en: 'U-Mezzanine West Wing (L2)',
      floor: 'L2' as FloorLevel,
      zoneId: 'scp' as ZoneId,
    };
    const stageLift = {
      label_id: 'SOP 1: Berjalan Menuju Lift Kaca (L2)',
      label_en: 'SOP 1: Walking to Glass Lift (L2)',
      floor: 'L2' as FloorLevel,
      zoneId: 'lobby' as ZoneId,
    };

    const pushPt = (
      p: THREE.Vector3,
      l: THREE.Vector3,
      stage: { label_id: string; label_en: string; floor: FloorLevel; zoneId: ZoneId }
    ) => {
      if (pts.length > 0 && pts[pts.length - 1].distanceToSquared(p) < 0.35) {
        return;
      }
      pts.push(p);
      looks.push(l);
      stages.push(stage);
    };

    const vtLook = new THREE.Vector3(0, 7.6, -11.2);
    const eastLook = new THREE.Vector3(8.0, 2.8, -5.0);
    const westLook = new THREE.Vector3(-8.0, 2.8, -4.0);
    const liftLook = new THREE.Vector3(LIFT_CENTER_X, MEZZANINE_EYE_Y, LIFT_CENTER_Z);

    const onEastWing = safeStart.x >= 15.5 && safeStart.z < 9.5;
    const onWestWing = safeStart.x <= -15.5 && safeStart.z < 9.5;
    const initialStage = onEastWing ? stageEast : onWestWing ? stageWest : stageConsole;

    pushPt(safeStart, startLook.clone(), initialStage);

    // Note: z = 15.4 clears BOTH the Console (z <= 11.85) and Lift Shaft (z <= 14.28) across the entire front bridge
    if (onEastWing) {
      pushPt(new THREE.Vector3(19.0, MEZZANINE_EYE_Y, 15.2), vtLook.clone(), stageEast);
      pushPt(new THREE.Vector3(0.0, MEZZANINE_EYE_Y, 15.2), vtLook.clone(), stageConsole);
      pushPt(new THREE.Vector3(-5.0, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageConsole);
      pushPt(new THREE.Vector3(-18.8, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-19.2, MEZZANINE_EYE_Y, -4.5), westLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-18.8, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-5.0, MEZZANINE_EYE_Y, 15.4), liftLook.clone(), stageLift);
    } else if (onWestWing) {
      pushPt(new THREE.Vector3(-18.8, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-5.0, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageConsole);
      pushPt(new THREE.Vector3(0.0, MEZZANINE_EYE_Y, 15.2), vtLook.clone(), stageConsole);
      pushPt(new THREE.Vector3(19.0, MEZZANINE_EYE_Y, 15.2), vtLook.clone(), stageEast);
      pushPt(new THREE.Vector3(19.2, MEZZANINE_EYE_Y, -4.5), eastLook.clone(), stageEast);
      pushPt(new THREE.Vector3(19.0, MEZZANINE_EYE_Y, 15.2), vtLook.clone(), stageEast);
      pushPt(new THREE.Vector3(0.0, MEZZANINE_EYE_Y, 13.4), vtLook.clone(), stageConsole);
    } else if (safeStart.x >= -3.5) {
      // Starting on center/east Front Bridge -> tour East Wing -> Center Console -> West Wing -> Lift L2
      if (safeStart.z < 12.8 && safeStart.x < 4.0) {
        pushPt(new THREE.Vector3(safeStart.x, MEZZANINE_EYE_Y, 13.6), vtLook.clone(), stageConsole);
      }
      pushPt(new THREE.Vector3(19.0, MEZZANINE_EYE_Y, 14.8), vtLook.clone(), stageEast);
      pushPt(new THREE.Vector3(19.2, MEZZANINE_EYE_Y, -4.5), eastLook.clone(), stageEast);
      pushPt(new THREE.Vector3(19.0, MEZZANINE_EYE_Y, 15.2), vtLook.clone(), stageEast);
      pushPt(new THREE.Vector3(0.0, MEZZANINE_EYE_Y, 15.2), vtLook.clone(), stageConsole);
      pushPt(new THREE.Vector3(-5.0, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageConsole);
      pushPt(new THREE.Vector3(-18.8, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-19.2, MEZZANINE_EYE_Y, -4.5), westLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-18.8, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-5.0, MEZZANINE_EYE_Y, 15.4), liftLook.clone(), stageLift);
    } else {
      // Starting on West side of Front Bridge -> clear Lift shaft -> tour West Wing -> Center Console -> East Wing -> Lift L2
      if (safeStart.x > -7.2) {
        pushPt(new THREE.Vector3(-5.0, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageWest);
      }
      pushPt(new THREE.Vector3(-18.8, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-19.2, MEZZANINE_EYE_Y, -4.5), westLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-18.8, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageWest);
      pushPt(new THREE.Vector3(-5.0, MEZZANINE_EYE_Y, 15.4), vtLook.clone(), stageConsole);
      pushPt(new THREE.Vector3(0.0, MEZZANINE_EYE_Y, 15.2), vtLook.clone(), stageConsole);
      pushPt(new THREE.Vector3(19.0, MEZZANINE_EYE_Y, 15.0), vtLook.clone(), stageEast);
      pushPt(new THREE.Vector3(19.2, MEZZANINE_EYE_Y, -4.5), eastLook.clone(), stageEast);
      pushPt(new THREE.Vector3(19.0, MEZZANINE_EYE_Y, 14.8), vtLook.clone(), stageEast);
      pushPt(new THREE.Vector3(0.0, MEZZANINE_EYE_Y, 13.4), vtLook.clone(), stageConsole);
    }

    pushPt(
      new THREE.Vector3(LIFT_PORTAL_X, MEZZANINE_EYE_Y, LIFT_CENTER_Z),
      liftLook.clone(),
      stageLift
    );

    this.tourPosCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);
    this.tourLookCurve = new THREE.CatmullRomCurve3(looks, false, 'catmullrom', 0.35);
    this.activeTourStages = stages;
    this.tourDuration = THREE.MathUtils.clamp(this.tourPosCurve.getLength() * 0.22, 11, 18);
  }

  private clearTourState(): void {
    if (this.tourActive) {
      this.tourActive = false;
      this.tourStartTimeMs = null;
      this.lastTourStageIdx = -1;
      this.callbacks.onTourStateChange?.(false);
    }
  }

  public startCinematicTour(): void {
    if (this.tourActive) return;

    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }

    // Resolve exact starting position & orientation from where the user currently is
    const startPos = this.camera.position.clone();
    let startFloor: FloorLevel =
      this.camera.position.y >= MEZZANINE_TOP_Y - 1.2 ? 'L2' : this.currentFloor;

    if (this.activeCameraPovId !== null && this.savedPrePovPose) {
      startPos.copy(this.savedPrePovPose.pos);
      this.yaw = this.savedPrePovPose.yaw;
      this.pitch = this.savedPrePovPose.pitch;
      this.camera.position.copy(startPos);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      startFloor = this.savedPrePovPose.floor;
    } else if (this.seatedChairId !== null) {
      startPos.set(THREE.MathUtils.clamp(this.camera.position.x, -2.6, 2.6), MEZZANINE_EYE_Y, 12.4);
      startFloor = 'L2';
    } else if (this.elevatorRide?.active && Math.abs(this.camera.position.x - LIFT_CENTER_X) < 1.5) {
      startFloor = this.currentFloor;
      startPos.set(
        LIFT_PORTAL_X,
        startFloor === 'L2' ? MEZZANINE_EYE_Y : 1.75,
        LIFT_CENTER_Z
      );
    }

    this.clearSeatedState();
    this.clearCameraPovState();
    this.clearVideotronFocusState();
    this.elevatorRide = null;
    this.transitionActive = false;
    this.targetFov = 58;

    this.camera.getWorldDirection(_lookDir);
    const startLook = startPos.clone().addScaledVector(_lookDir, 8.5);

    this.tourActive = true;
    this.tourProgress = 0;
    this.tourStartTimeMs = performance.now();
    this.tourPhaseStartMs = this.tourStartTimeMs;
    this.tourStartCamPos.copy(startPos);
    this.tourStartYaw = this.yaw;
    this.tourStartPitch = this.pitch;

    if (startFloor === 'L2') {
      this.currentFloor = 'L2';
      this.callbacks.onFloorChange?.('L2');
      this.tourReturnToL2AfterL1 = false;
      this.buildDynamicFloor2Tour(startPos, startLook);
      this.tourPhase = 'floor2_spline';
      this.lastTourStageIdx = 0;
      const firstStage = this.activeTourStages[0];
      if (firstStage) {
        this.callbacks.onTourStateChange?.(true, firstStage.label_id, firstStage.label_en);
      }
    } else {
      this.currentFloor = 'L1';
      this.callbacks.onFloorChange?.('L1');
      this.tourReturnToL2AfterL1 = true;
      this.buildDynamicFloor1Tour(startPos, startLook, true);
      this.tourPhase = 'floor1_spline';
      this.lastTourStageIdx = 0;
      const firstStage = this.activeTourStages[0];
      if (firstStage) {
        if (this.activeZoneId !== firstStage.zoneId) {
          this.activeZoneId = firstStage.zoneId;
          this.callbacks.onZoneChange(firstStage.zoneId);
        }
        this.callbacks.onTourStateChange?.(true, firstStage.label_id, firstStage.label_en);
      }
    }
  }

  public stopCinematicTour(snapToSafeFloor = true): void {
    if (this.introPlaying) {
      this.skipIntro();
      return;
    }
    if (!this.tourActive) return;
    this.tourActive = false;
    this.tourStartTimeMs = null;
    this.lastTourStageIdx = -1;
    this.elevatorDoorL1Open = 0;
    this.elevatorDoorL2Open = 0;
    this.callbacks.onTourStateChange?.(false);

    if (!snapToSafeFloor) return;

    const px = this.camera.position.x;
    const py = this.camera.position.y;
    const pz = this.camera.position.z;

    if (py >= MEZZANINE_TOP_Y - 1.2) {
      this.currentFloor = 'L2';
      this.callbacks.onFloorChange?.('L2');
      this.elevatorCabinY = MEZZANINE_TOP_Y;
      this.mezzanineStructure?.setElevatorPose(MEZZANINE_TOP_Y, 0, 0);
      if (this.mezzanineStructure?.isWalkableOnMezzanine(px, pz)) {
        this.startCameraTransition({ x: px, y: MEZZANINE_EYE_Y, z: pz }, undefined, 0);
      } else {
        this.startCameraTransition(
          { x: 0, y: MEZZANINE_EYE_Y, z: 13.4 },
          { x: 0, y: 7.4, z: -11.2 },
          0
        );
      }
    } else {
      this.currentFloor = 'L1';
      this.callbacks.onFloorChange?.('L1');
      this.elevatorCabinY = 0;
      this.mezzanineStructure?.setElevatorPose(0, 0, 0);
      if (this.isWalkablePoint(px, pz)) {
        this.startCameraTransition({ x: px, y: 1.75, z: pz }, undefined, 0);
        this.detectNearestZone();
      } else {
        this.startCameraTransition(
          { x: LIFT_PORTAL_X, y: 1.75, z: LIFT_CENTER_Z },
          { x: 0, y: 2.2, z: 2.0 },
          0
        );
      }
    }
  }

  public skipIntro(): void {
    if (!this.introPlaying) return;
    this.introPlaying = false;
    this.callbacks.onIntroStateChange(false);
    this.teleportToZone('lobby');
  }

  private glideToZoneOnL1(zoneId: ZoneId): void {
    const zone = ZONE_MAP[zoneId];
    if (!zone) return;
    this.currentFloor = 'L1';
    this.callbacks.onFloorChange?.('L1');
    this.startCameraTransition(zone.cameraPosition, zone.cameraTarget, 0);
    if (this.activeZoneId !== zoneId) {
      this.activeZoneId = zoneId;
      this.callbacks.onZoneChange(zoneId);
    }
  }

  public teleportToZone(zoneId: ZoneId): void {
    const zone = ZONE_MAP[zoneId];
    if (!zone) return;
    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }
    this.clearTourState();
    this.clearSeatedState();
    this.clearCameraPovState();
    this.clearVideotronFocusState();

    // SOP: Descending from Floor 2 to Floor 1 must use the Panoramic Glass Lift
    if (this.currentFloor !== 'L1') {
      this.rideElevator('L1', () => this.glideToZoneOnL1(zoneId));
      return;
    }

    this.elevatorRide = null;
    this.elevatorCabinY = 0;
    this.elevatorDoorL1Open = 0;
    this.elevatorDoorL2Open = 0;
    this.mezzanineStructure?.setElevatorPose(0, 0, 0);
    this.glideToZoneOnL1(zoneId);
  }

  private glideToEquipmentOnL1(systemId: SystemId): void {
    const sys = EQUIPMENT_SYSTEMS.find((s) => s.id === systemId);
    if (!sys) return;
    this.currentFloor = 'L1';
    this.callbacks.onFloorChange?.('L1');
    this.startCameraTransition(sys.inspectFocusPosition, sys.inspectFocusTarget, 0);
    if (this.activeZoneId !== sys.zoneId) {
      this.activeZoneId = sys.zoneId;
      this.callbacks.onZoneChange(sys.zoneId);
    }
  }

  public focusEquipmentSystem(systemId: SystemId): void {
    const sys = EQUIPMENT_SYSTEMS.find((s) => s.id === systemId);
    if (!sys) return;
    if (this.introPlaying) {
      this.introPlaying = false;
      this.callbacks.onIntroStateChange(false);
    }
    this.clearTourState();
    this.clearSeatedState();
    this.clearCameraPovState();
    this.clearVideotronFocusState();

    // SOP: Descending from Floor 2 to Floor 1 equipment must use the Panoramic Glass Lift
    if (this.currentFloor !== 'L1') {
      this.rideElevator('L1', () => this.glideToEquipmentOnL1(systemId));
      return;
    }

    this.elevatorRide = null;
    this.elevatorCabinY = 0;
    this.elevatorDoorL1Open = 0;
    this.elevatorDoorL2Open = 0;
    this.mezzanineStructure?.setElevatorPose(0, 0, 0);
    this.glideToEquipmentOnL1(systemId);
  }

  public setSubsystemLayerFilter(layer: SubsystemLayer | 'ALL'): void {
    this.activeLayerFilter = layer;
    this.equipmentUnits.forEach((unit) => {
      // Dim outer shells slightly when filtering internal subsystems
      unit.outerShellMeshes.forEach((m) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        if (layer === 'ALL') {
          mat.transparent = false;
          mat.opacity = 1;
        } else {
          mat.transparent = true;
          mat.opacity = 0.22;
        }
        mat.needsUpdate = true;
      });

      unit.subComponents.forEach((sub) => {
        const matches = layer === 'ALL' || sub.subsystemLayer === layer;
        sub.group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            const std = m as THREE.MeshStandardMaterial;
            if (!std || typeof std.opacity !== 'number') return;
            if (layer === 'ALL' || matches) {
              std.transparent = false;
              std.opacity = 1;
            } else {
              std.transparent = true;
              std.opacity = 0.16;
            }
            std.needsUpdate = true;
          });
        });
      });
    });

    const elapsed = this.clock.getElapsedTime();
    this.lastVideotronDrawSec = elapsed;
    this.mezzanineStructure?.updateVideotronScreen(
      this.windowsDesktopState,
      elapsed,
      this.getVideotronRenderContext()
    );
  }

  private startCameraTransition(
    pos: { x: number; y: number; z: number },
    lookAt?: { x: number; y: number; z: number },
    arcBoost = 0
  ): void {
    this.transitionStartPos.copy(this.camera.position);
    this.transitionArcBoost = arcBoost;
    this.transitionGoalPos.set(pos.x, pos.y, pos.z);
    if (lookAt) {
      const dx = lookAt.x - pos.x;
      const dy = lookAt.y - pos.y;
      const dz = lookAt.z - pos.z;
      const horiz = Math.sqrt(dx * dx + dz * dz);
      this.transitionGoalYaw = Math.atan2(-dx, -dz);
      this.transitionGoalPitch = THREE.MathUtils.clamp(Math.atan2(dy, horiz), -0.95, 0.55);
      this.transitionWithLook = true;
    } else {
      this.transitionWithLook = false;
    }
    this.transitionActive = true;
  }

  // ==================== INPUT & RAYCASTING ====================

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(width, height);
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0) return;
    if (this.introPlaying || this.tourActive) return;
    this.isDragging = true;
    this.dragMoved = false;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.transitionActive = false;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.disposed) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const insideCanvas =
      e.clientX >= rect.left &&
      e.clientX <= rect.right &&
      e.clientY >= rect.top &&
      e.clientY <= rect.bottom;

    if (this.isDragging) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this.dragMoved = true;
      this.yaw -= dx * 0.0042;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0036, -1.02, 1.15);
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.setHoveredObject(null);
      this.callbacks.onHoverTelemetry(null);
      return;
    }

    if (!insideCanvas || this.introPlaying || this.tourActive) {
      this.setHoveredObject(null);
      this.floorReticle.visible = false;
      return;
    }

    const now = performance.now();
    if (now - this.lastRaycastMs < 48) return;
    this.lastRaycastMs = now;

    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointerNdc, this.camera);

    const equipHits = this.raycaster.intersectObjects(this.getVisibleInteractiveRoots(), true);
    const firstEquipHit = equipHits.find((h) => h.distance < MAX_INTERACT_DIST && this.isObjectTreeVisible(h.object));
    if (firstEquipHit) {
      const hitObj = firstEquipHit.object;
      this.floorReticle.visible = false;
      this.renderer.domElement.style.cursor = 'pointer';
      this.setHoveredObject(this.resolveHoverTarget(hitObj));
      if (hitObj.userData.isElevatorControl) {
        this.callbacks.onHoverTelemetry({
          systemId: 'sys-fids-pas',
          elevatorFloorTarget: this.currentFloor === 'L1' ? 'L2' : 'L1',
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
      if (hitObj.userData.isGamingChair) {
        this.mezzanineStructure?.setLinkHighlight(false);
        this.callbacks.onHoverTelemetry({
          systemId: 'sys-fids-pas',
          gamingChairId: hitObj.userData.chairId as MezzanineChairId,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
      if (hitObj.userData.isWindowsVideotron) {
        const target = hitObj.userData.consoleTarget as HoverTelemetryData['consoleTarget'];
        this.mezzanineStructure?.setLinkHighlight(
          target === 'main-laptop' || target === 'videotron'
        );
        let uvActionLabel: string | undefined;
        if (hitObj.userData.isVideotronScreenSurface && firstEquipHit.uv) {
          const uvHit = evaluateVideotronUvInteraction(
            firstEquipHit.uv.x,
            firstEquipHit.uv.y,
            this.windowsDesktopState
          );
          if (uvHit.interactive) {
            uvActionLabel = uvHit.label_id;
          }
        }
        this.callbacks.onHoverTelemetry({
          systemId: 'sys-fids-pas',
          isWindowsVideotron: true,
          consoleTarget: target,
          uvActionLabel,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
      if (hitObj.userData.isHologramStation) {
        this.mezzanineStructure?.setLinkHighlight(false);
        this.callbacks.onHoverTelemetry({
          systemId: 'sys-fids-pas',
          isHologramStation: true,
          hologramTarget: (hitObj.userData.hologramTarget as HoverTelemetryData['hologramTarget']) ?? 'pad',
          holoSubPartId: hitObj.userData.holoSubPartId as string | undefined,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
      this.mezzanineStructure?.setLinkHighlight(false);
      if (hitObj.userData.lightSwitchCircuitId) {
        this.callbacks.onHoverTelemetry({
          systemId: 'sys-fids-pas',
          lightSwitchCircuitId: hitObj.userData.lightSwitchCircuitId as LightCircuitId,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
      if (hitObj.userData.isTocConsole) {
        this.callbacks.onHoverTelemetry({
          systemId: 'sys-fids-pas',
          zoneId: 'toc',
          isTocConsole: true,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
      if (hitObj.userData.isServerRackTwin) {
        this.callbacks.onHoverTelemetry({
          systemId: hitObj.userData.systemId ?? 'sys-cctv-pids',
          componentId: hitObj.userData.componentId,
          zoneId: 'server',
          isServerRackTwin: true,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
      if (hitObj.userData.cameraPovId) {
        this.callbacks.onHoverTelemetry({
          systemId: 'sys-cctv-pids',
          componentId: 'comp-cctv-cameras',
          cameraPovId: hitObj.userData.cameraPovId as string,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
      if (hitObj.userData.systemId) {
        this.callbacks.onHoverTelemetry({
          systemId: hitObj.userData.systemId,
          componentId: hitObj.userData.componentId,
          screenX: e.clientX,
          screenY: e.clientY,
        });
        return;
      }
    }

    this.mezzanineStructure?.setLinkHighlight(false);
    this.setHoveredObject(null);
    this.callbacks.onHoverTelemetry(null);

    // Check walkable floor hover for click-to-teleport reticle (L1 terminal floor or L2 U-shaped mezzanine floor)
    const floorTarget: THREE.Object3D =
      this.currentFloor === 'L2' && this.mezzanineStructure
        ? this.mezzanineStructure.deckGroup
        : this.floorMesh;
    const floorHits = this.raycaster.intersectObject(floorTarget, true);
    if (floorHits.length > 0 && floorHits[0].distance < MAX_INTERACT_DIST) {
      const pt = floorHits[0].point;
      if (this.isWalkablePoint(pt.x, pt.z)) {
        this.floorReticle.position.set(pt.x, this.currentFloor === 'L2' ? 6.83 : 0.03, pt.z);
        this.floorReticle.visible = true;
        this.renderer.domElement.style.cursor = 'pointer';
        return;
      }
    }
    this.floorReticle.visible = false;
    this.renderer.domElement.style.cursor = 'grab';
  }

  private resolveHoverTarget(hitObj: THREE.Object3D): THREE.Object3D | null {
    if (
      hitObj.userData.isElevatorControl ||
      hitObj.userData.isWindowsVideotron ||
      hitObj.userData.isGamingChair ||
      hitObj.userData.isHologramStation
    ) {
      return null;
    }
    if (hitObj.userData.lightSwitchCircuitId) {
      return hitObj;
    }
    let cur: THREE.Object3D | null = hitObj;
    let prev: THREE.Object3D | null = hitObj;
    while (cur) {
      if (this.interactiveRoots.includes(cur)) {
        if (cur.userData.isMultiItemGroup && prev && prev !== cur) {
          return prev;
        }
        return cur;
      }
      prev = cur;
      cur = cur.parent;
    }
    return null;
  }

  private setHoveredObject(next: THREE.Object3D | null): void {
    if (this.hoveredObject === next) return;
    if (this.hoveredObject) {
      this.hoveredAnimatingSet.add(this.hoveredObject);
    }
    this.hoveredObject = next;
    if (next) {
      if (!next.userData.hoverOrigScale) {
        next.userData.hoverOrigScale = next.scale.clone();
      }
      if (typeof next.userData.hoverAmt !== 'number') {
        next.userData.hoverAmt = 0;
      }
      this.hoveredAnimatingSet.add(next);
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.isDragging) return;
    this.isDragging = false;
    if (this.dragMoved || this.introPlaying || this.tourActive) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_pointerNdc, this.camera);

    // 1. Click 3D wall light switch, equipment unit, or TOC evaluation desk
    const equipHits = this.raycaster.intersectObjects(this.getVisibleInteractiveRoots(), true);
    const firstEquipHit = equipHits.find((h) => h.distance < MAX_INTERACT_DIST && this.isObjectTreeVisible(h.object));
    if (firstEquipHit) {
      const hitObj = firstEquipHit.object;
      if (hitObj.userData.isElevatorControl) {
        this.rideElevator();
        return;
      }
      if (hitObj.userData.isGamingChair) {
        const chairId = hitObj.userData.chairId as MezzanineChairId;
        const seatPos = hitObj.userData.chairSeatEyeWorld as { x: number; y: number; z: number };
        const lookTarget = hitObj.userData.chairLookTargetWorld as { x: number; y: number; z: number };
        this.sitInChair(chairId, seatPos, lookTarget);
        return;
      }
      if (hitObj.userData.isWindowsVideotron) {
        const target = hitObj.userData.consoleTarget as HoverTelemetryData['consoleTarget'];
        if (hitObj.userData.isVideotronScreenSurface) {
          if (!this.videotronFocusMode) {
            this.focusVideotronScreen();
            return;
          }
          if (firstEquipHit.uv) {
            const action = evaluateVideotronUvInteraction(
              firstEquipHit.uv.x,
              firstEquipHit.uv.y,
              this.windowsDesktopState
            );
            if (action.jumpToCamId) {
              this.jumpToCameraPov(action.jumpToCamId);
              return;
            }
            if (action.patch) {
              const nextState = { ...this.windowsDesktopState, ...action.patch };
              this.setWindowsDesktopState(nextState);
              this.callbacks.onWindowsStatePatch?.(action.patch);
              return;
            }
          }
          return;
        }
        this.mezzanineStructure?.setLinkHighlight(true);
        this.callbacks.onOpenWindowsVideotron?.(target);
        return;
      }
      if (hitObj.userData.isHologramStation) {
        const subPartId = hitObj.userData.holoSubPartId as string | undefined;
        if (subPartId) {
          useMezzanineStore.getState().selectSubPart(subPartId);
        }
        const hTarget = hitObj.userData.hologramTarget as HoverTelemetryData['hologramTarget'];
        if (
          (hTarget === 'left_panel' || hTarget === 'right_panel' || hTarget === 'center_panel') &&
          firstEquipHit.uv &&
          (this.hologramFocusMode || firstEquipHit.distance < 8.5)
        ) {
          this.mezzanineStructure?.evaluateHologramPanelClick(
            hTarget,
            firstEquipHit.uv.x,
            firstEquipHit.uv.y
          );
        } else {
          const preset: MezzaninePresetId =
            hTarget === 'left_panel'
              ? 'l2_left_panel'
              : hTarget === 'right_panel'
                ? 'l2_right_diagnostics'
                : hTarget === 'center_panel' || hTarget === 'model'
                  ? 'l2_center_showcase'
                  : 'l2_overview';
          this.focusHologramStation(preset);
        }
        this.callbacks.onOpenHologramHud?.();
        return;
      }
      if (hitObj.userData.lightSwitchCircuitId) {
        this.callbacks.onToggleLightCircuit?.(hitObj.userData.lightSwitchCircuitId as LightCircuitId);
        return;
      }
      if (hitObj.userData.isTocConsole) {
        this.callbacks.onOpenTocModal();
        return;
      }
      if (hitObj.userData.isServerRackTwin) {
        this.callbacks.onOpenServerRackTwin?.();
        return;
      }
      if (hitObj.userData.cameraPovId) {
        this.jumpToCameraPov(
          hitObj.userData.cameraPovId as string,
          hitObj.userData.cameraPovPose as CameraPov3D | undefined
        );
        return;
      }
      if (hitObj.userData.systemId) {
        this.callbacks.onSelectSystem(hitObj.userData.systemId, hitObj.userData.componentId);
        return;
      }
    }

    // 2. Click walkable floor to glide-teleport (on L1 or L2 U-Shaped Mezzanine)
    const floorTarget: THREE.Object3D =
      this.currentFloor === 'L2' && this.mezzanineStructure
        ? this.mezzanineStructure.deckGroup
        : this.floorMesh;
    const floorHits = this.raycaster.intersectObject(floorTarget, true);
    if (floorHits.length > 0 && floorHits[0].distance < MAX_INTERACT_DIST) {
      const pt = floorHits[0].point;
      if (this.isWalkablePoint(pt.x, pt.z)) {
        this.clearSeatedState();
        this.clearCameraPovState();
        this.clearVideotronFocusState();
        this.startCameraTransition({
          x: pt.x,
          y: this.currentFloor === 'L2' ? MEZZANINE_EYE_Y : 1.75,
          z: pt.z,
        });
      }
    }
  }

  private handleWheel(e: WheelEvent): void {
    if (this.introPlaying || this.tourActive) return;
    e.preventDefault();
    if (this.activeCameraPovId !== null) {
      this.targetFov = THREE.MathUtils.clamp(this.targetFov + Math.sign(e.deltaY) * 4, 22, 72);
      return;
    }
    if (this.videotronFocusMode) {
      this.targetFov = THREE.MathUtils.clamp(this.targetFov + Math.sign(e.deltaY) * 3, 28, 66);
      return;
    }
    if (this.hologramFocusMode) {
      this.targetFov = THREE.MathUtils.clamp(this.targetFov + Math.sign(e.deltaY) * 3, 28, 66);
      return;
    }
    if (this.seatedChairId !== null) {
      this.standUpFromChair();
      return;
    }
    this.transitionActive = false;
    const step = -Math.sign(e.deltaY) * 1.15;
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    const nx = this.camera.position.x + _forward.x * step;
    const nz = this.camera.position.z + _forward.z * step;
    if (this.isWalkablePoint(nx, nz)) {
      this.camera.position.x = nx;
      this.camera.position.z = nz;
      if (this.currentFloor === 'L1') this.detectNearestZone();
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    if (e.code === 'KeyZ') {
      useMezzanineStore.getState().cycleHologramScale();
      return;
    }
    if (
      this.tourActive &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape'].includes(e.code)
    ) {
      this.stopCinematicTour(true);
      return;
    }
    if (
      this.videotronFocusMode &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape'].includes(e.code)
    ) {
      this.exitVideotronFocus();
      return;
    }
    if (
      this.hologramFocusMode &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape'].includes(e.code)
    ) {
      this.exitHologramFocus();
      return;
    }
    if (
      this.activeCameraPovId !== null &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape'].includes(e.code)
    ) {
      this.exitCameraPov();
      return;
    }
    if (
      this.seatedChairId !== null &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Escape'].includes(e.code)
    ) {
      this.standUpFromChair();
      return;
    }
    this.keys.add(e.code);
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      this.transitionActive = false;
      if (this.introPlaying) this.skipIntro();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private isWalkablePoint(x: number, z: number): boolean {
    if (this.currentFloor === 'L2') {
      return this.mezzanineStructure ? this.mezzanineStructure.isWalkableOnMezzanine(x, z) : false;
    }
    if (x < -21.2 || x > 21.2 || z < -16.8 || z > 30.0) return false;
    for (const box of this.collisionBoxes) {
      if (x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ) {
        return false;
      }
    }
    return true;
  }

  private detectNearestZone(): void {
    let bestZone: ZoneId = this.activeZoneId;
    let bestDistSq = Infinity;
    const px = this.camera.position.x;
    const pz = this.camera.position.z;
    for (const z of AIRPORT_ZONES) {
      const dx = px - z.anchorPosition.x;
      const dz = pz - z.anchorPosition.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestZone = z.id;
      }
    }
    if (bestZone !== this.activeZoneId) {
      this.activeZoneId = bestZone;
      this.callbacks.onZoneChange(bestZone);
    }
  }

  private stepSopElevatorCamera(
    t: number,
    fromFloor: FloorLevel,
    toFloor: FloorLevel,
    startCamPos: THREE.Vector3,
    startYaw: number,
    startPitch: number
  ): boolean {
    const fromCabinY = fromFloor === 'L2' ? MEZZANINE_TOP_Y : 0;
    const toCabinY = toFloor === 'L2' ? MEZZANINE_TOP_Y : 0;
    const fromEyeY = fromFloor === 'L2' ? MEZZANINE_EYE_Y : 1.75;
    const toEyeY = toFloor === 'L2' ? MEZZANINE_EYE_Y : 1.75;
    const portalYaw = Math.PI / 2; // facing -X directly into the Panoramic Glass Lift doors
    const enterYaw = -Math.PI / 2; // facing +X out of the Lift cabin
    const exitYaw = toFloor === 'L2' ? -0.28 : -0.35;

    const lerpAngle = (a: number, b: number, f: number) => {
      let diff = b - a;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return a + diff * f;
    };

    if (t < 1.05) {
      // SOP 1: Walk on departure floor to the Lift Portal & open departure door
      const p = THREE.MathUtils.smoothstep(t, 0, 1.05);
      this.elevatorCabinY = fromCabinY;
      const doorOpen = THREE.MathUtils.smoothstep(t, 0.45, 1.05);
      this.elevatorDoorL1Open = fromFloor === 'L1' ? doorOpen : 0;
      this.elevatorDoorL2Open = fromFloor === 'L2' ? doorOpen : 0;

      // Avoid clipping through L2 Console desk when walking from East/Center L2 toward West Lift
      const needsDetour = fromFloor === 'L2' && startCamPos.x > -3.2 && startCamPos.z < 12.2;
      const detourZ = needsDetour ? Math.sin(p * Math.PI) * 1.45 : 0;
      this.camera.position.set(
        THREE.MathUtils.lerp(startCamPos.x, LIFT_PORTAL_X, p),
        THREE.MathUtils.lerp(startCamPos.y, fromEyeY, p),
        THREE.MathUtils.lerp(startCamPos.z, LIFT_CENTER_Z, p) + detourZ
      );
      this.yaw = lerpAngle(startYaw, portalYaw, p);
      this.pitch = THREE.MathUtils.lerp(startPitch, -0.04, p);
    } else if (t < 1.65) {
      // Step cleanly through open Lift doorway into cabin and face atrium
      const p = THREE.MathUtils.smoothstep(t, 1.05, 1.65);
      this.elevatorCabinY = fromCabinY;
      this.elevatorDoorL1Open = fromFloor === 'L1' ? 1 : 0;
      this.elevatorDoorL2Open = fromFloor === 'L2' ? 1 : 0;
      this.camera.position.set(
        THREE.MathUtils.lerp(LIFT_PORTAL_X, LIFT_CENTER_X + 0.12, p),
        fromEyeY,
        LIFT_CENTER_Z
      );
      this.yaw = lerpAngle(portalYaw, enterYaw, p);
      this.pitch = -0.04;
    } else if (t < 2.0) {
      // Close departure door cleanly
      const p = THREE.MathUtils.smoothstep(t, 1.65, 2.0);
      this.elevatorCabinY = fromCabinY;
      this.elevatorDoorL1Open = fromFloor === 'L1' ? 1 - p : 0;
      this.elevatorDoorL2Open = fromFloor === 'L2' ? 1 - p : 0;
      this.camera.position.set(LIFT_CENTER_X + 0.12, fromEyeY, LIFT_CENTER_Z);
      this.yaw = enterYaw;
      this.pitch = -0.04;
    } else if (t < 3.7) {
      // SOP 2: Smooth vertical Lift ride inside glass shaft
      const p = THREE.MathUtils.smoothstep(t, 2.0, 3.7);
      this.elevatorCabinY = THREE.MathUtils.lerp(fromCabinY, toCabinY, p);
      this.elevatorDoorL1Open = 0;
      this.elevatorDoorL2Open = 0;
      this.camera.position.set(
        LIFT_CENTER_X + 0.12,
        THREE.MathUtils.lerp(fromEyeY, toEyeY, p),
        LIFT_CENTER_Z
      );
      this.yaw = enterYaw;
      this.pitch = THREE.MathUtils.lerp(-0.04, -0.1, p);
    } else if (t < 4.65) {
      // Open destination door & step smoothly onto target floor
      this.elevatorCabinY = toCabinY;
      const doorOpen = THREE.MathUtils.smoothstep(t, 3.7, 4.05);
      this.elevatorDoorL1Open = toFloor === 'L1' ? doorOpen : 0;
      this.elevatorDoorL2Open = toFloor === 'L2' ? doorOpen : 0;
      const p = THREE.MathUtils.smoothstep(t, 3.85, 4.65);
      this.camera.position.set(
        THREE.MathUtils.lerp(LIFT_CENTER_X + 0.12, LIFT_PORTAL_X + 1.1, p),
        toEyeY,
        THREE.MathUtils.lerp(LIFT_CENTER_Z, 12.3, p)
      );
      this.yaw = lerpAngle(enterYaw, exitYaw, p);
      this.pitch = THREE.MathUtils.lerp(-0.1, -0.12, p);
    } else {
      this.elevatorCabinY = toCabinY;
      this.mezzanineStructure?.setElevatorPose(
        this.elevatorCabinY,
        this.elevatorDoorL1Open,
        this.elevatorDoorL2Open
      );
      return true;
    }

    this.mezzanineStructure?.setElevatorPose(
      this.elevatorCabinY,
      this.elevatorDoorL1Open,
      this.elevatorDoorL2Open
    );
    return false;
  }

  // ==================== ANIMATION LOOP ====================

  private tick = (): void => {
    if (this.disposed) return;
    const delta = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.getElapsedTime();

    // 1. Update Cinematic Intro or Free-Walk / Smooth Teleport
    if (this.introPlaying) {
      const nowMs = performance.now();
      if (this.introStartTimeMs === null) {
        this.introStartTimeMs = nowMs;
      }
      this.introProgress = (nowMs - this.introStartTimeMs) / (this.introDuration * 1000);
      if (this.introProgress >= 1) {
        this.introPlaying = false;
        this.callbacks.onIntroZoneChange?.('lobby');
        this.callbacks.onIntroStateChange(false);
        this.teleportToZone('lobby');
      } else {
        const eased = THREE.MathUtils.smoothstep(this.introProgress, 0, 1);
        this.introPosCurve.getPointAt(eased, _targetPos);
        this.introLookCurve.getPointAt(eased, _targetLook);
        this.camera.position.copy(_targetPos);
        this.camera.lookAt(_targetLook);
        // Sync yaw/pitch so skipping intro is seamless
        this.camera.getWorldDirection(_lookDir);
        this.yaw = Math.atan2(-_lookDir.x, -_lookDir.z);
        this.pitch = Math.asin(THREE.MathUtils.clamp(_lookDir.y, -0.9, 0.9));

        const zoneIdx = Math.min(
          this.introZoneSequence.length - 1,
          Math.floor(this.introProgress * this.introZoneSequence.length)
        );
        const tourZone = this.introZoneSequence[zoneIdx];
        if (tourZone !== this.lastIntroZone) {
          this.lastIntroZone = tourZone;
          this.callbacks.onIntroZoneChange?.(tourZone);
        }
      }
    } else if (this.tourActive) {
      const nowMs = performance.now();
      if (this.tourPhase === 'floor2_spline') {
        if (this.tourStartTimeMs === null) {
          this.tourStartTimeMs = nowMs;
        }
        this.tourProgress = (nowMs - this.tourStartTimeMs) / (this.tourDuration * 1000);
        if (this.tourProgress >= 1) {
          this.tourPosCurve.getPointAt(1, _targetPos);
          this.tourLookCurve.getPointAt(1, _targetLook);
          this.camera.position.copy(_targetPos);
          this.camera.lookAt(_targetLook);
          this.camera.getWorldDirection(_lookDir);
          this.yaw = Math.atan2(-_lookDir.x, -_lookDir.z);
          this.pitch = Math.asin(THREE.MathUtils.clamp(_lookDir.y, -0.9, 0.9));

          // SOP: Board Glass Lift on Floor 2 and ride down to Floor 1
          this.tourPhase = 'lift_to_l1';
          this.tourPhaseStartMs = nowMs;
          this.tourStartCamPos.copy(this.camera.position);
          this.tourStartYaw = this.yaw;
          this.tourStartPitch = this.pitch;
          this.callbacks.onTourStateChange?.(
            true,
            'SOP 2: Turun Lift ke Lantai 1',
            'SOP 2: Taking Lift Down to Floor 1'
          );
        } else {
          const eased = THREE.MathUtils.smoothstep(this.tourProgress, 0, 1);
          this.tourPosCurve.getPointAt(eased, _targetPos);
          this.tourLookCurve.getPointAt(eased, _targetLook);
          this.camera.position.copy(_targetPos);
          this.camera.lookAt(_targetLook);
          this.camera.getWorldDirection(_lookDir);
          this.yaw = Math.atan2(-_lookDir.x, -_lookDir.z);
          this.pitch = Math.asin(THREE.MathUtils.clamp(_lookDir.y, -0.9, 0.9));

          if (this.activeTourStages.length > 0) {
            const stageIdx = Math.min(
              this.activeTourStages.length - 1,
              Math.floor(eased * this.activeTourStages.length)
            );
            if (stageIdx !== this.lastTourStageIdx) {
              this.lastTourStageIdx = stageIdx;
              const st = this.activeTourStages[stageIdx];
              if (this.activeZoneId !== st.zoneId) {
                this.activeZoneId = st.zoneId;
                this.callbacks.onZoneChange(st.zoneId);
              }
              this.callbacks.onTourStateChange?.(true, st.label_id, st.label_en);
            }
          }
        }
      } else if (this.tourPhase === 'lift_to_l1') {
        const t = (nowMs - this.tourPhaseStartMs) / 1000;
        const done = this.stepSopElevatorCamera(
          t,
          'L2',
          'L1',
          this.tourStartCamPos,
          this.tourStartYaw,
          this.tourStartPitch
        );
        if (this.elevatorCabinY <= MEZZANINE_TOP_Y * 0.5 && this.currentFloor !== 'L1') {
          this.currentFloor = 'L1';
          this.callbacks.onFloorChange?.('L1');
        }
        if (done) {
          this.camera.getWorldDirection(_lookDir);
          const exitLook = this.camera.position.clone().addScaledVector(_lookDir, 8.5);
          this.buildDynamicFloor1Tour(this.camera.position, exitLook, false);
          this.tourPhase = 'floor1_spline';
          this.tourStartTimeMs = nowMs;
          this.lastTourStageIdx = 0;
          this.currentFloor = 'L1';
          this.callbacks.onFloorChange?.('L1');
          const firstStage = this.activeTourStages[0];
          if (firstStage) {
            this.callbacks.onTourStateChange?.(true, firstStage.label_id, firstStage.label_en);
          }
        }
      } else if (this.tourPhase === 'floor1_spline') {
        if (this.tourStartTimeMs === null) {
          this.tourStartTimeMs = nowMs;
        }
        this.tourProgress = (nowMs - this.tourStartTimeMs) / (this.tourDuration * 1000);
        if (this.tourProgress >= 1) {
          this.tourPosCurve.getPointAt(1, _targetPos);
          this.tourLookCurve.getPointAt(1, _targetLook);
          this.camera.position.copy(_targetPos);
          this.camera.lookAt(_targetLook);
          this.camera.getWorldDirection(_lookDir);
          this.yaw = Math.atan2(-_lookDir.x, -_lookDir.z);
          this.pitch = Math.asin(THREE.MathUtils.clamp(_lookDir.y, -0.9, 0.9));

          if (this.tourReturnToL2AfterL1) {
            // Transition cleanly into SOP 2: Naik Lift ke Lantai 2 (Mezanin U)
            this.tourPhase = 'lift_to_l2';
            this.tourPhaseStartMs = nowMs;
            this.tourStartCamPos.copy(this.camera.position);
            this.tourStartYaw = this.yaw;
            this.tourStartPitch = this.pitch;
            this.callbacks.onTourStateChange?.(
              true,
              'SOP 2: Naik Lift ke Lantai 2 (Mezanin U)',
              'SOP 2: Taking Lift Up to Floor 2 (U-Mezzanine)'
            );
          } else {
            this.stopCinematicTour(true);
          }
        } else {
          const eased = THREE.MathUtils.smoothstep(this.tourProgress, 0, 1);
          this.tourPosCurve.getPointAt(eased, _targetPos);
          this.tourLookCurve.getPointAt(eased, _targetLook);
          this.camera.position.copy(_targetPos);
          this.camera.lookAt(_targetLook);
          this.camera.getWorldDirection(_lookDir);
          this.yaw = Math.atan2(-_lookDir.x, -_lookDir.z);
          this.pitch = Math.asin(THREE.MathUtils.clamp(_lookDir.y, -0.9, 0.9));

          if (this.activeTourStages.length > 0) {
            const stageIdx = Math.min(
              this.activeTourStages.length - 1,
              Math.floor(eased * this.activeTourStages.length)
            );
            if (stageIdx !== this.lastTourStageIdx) {
              this.lastTourStageIdx = stageIdx;
              const st = this.activeTourStages[stageIdx];
              if (this.currentFloor !== st.floor) {
                this.currentFloor = st.floor;
                this.callbacks.onFloorChange?.(st.floor);
              }
              if (this.activeZoneId !== st.zoneId) {
                this.activeZoneId = st.zoneId;
                this.callbacks.onZoneChange(st.zoneId);
              }
              this.callbacks.onTourStateChange?.(true, st.label_id, st.label_en);
            }
          }
        }
      } else if (this.tourPhase === 'lift_to_l2') {
        const t = (nowMs - this.tourPhaseStartMs) / 1000;
        if (t < 4.65) {
          const done = this.stepSopElevatorCamera(
            t,
            'L1',
            'L2',
            this.tourStartCamPos,
            this.tourStartYaw,
            this.tourStartPitch
          );
          if (this.elevatorCabinY >= MEZZANINE_TOP_Y * 0.5 && this.currentFloor !== 'L2') {
            this.currentFloor = 'L2';
            this.callbacks.onFloorChange?.('L2');
          }
          if (done) {
            this.callbacks.onTourStateChange?.(
              true,
              'Meja Konsol Multi-Laptop & Videotron (L2)',
              'Multi-Laptop Console & Videotron (L2)'
            );
          }
        } else if (t < 6.1) {
          // Close L2 lift door and walk smoothly to Mezanin U Console overlooking Videotron
          const p = THREE.MathUtils.smoothstep(t, 4.65, 6.1);
          this.elevatorCabinY = MEZZANINE_TOP_Y;
          this.elevatorDoorL1Open = 0;
          this.elevatorDoorL2Open = THREE.MathUtils.clamp(1 - (t - 4.65) / 0.55, 0, 1);
          this.mezzanineStructure?.setElevatorPose(this.elevatorCabinY, 0, this.elevatorDoorL2Open);
          this.camera.position.set(
            THREE.MathUtils.lerp(LIFT_PORTAL_X + 1.1, 0, p),
            MEZZANINE_EYE_Y,
            THREE.MathUtils.lerp(12.3, 13.4, p)
          );
          this.camera.lookAt(0, 7.6, -11.2);
          this.camera.getWorldDirection(_lookDir);
          this.yaw = Math.atan2(-_lookDir.x, -_lookDir.z);
          this.pitch = Math.asin(THREE.MathUtils.clamp(_lookDir.y, -0.9, 0.9));
        } else {
          this.currentFloor = 'L2';
          this.callbacks.onFloorChange?.('L2');
          this.stopCinematicTour(true);
        }
      }
    } else {
      if (this.elevatorRide?.active) {
        const ride = this.elevatorRide;
        ride.elapsed += delta;
        const done = this.stepSopElevatorCamera(
          ride.elapsed,
          ride.fromFloor,
          ride.toFloor,
          ride.startCamPos,
          ride.startYaw,
          ride.startPitch
        );
        if (done) {
          const onDone = ride.onComplete;
          this.elevatorCabinY = ride.toFloor === 'L2' ? MEZZANINE_TOP_Y : 0;
          this.elevatorRide = null;
          onDone?.();
        }
      } else {
        // Gently close landing doors if still open after exiting Lift
        if (this.elevatorDoorL1Open > 0.005 || this.elevatorDoorL2Open > 0.005) {
          this.elevatorDoorL1Open = THREE.MathUtils.damp(this.elevatorDoorL1Open, 0, 6, delta);
          this.elevatorDoorL2Open = THREE.MathUtils.damp(this.elevatorDoorL2Open, 0, 6, delta);
          if (this.elevatorDoorL1Open < 0.005) this.elevatorDoorL1Open = 0;
          if (this.elevatorDoorL2Open < 0.005) this.elevatorDoorL2Open = 0;
          this.mezzanineStructure?.setElevatorPose(
            this.elevatorCabinY,
            this.elevatorDoorL1Open,
            this.elevatorDoorL2Open
          );
        }

        if (this.transitionActive) {
          const posLambda = 5.5;
          this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.transitionGoalPos.x, posLambda, delta);
          this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.transitionGoalPos.z, posLambda, delta);

          let arcOffset = 0;
          if (this.transitionArcBoost > 0.01) {
            const totalLen = Math.hypot(
              this.transitionGoalPos.x - this.transitionStartPos.x,
              this.transitionGoalPos.z - this.transitionStartPos.z
            );
            if (totalLen > 0.5) {
              const remLen = Math.hypot(
                this.transitionGoalPos.x - this.camera.position.x,
                this.transitionGoalPos.z - this.camera.position.z
              );
              const prog = THREE.MathUtils.clamp(1 - remLen / totalLen, 0, 1);
              arcOffset = Math.sin(prog * Math.PI) * this.transitionArcBoost;
            }
          }
          this.camera.position.y = THREE.MathUtils.damp(
            this.camera.position.y,
            this.transitionGoalPos.y + arcOffset,
            posLambda,
            delta
          );

          let yawRemain = 0;
          if (this.transitionWithLook) {
            // Shortest angular delta for yaw
            let yawDiff = this.transitionGoalYaw - this.yaw;
            while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
            while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
            this.yaw += yawDiff * (1 - Math.exp(-posLambda * delta));
            yawRemain = Math.abs(yawDiff);
            this.pitch = THREE.MathUtils.damp(this.pitch, this.transitionGoalPitch, posLambda, delta);
          }

          if (
            this.camera.position.distanceToSquared(this.transitionGoalPos) < 0.0025 &&
            (!this.transitionWithLook || yawRemain < 0.015)
          ) {
            this.transitionActive = false;
            this.transitionArcBoost = 0;
          }
        } else {
          // WASD / Arrow free-walk movement
          const fwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
            (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
          const strafe = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
            (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

          if (fwd !== 0 || strafe !== 0) {
            _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
            _right.crossVectors(_forward, _up).normalize();
            _move.set(0, 0, 0).addScaledVector(_forward, fwd).addScaledVector(_right, strafe);
            if (_move.lengthSq() > 0.001) {
              _move.normalize().multiplyScalar(6.4 * delta);
              const nx = this.camera.position.x + _move.x;
              const nz = this.camera.position.z + _move.z;
              if (this.isWalkablePoint(nx, this.camera.position.z)) this.camera.position.x = nx;
              if (this.isWalkablePoint(this.camera.position.x, nz)) this.camera.position.z = nz;
              if (this.currentFloor === 'L1') this.detectNearestZone();
            }
          }
        }
      }

      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
    }

    // Smoothly damp camera FOV for optical PTZ camera POV zoom
    if (Math.abs(this.camera.fov - this.targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, this.targetFov, 7, delta);
      this.camera.updateProjectionMatrix();
    } else if (this.camera.fov !== this.targetFov) {
      this.camera.fov = this.targetFov;
      this.camera.updateProjectionMatrix();
    }

    // Keep Night Sky dome anchored around the viewer so stars & moon stay inside CAMERA_FAR_CLIP
    if (this.nightSkyGroup && this.nightSkyGroup.visible) {
      this.nightSkyGroup.position.copy(this.camera.position);
    }

    // 1b. Update near-field distance culling for meshes, lights & localized shadow camera
    this.updateViewDistanceCulling();

    // 2. Live Equipment Animations in the Airport (gated by visibility for high FPS)
    const xray = this.equipmentUnits.get('sys-xray');
    if (xray?.root.visible && xray.animatedParts.conveyorBags) {
      for (const bag of xray.animatedParts.conveyorBags) {
        bag.position.x += delta * 0.45;
        if (bag.position.x > 2.2) bag.position.x = -2.45;
      }
    }
    const pids = this.equipmentUnits.get('sys-cctv-pids');
    if (pids?.root.visible) {
      if (pids.animatedParts.radarDish) {
        pids.animatedParts.radarDish.rotation.y = elapsed * 1.4;
      }
      if (pids.animatedParts.ptzHead) {
        pids.animatedParts.ptzHead.rotation.y = Math.sin(elapsed * 0.7) * 0.85;
      }
    }

    // Baggage claim carousel bags orbiting (only when baggage hall is within visible distance)
    if (!this.baggageHallGroup || this.baggageHallGroup.visible) {
      for (const bag of this.baggageCarouselBags) {
        const a = (bag.userData.angleOffset || 0) + elapsed * 0.35;
        bag.position.x = Math.cos(a) * 2.02;
        bag.position.z = Math.sin(a) * 2.02;
        bag.rotation.y = -a;
      }
    }

    // Update live Master Clock, FIDS & BIDS textures once per second only when visible
    const nowSec = Math.floor(elapsed);
    if (nowSec !== this.lastClockTickSec) {
      this.lastClockTickSec = nowSec;
      const d = new Date();
      const fidsUnit = this.equipmentUnits.get('sys-fids-pas');
      if (fidsUnit?.root.visible) {
        fidsUnit.animatedParts.fidsUpdater?.(d);
        fidsUnit.animatedParts.clockUpdater?.(d);
      }
      if (!this.baggageHallGroup || this.baggageHallGroup.visible) {
        this.bidsUpdater?.(d);
      }
    }

    // Live refresh of Back-Wall Windows Videotron & Mezzanine Laptop Screen (visibility-gated + dirty-checked)
    const vtLikelyVisible =
      this.videotronFocusMode ||
      this.currentFloor === 'L2' ||
      this.camera.position.z > -15.5;
    if (
      !this.introPlaying &&
      vtLikelyVisible &&
      (this.lastVideotronDrawSec < 0 || elapsed - this.lastVideotronDrawSec >= 0.5)
    ) {
      this.lastVideotronDrawSec = elapsed;
      this.mezzanineStructure?.updateVideotronScreen(
        this.windowsDesktopState,
        elapsed,
        this.getVideotronRenderContext()
      );
    }

    // Live update of Floor 2 3D Hologram Projector Station & 3-Panel Floating HUD
    if (this.mezzanineStructure && (this.currentFloor === 'L2' || this.camera.position.y > 3.2 || this.camera.position.z > 2)) {
      this.mezzanineStructure.updateHologram(delta, elapsed);
    }

    // Animate live 3D PAS acoustic soundwave rings only for nearby visible speakers
    if (this.pasBroadcastMode !== 'idle' && this.pasActiveZones.size > 0) {
      const speed = this.pasBroadcastMode === 'emergency' ? 2.15 : 1.35;
      this.pasActiveZones.forEach((zoneId) => {
        const speakers = this.pasZoneSpeakers.get(zoneId);
        if (!speakers) return;
        for (const spk of speakers) {
          if (!this.isObjectTreeVisible(spk.group)) continue;
          const cycle = (elapsed * speed + spk.phaseOffset) % 1;
          const scale = 1.0 + cycle * 2.15;
          spk.waveRing.scale.setScalar(scale);
          if (spk.direction === 'down') {
            spk.waveRing.position.y = -0.145 - cycle * 0.65;
          } else {
            const baseZ = spk.speakerType === 'horn' ? 0.42 : 0.22;
            spk.waveRing.position.z = baseZ + cycle * 0.72;
          }
          const waveMat = spk.waveRing.material as THREE.MeshBasicMaterial;
          waveMat.opacity = (1 - cycle) * 0.72;
          spk.statusLedMat.emissiveIntensity = 1.15 + Math.sin(elapsed * 9 + spk.phaseOffset) * 0.55;
        }
      });
    }

    // Animate Concourse standalone PAS exhibition rig only when visible
    const pasUnit = this.equipmentUnits.get('sys-pas');
    const pasRig = pasUnit?.root.visible ? pasUnit.animatedParts.pasRig : undefined;
    if (pasRig) {
      const isLive = this.pasBroadcastMode !== 'idle';
      const isEmergency = this.pasBroadcastMode === 'emergency';
      for (const stream of pasRig.streams) {
        const spd = isLive ? (isEmergency ? 0.85 : 0.58) : 0.14;
        const pCol = isLive ? (isEmergency ? 0xef4444 : stream.activeColor) : stream.baseColor;
        stream.cableMat.emissiveIntensity = isLive ? 0.75 : 0.14;
        stream.packets.forEach((orb, idx) => {
          const t = (elapsed * spd + idx / stream.packets.length) % 1;
          orb.position.copy(stream.curve.getPoint(t));
          orb.scale.setScalar(isLive ? 1.1 : 0.52);
          const pMat = orb.material as THREE.MeshBasicMaterial;
          pMat.color.setHex(pCol);
          pMat.opacity = isLive ? 0.95 : 0.35;
        });
      }
      for (const spkSet of pasRig.speakers) {
        const allRings = [spkSet.handle.waveRing, ...spkSet.extraWaveRings];
        if (isLive) {
          const wCol = isEmergency ? 0xef4444 : spkSet.id === 'horn' ? 0xf59e0b : 0x38bdf8;
          spkSet.handle.statusLedMat.emissive.setHex(wCol);
          spkSet.handle.statusLedMat.emissiveIntensity = 1.45;
          allRings.forEach((ring, idx) => {
            ring.visible = true;
            const cyc = (elapsed * (isEmergency ? 2.1 : 1.35) + idx / allRings.length) % 1;
            ring.scale.setScalar(0.9 + cyc * 2.3);
            if (spkSet.handle.direction === 'down') ring.position.y = -0.14 - cyc * 0.8;
            else ring.position.z = (spkSet.handle.speakerType === 'horn' ? 0.42 : 0.22) + cyc * 0.8;
            const rMat = ring.material as THREE.MeshBasicMaterial;
            rMat.color.setHex(wCol);
            rMat.opacity = (1 - cyc) * 0.78;
          });
        } else {
          allRings.forEach((ring) => {
            ring.visible = false;
          });
        }
      }
    }

    // Subtle architectural neon breathing shimmer on the Walk-In ElBan Entrance Gate
    if (this.entranceGate) {
      this.entranceGate.cyanNeonMat.emissiveIntensity = 1.45 + Math.sin(elapsed * 2.2) * 0.22;
      this.entranceGate.amberNeonMat.emissiveIntensity = 1.32 + Math.cos(elapsed * 2.2) * 0.2;
    }

    // Spin 4-fan active roof exhaust impellers on the 42U Server Room Racks only when server room is visible
    if (this.serverRoomRacks.length > 0 && (!this.serverRoomGroup || this.serverRoomGroup.visible)) {
      const fanStep = delta * 8.5;
      for (const rack of this.serverRoomRacks) {
        for (const imp of rack.roofFanImpellers) {
          imp.rotation.y += fanStep;
        }
      }
    }

    // Smooth 3D hover scale micro-animation on any touched equipment, switch, rack, or desk (preserves authentic colors)
    if (this.hoveredAnimatingSet.size > 0) {
      this.hoveredAnimatingSet.forEach((obj) => {
        const isCurrent = obj === this.hoveredObject;
        const target = isCurrent ? 1 : 0;
        const prevAmt = (obj.userData.hoverAmt as number) ?? 0;
        const nextAmt = THREE.MathUtils.damp(prevAmt, target, 13, delta);
        obj.userData.hoverAmt = nextAmt;

        const origScale = obj.userData.hoverOrigScale as THREE.Vector3 | undefined;
        if (origScale) {
          const breathe = isCurrent ? Math.sin(elapsed * 5.2) * 0.005 * nextAmt : 0;
          const mult = 1 + nextAmt * 0.026 + breathe;
          obj.scale.set(origScale.x * mult, origScale.y * mult, origScale.z * mult);
        }

        if (!isCurrent && nextAmt < 0.006) {
          obj.userData.hoverAmt = 0;
          if (origScale) obj.scale.copy(origScale);
          this.hoveredAnimatingSet.delete(obj);
        }
      });
    }

    // Gentle breathing pulse & rotation on walkable floor teleport reticle
    if (this.floorReticle.visible) {
      const reticlePulse = 1 + Math.sin(elapsed * 5.5) * 0.09;
      this.floorReticle.scale.setScalar(reticlePulse);
      this.floorReticle.rotation.z = elapsed * 1.4;
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);

    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDownBound);
    el.removeEventListener('wheel', this.onWheelBound);
    el.removeEventListener('webglcontextlost', this.onContextLostBound);

    for (const rack of this.serverRoomRacks) {
      rack.dispose();
    }
    this.serverRoomRacks = [];

    this.mezzanineStructure?.dispose();
    this.mezzanineStructure = null;

    disposeObject3D(this.scene);
    this.renderer.dispose();
    if (el.parentNode) el.parentNode.removeChild(el);
  }
}
