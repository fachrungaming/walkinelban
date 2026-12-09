export type WindowsAppId = 'chrome' | 'milestone' | 'map';
export type WindowsLayoutPreset =
  | 'overview'
  | 'focus-chrome'
  | 'focus-milestone'
  | 'focus-map'
  | 'pip';
export type MilestoneFilter = 'ALL' | 'OUTDOOR' | 'INDOOR_L1' | 'INDOOR_L2';
export type ChromeTabId = 'google' | 'portal' | 'telemetry' | 'sop';
export type AirportCategory = 'HUB' | 'DOMESTIK' | 'PERINTIS';
export type AirportRegionCorridor = 'BARAT' | 'TENGAH' | 'TIMUR';

export interface WindowsWindowRect {
  open: boolean;
  minimized: boolean;
  maximized: boolean;
  x: number; // 0..100 % of workspace width
  y: number; // 0..100 % of workspace height
  w: number; // % width
  h: number; // % height
  zIndex: number;
}

export interface WindowsDesktopState {
  activeApp: WindowsAppId;
  layoutPreset: WindowsLayoutPreset;
  windows: Record<WindowsAppId, WindowsWindowRect>;
  hdmiConnected: boolean;
  chromeTab: ChromeTabId;
  chromeQuery: string;
  chromeUrl: string;
  milestoneFilter: MilestoneFilter;
  milestoneSoloCamId: string | null;
  milestoneZoom: number;
  milestonePanX: number;
  milestonePanY: number;
  mapZoom: number;
  mapPanX: number;
  mapPanY: number;
  mapCategoryFilter: 'ALL' | AirportCategory;
  mapRegionFilter: 'ALL' | AirportRegionCorridor;
  selectedAirportIata: string;
}

export interface CameraPov3D {
  pos: { x: number; y: number; z: number };
  lookAt: { x: number; y: number; z: number };
  fov: number;
}

export interface MilestoneRenderContext {
  isNight: boolean;
  activeLayer: string;
  pasActive: boolean;
  switchesOnCount?: number;
  hdmiConnected?: boolean;
  active3DCamId?: string | null;
  ptzZoom?: number;
  ptzPanX?: number;
  ptzPanY?: number;
}

export type MilestoneSceneVariant =
  | 'ext-facade'
  | 'ext-perimeter'
  | 'l1-baggage-concourse'
  | 'l1-scp-elban'
  | 'l1-server-panel'
  | 'l2-mezanin-console'
  | 'l2-mezanin-wings'
  | 'l2-videotron-wall';

export interface MilestoneCameraFeed {
  id: string;
  code: string;
  name_id: string;
  name_en: string;
  locationType: 'OUTDOOR' | 'INDOOR_L1' | 'INDOOR_L2';
  zoneLabel: string;
  zoneLabelEn: string;
  resolution: string;
  fps: number;
  status: 'ACTIVE_LIVE';
  sceneVariant: MilestoneSceneVariant;
  pov3D: CameraPov3D;
}

export const MILESTONE_CAMERAS: MilestoneCameraFeed[] = [
  {
    id: 'cam-ext-facade',
    code: 'EXT-01',
    name_id: 'Fasad Utama & Plaza Kedatangan',
    name_en: 'Main Gate & Arrival Plaza',
    locationType: 'OUTDOOR',
    zoneLabel: 'Luar Gedung · Gerbang → Plaza',
    zoneLabelEn: 'Exterior · Gate → Plaza',
    resolution: '4K UHD',
    fps: 30,
    status: 'ACTIVE_LIVE',
    sceneVariant: 'ext-facade',
    pov3D: {
      pos: { x: -4.97, y: 5.9, z: 18.48 },
      lookAt: { x: -0.14, y: 1.62, z: 35.29 },
      fov: 60,
    },
  },
  {
    id: 'cam-ext-perimeter',
    code: 'EXT-02',
    name_id: 'Perimeter Airside & Radar PIDS',
    name_en: 'Airside Perimeter & PIDS Radar',
    locationType: 'OUTDOOR',
    zoneLabel: 'Luar Gedung · Sisi Utara',
    zoneLabelEn: 'Exterior · North Apron',
    resolution: '4K PTZ',
    fps: 30,
    status: 'ACTIVE_LIVE',
    sceneVariant: 'ext-perimeter',
    pov3D: {
      pos: { x: -21.6, y: 6.0, z: -12.1 },
      lookAt: { x: -16.24, y: 1.07, z: -24.05 },
      fov: 60,
    },
  },
  {
    id: 'cam-l1-baggage-concourse',
    code: 'L1-01',
    name_id: 'Baggage Claim Hall & Concourse',
    name_en: 'Baggage Claim Hall & Concourse',
    locationType: 'INDOOR_L1',
    zoneLabel: 'Dalam Gedung · Lantai 1',
    zoneLabelEn: 'Indoor · Ground Floor 1',
    resolution: '1080p IP',
    fps: 30,
    status: 'ACTIVE_LIVE',
    sceneVariant: 'l1-baggage-concourse',
    pov3D: {
      pos: { x: -21.72, y: 6.04, z: -3.9 },
      lookAt: { x: -8.94, y: 0.2, z: 1.37 },
      fov: 62,
    },
  },
  {
    id: 'cam-l1-scp-elban',
    code: 'L1-02',
    name_id: 'Zona Pemeriksaan SCP & ELBAN L1',
    name_en: 'SCP X-Ray & Floor 1 ELBAN',
    locationType: 'INDOOR_L1',
    zoneLabel: 'Dalam Gedung · Lantai 1',
    zoneLabelEn: 'Indoor · Ground Floor 1',
    resolution: '4K IP',
    fps: 30,
    status: 'ACTIVE_LIVE',
    sceneVariant: 'l1-scp-elban',
    pov3D: {
      pos: { x: -21.68, y: 6.6, z: 7.72 },
      lookAt: { x: -10.05, y: 1.06, z: 9.48 },
      fov: 60,
    },
  },
  {
    id: 'cam-l1-server-panel',
    code: 'L1-03',
    name_id: 'Ruang Server 42U & Panel Kontrol',
    name_en: '42U Server Room & Control Panel',
    locationType: 'INDOOR_L1',
    zoneLabel: 'Dalam Gedung · Lantai 1',
    zoneLabelEn: 'Indoor · Ground Floor 1',
    resolution: '360° Fisheye',
    fps: 30,
    status: 'ACTIVE_LIVE',
    sceneVariant: 'l1-server-panel',
    pov3D: {
      pos: { x: 14.7, y: 6.07, z: -7.41 },
      lookAt: { x: 10.61, y: 0.84, z: 0.07 },
      fov: 64,
    },
  },
  {
    id: 'cam-l2-mezanin-console',
    code: 'L2-01',
    name_id: 'Dek Mezanin U · Konsol & Kursi Gaming',
    name_en: 'U-Mezzanine · Console & Gaming Chairs',
    locationType: 'INDOOR_L2',
    zoneLabel: 'Dalam Gedung · Mezanin L2',
    zoneLabelEn: 'Indoor · Mezzanine L2',
    resolution: '4K Dome',
    fps: 30,
    status: 'ACTIVE_LIVE',
    sceneVariant: 'l2-mezanin-console',
    pov3D: {
      pos: { x: -18.72, y: 11.13, z: 16.45 },
      lookAt: { x: -6.8, y: 6.41, z: 8.66 },
      fov: 60,
    },
  },
  {
    id: 'cam-l2-mezanin-wings',
    code: 'L2-02',
    name_id: 'Sayap Kiri, Tengah & Kanan Mezanin U',
    name_en: 'U-Mezzanine Left, Center & Right Wings',
    locationType: 'INDOOR_L2',
    zoneLabel: 'Dalam Gedung · Mezanin L2',
    zoneLabelEn: 'Indoor · Mezzanine L2',
    resolution: '360° Fisheye',
    fps: 30,
    status: 'ACTIVE_LIVE',
    sceneVariant: 'l2-mezanin-wings',
    pov3D: {
      pos: { x: 19.27, y: 13.84, z: -6.33 },
      lookAt: { x: 10.87, y: 5.89, z: 4.73 },
      fov: 66,
    },
  },
  {
    id: 'cam-l2-videotron',
    code: 'L2-03',
    name_id: 'Arah Videotron Lengkung Dinding Belakang',
    name_en: 'Back-Wall Curved Videotron View',
    locationType: 'INDOOR_L2',
    zoneLabel: 'Dalam Gedung · Mezanin L2',
    zoneLabelEn: 'Indoor · Mezzanine L2',
    resolution: '4K PTZ',
    fps: 30,
    status: 'ACTIVE_LIVE',
    sceneVariant: 'l2-videotron-wall',
    pov3D: {
      pos: { x: 0, y: 11.35, z: 16.0 },
      lookAt: { x: 0, y: 8.12, z: -10.81 },
      fov: 54,
    },
  },
];

export interface IndonesiaAirportMarker {
  iata: string;
  name: string;
  city: string;
  region: string;
  lon: number;
  lat: number;
  isHub?: boolean;
  category: AirportCategory;
  corridor: AirportRegionCorridor;
  dailyFlights: number;
  passengersPerDay: string;
  runway: string;
  trafficSeries: number[];
  elbanReadiness: {
    fids: boolean;
    xray: boolean;
    cctv: boolean;
    pas: boolean;
    nav: boolean;
  };
  elbanStatus: string;
}

export const INDONESIA_AIRPORTS: IndonesiaAirportMarker[] = [
  {
    iata: 'KNO',
    name: 'Kualanamu',
    city: 'Medan',
    region: 'Sumatera Utara',
    lon: 98.88,
    lat: 3.64,
    isHub: true,
    category: 'HUB',
    corridor: 'BARAT',
    dailyFlights: 148,
    passengersPerDay: '24.600',
    runway: '3.750 m × 60 m',
    trafficSeries: [42, 58, 76, 84, 71, 65, 52],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'FIDS · X-Ray · PIDS Online',
  },
  {
    iata: 'BTH',
    name: 'Hang Nadim',
    city: 'Batam',
    region: 'Kepulauan Riau',
    lon: 104.11,
    lat: 1.12,
    category: 'DOMESTIK',
    corridor: 'BARAT',
    dailyFlights: 94,
    passengersPerDay: '14.800',
    runway: '4.025 m × 45 m',
    trafficSeries: [41, 57, 71, 68, 74, 62, 48],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'FIDS · X-Ray · Radio Online',
  },
  {
    iata: 'PKU',
    name: 'Sultan Syarif Kasim II',
    city: 'Pekanbaru',
    region: 'Riau',
    lon: 101.44,
    lat: 0.46,
    category: 'DOMESTIK',
    corridor: 'BARAT',
    dailyFlights: 64,
    passengersPerDay: '9.800',
    runway: '2.600 m × 45 m',
    trafficSeries: [35, 49, 63, 59, 65, 53, 40],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'PAS · CCTV · FIDS Online',
  },
  {
    iata: 'PDG',
    name: 'Minangkabau',
    city: 'Padang',
    region: 'Sumatera Barat',
    lon: 100.28,
    lat: -0.79,
    category: 'DOMESTIK',
    corridor: 'BARAT',
    dailyFlights: 54,
    passengersPerDay: '8.900',
    runway: '3.000 m × 45 m',
    trafficSeries: [32, 46, 61, 58, 66, 54, 41],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'PAS · CCTV · Access Online',
  },
  {
    iata: 'PLM',
    name: 'Sultan Mahmud Badaruddin II',
    city: 'Palembang',
    region: 'Sumatera Selatan',
    lon: 104.70,
    lat: -2.90,
    category: 'DOMESTIK',
    corridor: 'BARAT',
    dailyFlights: 68,
    passengersPerDay: '11.200',
    runway: '3.000 m × 45 m',
    trafficSeries: [38, 52, 68, 74, 62, 59, 44],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'BIDS · FIDS · Radio Online',
  },
  {
    iata: 'CGK',
    name: 'Soekarno-Hatta',
    city: 'Jakarta',
    region: 'Banten',
    lon: 106.65,
    lat: -6.12,
    isHub: true,
    category: 'HUB',
    corridor: 'BARAT',
    dailyFlights: 940,
    passengersPerDay: '158.000',
    runway: '3.660 m × 60 m',
    trafficSeries: [64, 82, 96, 91, 88, 94, 79],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'Full ELBAN Grid Active',
  },
  {
    iata: 'YIA',
    name: 'Yogyakarta Int.',
    city: 'Yogyakarta',
    region: 'DI Yogyakarta',
    lon: 110.05,
    lat: -7.90,
    category: 'DOMESTIK',
    corridor: 'BARAT',
    dailyFlights: 86,
    passengersPerDay: '13.400',
    runway: '3.250 m × 45 m',
    trafficSeries: [40, 56, 72, 68, 77, 63, 49],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'FIDS · X-Ray · Server 42U',
  },
  {
    iata: 'SUB',
    name: 'Juanda',
    city: 'Surabaya',
    region: 'Jawa Timur',
    lon: 112.78,
    lat: -7.38,
    isHub: true,
    category: 'HUB',
    corridor: 'TENGAH',
    dailyFlights: 245,
    passengersPerDay: '41.500',
    runway: '3.000 m × 45 m',
    trafficSeries: [52, 74, 88, 82, 85, 76, 61],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'Full ELBAN Grid Active',
  },
  {
    iata: 'DPS',
    name: 'I Gusti Ngurah Rai',
    city: 'Bali',
    region: 'Bali',
    lon: 115.16,
    lat: -8.75,
    isHub: true,
    category: 'HUB',
    corridor: 'TENGAH',
    dailyFlights: 332,
    passengersPerDay: '61.200',
    runway: '3.000 m × 45 m',
    trafficSeries: [58, 79, 91, 95, 89, 86, 73],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'Full ELBAN Grid Active',
  },
  {
    iata: 'LOP',
    name: 'Zainuddin Abdul Madjid',
    city: 'Lombok',
    region: 'NTB',
    lon: 116.28,
    lat: -8.76,
    category: 'DOMESTIK',
    corridor: 'TENGAH',
    dailyFlights: 48,
    passengersPerDay: '7.400',
    runway: '3.300 m × 45 m',
    trafficSeries: [29, 44, 58, 63, 55, 48, 36],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'PAS · CCTV · BIDS Online',
  },
  {
    iata: 'KOE',
    name: 'El Tari',
    city: 'Kupang',
    region: 'NTT',
    lon: 123.67,
    lat: -10.17,
    category: 'DOMESTIK',
    corridor: 'TENGAH',
    dailyFlights: 44,
    passengersPerDay: '6.800',
    runway: '2.500 m × 45 m',
    trafficSeries: [28, 41, 55, 51, 57, 46, 34],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'PAS · FIDS · Radio Online',
  },
  {
    iata: 'PNK',
    name: 'Supadio',
    city: 'Pontianak',
    region: 'Kalimantan Barat',
    lon: 109.40,
    lat: -0.15,
    category: 'DOMESTIK',
    corridor: 'BARAT',
    dailyFlights: 56,
    passengersPerDay: '8.200',
    runway: '2.600 m × 45 m',
    trafficSeries: [35, 49, 64, 60, 58, 52, 39],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'CCTV · X-Ray · Radio Online',
  },
  {
    iata: 'BDJ',
    name: 'Syamsudin Noor',
    city: 'Banjarmasin',
    region: 'Kalimantan Selatan',
    lon: 114.76,
    lat: -3.44,
    category: 'DOMESTIK',
    corridor: 'TENGAH',
    dailyFlights: 62,
    passengersPerDay: '9.600',
    runway: '2.500 m × 45 m',
    trafficSeries: [34, 53, 66, 61, 64, 55, 42],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'FIDS · PAS · Access Online',
  },
  {
    iata: 'TRK',
    name: 'Juwata',
    city: 'Tarakan',
    region: 'Kalimantan Utara',
    lon: 117.56,
    lat: 3.33,
    category: 'DOMESTIK',
    corridor: 'TENGAH',
    dailyFlights: 38,
    passengersPerDay: '5.400',
    runway: '2.250 m × 45 m',
    trafficSeries: [27, 42, 54, 50, 56, 45, 33],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'PAS · CCTV · Radio Online',
  },
  {
    iata: 'BPN',
    name: 'SAMS Sepinggan',
    city: 'Balikpapan',
    region: 'Kalimantan Timur',
    lon: 116.89,
    lat: -1.27,
    isHub: true,
    category: 'HUB',
    corridor: 'TENGAH',
    dailyFlights: 138,
    passengersPerDay: '21.800',
    runway: '2.500 m × 45 m',
    trafficSeries: [46, 68, 81, 77, 83, 72, 57],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'Full ELBAN Grid Active',
  },
  {
    iata: 'UPG',
    name: 'Sultan Hasanuddin',
    city: 'Makassar',
    region: 'Sulawesi Selatan',
    lon: 119.55,
    lat: -5.06,
    isHub: true,
    category: 'HUB',
    corridor: 'TENGAH',
    dailyFlights: 226,
    passengersPerDay: '36.900',
    runway: '3.100 m × 45 m',
    trafficSeries: [54, 76, 89, 86, 92, 81, 66],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'Walk-In ElBan Live Host',
  },
  {
    iata: 'KDI',
    name: 'Haluoleo',
    city: 'Kendari',
    region: 'Sulawesi Tenggara',
    lon: 122.42,
    lat: -4.08,
    category: 'PERINTIS',
    corridor: 'TENGAH',
    dailyFlights: 28,
    passengersPerDay: '4.100',
    runway: '2.500 m × 45 m',
    trafficSeries: [24, 38, 46, 42, 48, 39, 28],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'PAS · FIDS · Radio Online',
  },
  {
    iata: 'MDC',
    name: 'Sam Ratulangi',
    city: 'Manado',
    region: 'Sulawesi Utara',
    lon: 124.92,
    lat: 1.55,
    category: 'DOMESTIK',
    corridor: 'TENGAH',
    dailyFlights: 58,
    passengersPerDay: '8.700',
    runway: '2.650 m × 45 m',
    trafficSeries: [36, 51, 63, 59, 65, 57, 45],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'CCTV · PIDS · X-Ray Online',
  },
  {
    iata: 'SOQ',
    name: 'Domine Eduard Osok',
    city: 'Sorong',
    region: 'Papua Barat Daya',
    lon: 131.28,
    lat: -0.89,
    category: 'DOMESTIK',
    corridor: 'TIMUR',
    dailyFlights: 42,
    passengersPerDay: '6.200',
    runway: '2.500 m × 45 m',
    trafficSeries: [31, 45, 58, 53, 60, 49, 36],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'FIDS · PAS · Radio Online',
  },
  {
    iata: 'AMQ',
    name: 'Pattimura',
    city: 'Ambon',
    region: 'Maluku',
    lon: 128.09,
    lat: -3.71,
    category: 'PERINTIS',
    corridor: 'TIMUR',
    dailyFlights: 32,
    passengersPerDay: '4.800',
    runway: '2.500 m × 45 m',
    trafficSeries: [26, 41, 52, 47, 50, 44, 31],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'PAS · Radio IGCS Online',
  },
  {
    iata: 'DJJ',
    name: 'Sentani',
    city: 'Jayapura',
    region: 'Papua',
    lon: 140.51,
    lat: -2.58,
    category: 'DOMESTIK',
    corridor: 'TIMUR',
    dailyFlights: 64,
    passengersPerDay: '9.100',
    runway: '3.000 m × 45 m',
    trafficSeries: [39, 55, 69, 64, 61, 53, 40],
    elbanReadiness: { fids: true, xray: true, cctv: true, pas: true, nav: true },
    elbanStatus: 'PIDS · FIDS · Radio Online',
  },
];

// Detailed archipelago coastlines [lon, lat] matching national command map silhouette
export const INDONESIA_ISLAND_POLYGONS: Array<Array<[number, number]>> = [
  // Sumatra
  [
    [95.3, 5.5], [96.6, 5.4], [97.8, 5.0], [99.1, 3.8], [100.3, 2.7],
    [101.8, 1.9], [103.3, 0.7], [103.9, -0.3], [104.5, -1.6], [105.7, -2.5],
    [105.9, -4.3], [105.7, -5.8], [104.5, -5.9], [103.2, -5.0], [102.0, -3.7],
    [100.8, -2.0], [99.8, -0.4], [98.7, 1.4], [97.4, 2.9], [96.0, 4.3], [95.3, 5.5],
  ],
  // Nias, Siberut & Enggano outer Sumatra islands
  [[97.1, 1.5], [97.9, 1.3], [97.8, 0.7], [97.2, 0.9], [97.1, 1.5]],
  [[98.6, -0.9], [99.4, -1.3], [99.2, -1.8], [98.5, -1.5], [98.6, -0.9]],
  // Batam, Bintan, Bangka & Belitung
  [[103.9, 1.2], [104.7, 1.2], [104.6, 0.8], [103.9, 0.9], [103.9, 1.2]],
  [[105.2, -1.5], [106.2, -1.8], [106.8, -2.7], [105.9, -3.0], [105.2, -2.2], [105.2, -1.5]],
  [[107.5, -2.5], [108.3, -2.6], [108.2, -3.2], [107.4, -3.1], [107.5, -2.5]],
  // Java + Madura
  [
    [105.3, -6.3], [106.6, -6.0], [108.4, -6.4], [110.4, -6.7], [112.7, -7.1],
    [114.5, -7.8], [114.4, -8.6], [112.6, -8.3], [110.3, -8.1], [108.0, -7.7],
    [106.2, -7.2], [105.2, -6.8], [105.3, -6.3],
  ],
  [[112.7, -6.9], [114.1, -6.9], [114.0, -7.2], [112.8, -7.2], [112.7, -6.9]],
  // Bali
  [[114.5, -8.1], [115.6, -8.2], [115.5, -8.8], [114.6, -8.7], [114.5, -8.1]],
  // Lombok, Sumbawa, Flores, Sumba & Timor
  [[116.0, -8.3], [116.7, -8.4], [116.6, -8.9], [115.9, -8.8], [116.0, -8.3]],
  [[116.8, -8.4], [118.9, -8.3], [119.1, -8.9], [117.1, -9.0], [116.8, -8.4]],
  [[119.8, -8.5], [122.9, -8.2], [123.1, -8.7], [119.9, -8.9], [119.8, -8.5]],
  [[119.0, -9.4], [120.7, -9.6], [120.5, -10.3], [119.1, -9.9], [119.0, -9.4]],
  [[123.4, -10.2], [126.9, -8.6], [127.2, -9.1], [123.8, -10.5], [123.4, -10.2]],
  // Kalimantan (Borneo Indonesia)
  [
    [108.9, 1.5], [110.4, 1.3], [112.2, 1.1], [114.4, 1.9], [116.4, 4.1],
    [117.9, 4.1], [118.8, 1.2], [117.7, -0.8], [116.5, -2.5], [116.1, -3.6],
    [114.4, -3.7], [112.2, -3.4], [110.2, -2.9], [109.1, -0.4], [108.9, 1.5],
  ],
  // Sulawesi
  [
    [119.3, -5.6], [120.4, -5.5], [120.4, -3.5], [121.4, -2.5], [122.9, -4.5],
    [122.1, -4.8], [121.6, -2.1], [123.3, -0.6], [121.4, -0.4], [120.8, 0.7],
    [124.2, 1.2], [125.2, 1.6], [124.9, 0.6], [121.6, 0.5], [120.1, 0.9],
    [119.5, -1.2], [118.8, -2.9], [119.4, -4.2], [119.3, -5.6],
  ],
  // Buton / Muna
  [[122.6, -4.6], [123.2, -5.1], [122.8, -5.6], [122.3, -5.1], [122.6, -4.6]],
  // Halmahera & Obi
  [
    [127.4, 1.9], [128.5, 1.5], [128.7, 0.4], [127.8, -0.7], [127.3, 0.5], [127.4, 1.9],
  ],
  [[127.3, -1.3], [128.1, -1.4], [128.0, -1.7], [127.3, -1.6], [127.3, -1.3]],
  // Seram & Buru
  [[127.9, -2.9], [130.7, -3.2], [130.6, -3.9], [127.9, -3.4], [127.9, -2.9]],
  [[126.0, -3.1], [127.1, -3.3], [127.0, -3.8], [126.0, -3.7], [126.0, -3.1]],
  // Papua (Indonesia half) + Biak
  [
    [130.8, -1.2], [132.6, -0.4], [134.1, -1.2], [133.5, -2.3], [135.4, -3.2],
    [137.0, -2.0], [139.2, -2.1], [141.0, -2.6], [141.0, -9.1], [138.8, -8.3],
    [136.6, -5.1], [134.5, -4.2], [132.4, -2.9], [130.8, -1.2],
  ],
  [[135.7, -0.7], [136.4, -0.9], [136.2, -1.2], [135.6, -1.0], [135.7, -0.7]],
];

// Subtle interior provincial/regional boundaries matching the cyan reference map
export const INDONESIA_PROVINCE_LINES: Array<Array<[number, number]>> = [
  [[96.4, 4.9], [97.8, 3.6]],
  [[98.1, 2.8], [99.8, 1.6]],
  [[100.2, 1.3], [102.6, 0.1]],
  [[101.6, -1.2], [104.2, -1.8]],
  [[103.1, -3.5], [105.6, -3.8]],
  [[107.6, -6.3], [107.5, -7.4]],
  [[110.5, -6.8], [110.3, -8.0]],
  [[112.1, -7.1], [111.9, -8.2]],
  [[111.7, 0.7], [112.2, -3.2]],
  [[114.6, 1.8], [114.5, -3.3]],
  [[115.6, 2.2], [117.7, 1.8]],
  [[119.5, -2.4], [121.3, -2.5]],
  [[134.1, -1.3], [134.6, -4.1]],
  [[137.4, -2.1], [137.8, -5.9]],
];

// Subtle regional/local pioneer airstrip markers (cyan dots across archipelago)
export const INDONESIA_PIONEER_DOTS: Array<[number, number]> = [
  [95.4, 5.4], [97.6, 1.1], [102.2, -3.8], [105.2, -5.2], [106.1, -2.1],
  [107.6, -6.9], [110.4, -7.0], [113.7, -8.2], [117.4, -8.5], [121.6, -8.7],
  [111.4, -2.7], [113.9, -2.2], [117.5, 0.1], [119.9, -0.9], [123.1, 0.6],
  [127.4, 0.8], [133.9, -0.9], [136.1, -1.2], [136.9, -4.5], [140.4, -8.5],
];

export function createLayoutWindows(preset: WindowsLayoutPreset): Record<WindowsAppId, WindowsWindowRect> {
  if (preset === 'focus-chrome') {
    return {
      chrome: { open: true, minimized: false, maximized: false, x: 1.5, y: 2, w: 66, h: 90, zIndex: 3 },
      milestone: { open: true, minimized: false, maximized: false, x: 68.5, y: 2, w: 30, h: 44, zIndex: 1 },
      map: { open: true, minimized: false, maximized: false, x: 68.5, y: 48, w: 30, h: 44, zIndex: 2 },
    };
  }
  if (preset === 'focus-milestone') {
    return {
      milestone: { open: true, minimized: false, maximized: false, x: 1.5, y: 2, w: 66, h: 90, zIndex: 3 },
      chrome: { open: true, minimized: false, maximized: false, x: 68.5, y: 2, w: 30, h: 44, zIndex: 1 },
      map: { open: true, minimized: false, maximized: false, x: 68.5, y: 48, w: 30, h: 44, zIndex: 2 },
    };
  }
  if (preset === 'focus-map') {
    return {
      map: { open: true, minimized: false, maximized: false, x: 1.5, y: 2, w: 66, h: 90, zIndex: 3 },
      milestone: { open: true, minimized: false, maximized: false, x: 68.5, y: 2, w: 30, h: 44, zIndex: 2 },
      chrome: { open: true, minimized: false, maximized: false, x: 68.5, y: 48, w: 30, h: 44, zIndex: 1 },
    };
  }
  if (preset === 'pip') {
    return {
      map: { open: true, minimized: false, maximized: false, x: 1, y: 1.5, w: 98, h: 93, zIndex: 1 },
      milestone: { open: true, minimized: false, maximized: false, x: 60.5, y: 49, w: 37.5, h: 44, zIndex: 5 },
      chrome: { open: true, minimized: true, maximized: false, x: 2, y: 2, w: 48, h: 44, zIndex: 2 },
    };
  }
  // Default 'overview' 3-window layout clearly readable from Mezanin U
  return {
    milestone: { open: true, minimized: false, maximized: false, x: 1, y: 2, w: 48.5, h: 90, zIndex: 2 },
    chrome: { open: true, minimized: false, maximized: false, x: 50.5, y: 2, w: 48.5, h: 43.5, zIndex: 1 },
    map: { open: true, minimized: false, maximized: false, x: 50.5, y: 47, w: 48.5, h: 45, zIndex: 3 },
  };
}

export function createDefaultWindowsState(): WindowsDesktopState {
  return {
    activeApp: 'milestone',
    layoutPreset: 'overview',
    windows: createLayoutWindows('overview'),
    hdmiConnected: true,
    chromeTab: 'google',
    chromeQuery: '',
    chromeUrl: 'https://www.google.com/',
    milestoneFilter: 'ALL',
    milestoneSoloCamId: null,
    milestoneZoom: 1.0,
    milestonePanX: 0,
    milestonePanY: 0,
    mapZoom: 1.0,
    mapPanX: 0,
    mapPanY: 0,
    mapCategoryFilter: 'ALL',
    mapRegionFilter: 'ALL',
    selectedAirportIata: 'UPG',
  };
}
