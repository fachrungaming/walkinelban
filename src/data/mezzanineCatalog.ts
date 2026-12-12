export type MezzanineModelKind =
  | 'xray_scanner'
  | 'wtmd_hhmd'
  | 'pas_system'
  | 'pabx_ippbx'
  | 'fids_telemetry'
  | 'cctv_vms'
  | 'switch_server'
  | 'ups_power';

export type WaveformShape = 'sine' | 'square' | 'pulse' | 'dual_carrier';

export type AirportTechCategory =
  | 'Keamanan & Inspeksi'
  | 'Komunikasi & Tata Suara'
  | 'Informasi & Pemantauan'
  | 'Jaringan & Catu Daya';

export interface HologramSubPartSpec {
  id: string;
  code: string;
  name_id: string;
  name_en: string;
  role_id: string;
  role_en: string;
  /** Local anchor coordinates relative to hologram center (normalized ~ -0.65..+0.65) */
  anchor: [number, number, number];
  /** Offset direction for the floating callout sprite relative to anchor */
  labelOffset: [number, number, number];
  statusTag: string;
}

export interface MezzanineModuleSpec {
  id: string;
  code: string;
  name_id: string;
  name_en: string;
  category: AirportTechCategory;
  category_en: string;
  voltage: string;
  nominalVoltageV: number;
  frequencyHz: number;
  protocol: string;
  waveform: WaveformShape;
  accentHex: string;
  modelKind: MezzanineModelKind;
  connectors: string[];
  schematicBlocks: [string, string, string, string];
  summary_id: string;
  summary_en: string;
  subParts: HologramSubPartSpec[];
}

export const MEZZANINE_MODULES: MezzanineModuleSpec[] = [
  {
    id: 'mz-mod-xray',
    code: 'ELB-01 · SCP',
    name_id: 'Unit X-Ray Rapiscan 620DV Dual-View (L1)',
    name_en: 'Rapiscan 620DV Dual-View X-Ray (F1)',
    category: 'Keamanan & Inspeksi',
    category_en: 'Security & Inspection',
    voltage: '220V AC / 140kV Anode · 24V Logic',
    nominalVoltageV: 24.0,
    frequencyHz: 45,
    protocol: 'LVDS High-Speed Imaging Bus',
    waveform: 'dual_carrier',
    accentHex: '#06b6d4',
    modelKind: 'xray_scanner',
    connectors: ['J1: Dual-View HV Tank', 'J2: L-Array LVDS Bus', 'J3: Console & VFD Conveyor'],
    schematicBlocks: ['Roller & Belt VFD', 'Monoblock 140kV', 'L-Photodiode Array', 'Dual-Monitor Desk'],
    summary_id:
      'Referensi langsung unit X-Ray Rapiscan 620DV Lantai 1: terowongan timbal, roller bed stainless, tirai pelindung, dan konsol meja 2 monitor.',
    summary_en:
      'Direct Floor 1 Rapiscan 620DV reference: lead-shielded tunnel, stainless roller beds, dual-view shroud, and dual-monitor console.',
    subParts: [
      {
        id: 'xray-tunnel',
        code: 'XR-TUNNEL',
        name_id: 'Kabinet Tunnel, Beacons & Tirai Timbal',
        name_en: 'Tunnel Cabinet, Beacons & Lead Curtain',
        role_id: 'Bodi Rapiscan 620DV, E-Stop, lampu X-Ray ON & tirai timbal',
        role_en: 'Rapiscan 620DV housing, E-Stop, corner beacons & lead curtains',
        anchor: [0, 0.14, -0.06],
        labelOffset: [0, 0.42, 0.08],
        statusTag: 'SHIELDED',
      },
      {
        id: 'xray-conveyor',
        code: 'XR-CONV',
        name_id: 'Sabuk Konveyor, Roller & Photocell',
        name_en: 'Conveyor Belt, Rollers & Photocells',
        role_id: 'Meja roller masuk/keluar & sensor fotoelektrik pemicu sinar-X',
        role_en: 'Entry/exit stainless roller tables & IR photo-barrier triggers',
        anchor: [-0.36, -0.04, 0],
        labelOffset: [-0.36, 0.28, 0.18],
        statusTag: '0.22 m/s',
      },
      {
        id: 'xray-array',
        code: 'XR-CORE',
        name_id: 'Monoblock, Array Detektor & Konsol PC',
        name_en: 'Monoblock, L-Array & Dual-Monitor PC',
        role_id: 'Generator dual-view, array L-fotodioda, DAS & meja operator 2 LCD',
        role_en: 'Dual-view generator, L-photodiode array, DAS & operator desk',
        anchor: [0.18, 0.08, 0.24],
        labelOffset: [0.42, 0.22, 0.18],
        statusTag: 'DUAL-VIEW',
      },
    ],
  },
  {
    id: 'mz-mod-wtmd',
    code: 'ELB-02 · SCP',
    name_id: 'Detektor Logam CEIA HI-PE Plus & PD140N (L1)',
    name_en: 'CEIA HI-PE Plus WTMD & PD140N HHMD (F1)',
    category: 'Keamanan & Inspeksi',
    category_en: 'Security & Inspection',
    voltage: '24V DC Supply · ±12V Pulse Coil',
    nominalVoltageV: 12.0,
    frequencyHz: 18,
    protocol: 'RS-485 Zone Telemetry',
    waveform: 'pulse',
    accentHex: '#38bdf8',
    modelKind: 'wtmd_hhmd',
    connectors: ['TX1-TX6 Excitation', 'RX1-RX6 Sense Bus', 'HHMD PD140N Cradle'],
    schematicBlocks: ['TX Coil Pillar', '6-Zone RX Sense', 'CEIA Control Bezel', 'PD140N HHMD'],
    summary_id:
      'Referensi langsung gerbang CEIA HI-PE Plus Lantai 1 lengkap dengan koil TX/RX internal, bilah LED zona, serta unit genggam PD140N di pedestal.',
    summary_en:
      'Direct Floor 1 CEIA HI-PE Plus archway with internal TX/RX coils, zone LED bars, angled control bezel, and PD140N HHMD pedestal.',
    subParts: [
      {
        id: 'wtmd-coils',
        code: 'MD-TXRX',
        name_id: 'Koil TX & RX Arus Eddy 6-Zona',
        name_en: 'TX & RX 6-Zone Eddy-Current Coils',
        role_id: 'Gulungan tembaga pemancar & penerima multi-zona di pilar kiri/kanan',
        role_en: 'Internal copper transmitter & multi-zone receiver coils in pillars',
        anchor: [0.14, 0.04, 0],
        labelOffset: [0.46, 0.18, 0.14],
        statusTag: '6 ZONES',
      },
      {
        id: 'wtmd-bridge',
        code: 'MD-CTRL',
        name_id: 'Unit Kontrol CEIA, LED Bar & Beacons',
        name_en: 'CEIA Control Head, LED Strip & Beacons',
        role_id: 'Panel LCD kontrol atas, lampu suar merah/hijau & indikator zona',
        role_en: 'Top angled control LCD, corner beacons & vertical LED strips',
        anchor: [0.14, 0.36, 0.04],
        labelOffset: [0.22, 0.32, 0.14],
        statusTag: 'SENS LV-4',
      },
      {
        id: 'wtmd-hhmd',
        code: 'MD-HHMD',
        name_id: 'Pedestal & Unit Genggam CEIA PD140N',
        name_en: 'Pedestal & CEIA PD140N HHMD Wand',
        role_id: 'Kabinet PSU/UPS SCP beserta unit HHMD CEIA PD140N di dudukan atas',
        role_en: 'SCP PSU/UPS pedestal holding the CEIA PD140N handheld detector',
        anchor: [-0.36, -0.1, 0.04],
        labelOffset: [-0.42, 0.24, 0.18],
        statusTag: 'PD140N OK',
      },
    ],
  },
  {
    id: 'mz-mod-pas',
    code: 'ELB-07 · PAS',
    name_id: 'Sistem Tata Suara BOSCH Praesensa 42U (L1)',
    name_en: 'BOSCH Praesensa 42U PAS / AAS System (F1)',
    category: 'Komunikasi & Tata Suara',
    category_en: 'Comms & Public Address',
    voltage: '48V DC / 100V Line Audio',
    nominalVoltageV: 48.0,
    frequencyHz: 32,
    protocol: 'AES67 / OMNEO IP Audio',
    waveform: 'sine',
    accentHex: '#f59e0b',
    modelKind: 'pas_system',
    connectors: ['OMNEO Fiber Pri/Sec', '100V Zone Ch1-8', 'Call Station CAN/PoE'],
    schematicBlocks: ['Call Station PTT', 'OMNEO Switch', '11x 100V Amps', 'Column/Ceil/Horn'],
    summary_id:
      'Referensi langsung rak BOSCH 42U Lantai 1 (11× Amplifier 100V, Switch OMNEO, DELTA PSU), meja Call Station PTT, serta speaker Column, Ceiling & Horn.',
    summary_en:
      'Direct Floor 1 BOSCH 42U PAS rack (11× 100V amps, OMNEO switch, DELTA PSUs), PTT Call Station desk, and Column/Ceiling/Horn speakers.',
    subParts: [
      {
        id: 'pas-amp',
        code: 'PA-42U',
        name_id: 'Rak BOSCH 42U & 11× Amplifier 100V',
        name_en: 'BOSCH 42U Rack & 11× 100V Amps',
        role_id: 'Network Controller, OMNEO Switch, 11× Power Amp & 6× DELTA 48V PSU',
        role_en: 'Controller, OMNEO Switch, 11× Class-D amps & DELTA PSUs',
        anchor: [-0.12, 0.06, -0.04],
        labelOffset: [-0.42, 0.34, 0.14],
        statusTag: '100V LINE',
      },
      {
        id: 'pas-routing',
        code: 'PA-SPK',
        name_id: 'Speaker Zona Column, Ceiling & Horn',
        name_en: 'Column, Ceiling & Horn Zone Speakers',
        role_id: 'Distribusi audio 100V ke speaker Column, Ceiling canopy & Horn IP65',
        role_en: '100V audio routing to Column, Ceiling tile & outdoor Horn units',
        anchor: [0.36, 0.18, 0.02],
        labelOffset: [0.42, 0.28, 0.12],
        statusTag: 'ROUTED',
      },
      {
        id: 'pas-call',
        code: 'PA-PTT',
        name_id: 'BOSCH Call Station PTT & Zone Keypad',
        name_en: 'BOSCH PTT Call Station & Zone Keypad',
        role_id: 'Mikrofon gooseneck operator & modul tombol pemilihan zona terminal',
        role_en: 'Operator gooseneck paging mic & terminal zone keypad',
        anchor: [0.12, -0.08, 0.18],
        labelOffset: [0.34, -0.18, 0.24],
        statusTag: 'PTT READY',
      },
    ],
  },
  {
    id: 'mz-mod-pbx',
    code: 'ELB-08 · IGCS',
    name_id: 'Sentral PABX, IGCS & Pos Radio Darat (L1)',
    name_en: 'IGCS/PABX Telecom Core & Ground Radio (F1)',
    category: 'Komunikasi & Tata Suara',
    category_en: 'Comms & Public Address',
    voltage: '48V DC Telecom Bus',
    nominalVoltageV: 48.0,
    frequencyHz: 24,
    protocol: 'SIP 2.0 / UHF-VHF Trunking IGCS',
    waveform: 'dual_carrier',
    accentHex: '#10b981',
    modelKind: 'pabx_ippbx',
    connectors: ['IGCS Trunk Base', 'UHF/VHF Mobile RIG', 'PABX EXT Hotline'],
    schematicBlocks: ['IGCS/PABX Rack', 'Base Antena', 'Meja HT Charger', 'ARFF Crash Car'],
    summary_id:
      'Referensi langsung Pos Radio & PABX Lantai 1: rak Base Station IGCS/PABX berantena, meja pengisi HT & RIG, serta unit ARFF Crash Car.',
    summary_en:
      'Direct Floor 1 Radio & PABX station: IGCS/PABX base-station rack, HT/Mobile RIG desk, and ARFF Crash Car transceiver unit.',
    subParts: [
      {
        id: 'pbx-trunk',
        code: 'RC-IGCS',
        name_id: 'Rak Sentral PABX & Base Station IGCS',
        name_en: 'IGCS Base Station & PABX Switch Rack',
        role_id: 'Kabinet 5-blade trunking IGCS/PABX & antena repeater atas',
        role_en: '5-blade IGCS/PABX trunking cabinet & overhead repeater antenna',
        anchor: [0.34, 0.08, 0.12],
        labelOffset: [0.4, 0.28, 0.14],
        statusTag: 'TRUNK UP',
      },
      {
        id: 'pbx-ext',
        code: 'RC-DESK',
        name_id: 'Meja Charger HT & Radio RIG Base',
        name_en: 'HT Charger Desk & Mobile RIG Unit',
        role_id: 'Dua unit HT UHF/VHF & transceiver RIG untuk koordinasi darat',
        role_en: 'Dual UHF/VHF handhelds & base RIG transceiver unit',
        anchor: [-0.08, -0.06, 0.24],
        labelOffset: [-0.42, -0.06, 0.22],
        statusTag: '24 EXT',
      },
      {
        id: 'pbx-turret',
        code: 'RC-ARFF',
        name_id: 'Unit ARFF Crash Car & Whip Antena',
        name_en: 'ARFF Crash Car & Roof Whip Antenna',
        role_id: 'Kendaraan pertolongan darurat ber-transceiver RIG & lightbar',
        role_en: 'Emergency response vehicle fitted with mobile RIG & whip antenna',
        anchor: [-0.14, 0.04, -0.14],
        labelOffset: [-0.44, 0.3, -0.06],
        statusTag: 'MOBILE OK',
      },
    ],
  },
  {
    id: 'mz-mod-fids',
    code: 'ELB-05 · FIDS',
    name_id: 'Totem Kiosk FIDS 55" & Master Clock (L1)',
    name_en: 'Standing FIDS Kiosk & Master Clock (F1)',
    category: 'Informasi & Pemantauan',
    category_en: 'Information & Monitoring',
    voltage: '12V PoE+ / 220V Display',
    nominalVoltageV: 12.1,
    frequencyHz: 10,
    protocol: 'PTP IEEE-1588 · AODB JSON',
    waveform: 'square',
    accentHex: '#a855f7',
    modelKind: 'fids_telemetry',
    connectors: ['LAN Port 1 Uplink', 'LAN Port 2 FIDS Media', 'LAN Port 3 Master Clock'],
    schematicBlocks: ['Switch LAN 8-Port', 'Media Player PC', 'LCD FIDS 55"', 'LED Master Clock'],
    summary_id:
      'Referensi langsung Totem Kiosk FIDS Lantai 1 di Concourse: layar jadwal penerbangan 55" live, switch LAN internal, & Master Clock LED merah.',
    summary_en:
      'Direct Floor 1 Concourse FIDS kiosk reference: live 55" portrait flight board, internal 8-port LAN switch & media player, and red LED Master Clock.',
    subParts: [
      {
        id: 'fids-boards',
        code: 'AV-FIDS',
        name_id: 'Kiosk FIDS 55", Media Player & Switch LAN',
        name_en: '55" FIDS Display, Media Player & Switch',
        role_id: 'Layar jadwal penerbangan AODB real-time, thin-client & switch internal',
        role_en: 'Real-time AODB departure display, thin-client & internal switch',
        anchor: [0, -0.04, 0],
        labelOffset: [-0.48, 0.14, 0.14],
        statusTag: 'AODB SYNC',
      },
      {
        id: 'fids-clock',
        code: 'AV-CLK',
        name_id: 'Master/Slave Clock LED Dot-Matrix',
        name_en: 'Red LED Dot-Matrix Master/Slave Clock',
        role_id: 'Jam digital sinkronisasi NTP/GPS terpasang di sudut kanan atas kiosk',
        role_en: 'NTP/GPS-synchronized digital clock mounted on kiosk upper right',
        anchor: [0.08, 0.38, 0.04],
        labelOffset: [0.42, 0.22, 0.12],
        statusTag: 'NTP LOCKED',
      },
    ],
  },
  {
    id: 'mz-mod-cctv',
    code: 'ELB-03 · CCTV',
    name_id: 'Sistem CCTV Hikvision, Sony IPELA & PIDS (L1)',
    name_en: 'CCTV PTZ/Bullet/Fisheye, 2U NVR & PIDS (F1)',
    category: 'Informasi & Pemantauan',
    category_en: 'Information & Monitoring',
    voltage: '24V AC / PoE++ 60W',
    nominalVoltageV: 24.0,
    frequencyHz: 30,
    protocol: 'ONVIF Profile S/T · RTSP H.265',
    waveform: 'sine',
    accentHex: '#0ea5e9',
    modelKind: 'cctv_vms',
    connectors: ['PoE++ RJ45', 'Optical Fiber SFP', 'NVR RAID-10 Storage'],
    schematicBlocks: ['PTZ/Bullet/Fisheye', 'Radar PIDS', 'Fiber Converter', 'Hikvision 2U NVR'],
    summary_id:
      'Referensi langsung tiang pengawasan CCTV & PIDS Lantai 1: Hikvision Speed Dome PTZ, Sony IPELA Bullet, Fisheye, kotak Fiber, Radar PIDS, & NVR 2U.',
    summary_en:
      'Direct Floor 1 surveillance mast: Hikvision PTZ Speed Dome, Sony IPELA Bullet, Fisheye dome, optical fiber box, PIDS radar & 2U NVR.',
    subParts: [
      {
        id: 'cctv-ptz',
        code: 'CP-CAMS',
        name_id: 'Kamera Hikvision PTZ, Sony Bullet & Fisheye',
        name_en: 'Hikvision PTZ, Sony Bullet & Fisheye',
        role_id: 'Kubah PTZ berputar 360°, kamera peluru tetap & kamera fisheye atas',
        role_en: 'Rotating PTZ speed dome, fixed bullet & overhead fisheye camera',
        anchor: [0, 0.32, 0.06],
        labelOffset: [-0.46, 0.24, 0.16],
        statusTag: 'LIVE 30FPS',
      },
      {
        id: 'cctv-vms',
        code: 'CP-NVR',
        name_id: 'NVR Hikvision 2U, Fiber Box & Radar PIDS',
        name_en: '2U PoE NVR, Optical Fiber & PIDS Radar',
        role_id: 'Perekam NVR 16-port di rak meja, konverter optik & sensor radar pagar',
        role_en: '16-port PoE NVR pedestal, fiber junction & perimeter PIDS radar',
        anchor: [0.18, -0.14, 0.02],
        labelOffset: [0.44, 0.08, 0.16],
        statusTag: '8/8 STREAM',
      },
    ],
  },
  {
    id: 'mz-mod-cisco',
    code: 'ELB-SRV · 42U',
    name_id: 'Rak Jaringan 42U Ruang Server (L1)',
    name_en: 'Floor 1 Server Room 42U Network Rack',
    category: 'Jaringan & Catu Daya',
    category_en: 'Network & Power',
    voltage: '12V Backplane / 220V Dual PSU',
    nominalVoltageV: 12.0,
    frequencyHz: 60,
    protocol: '802.1Q VLAN · SFP+ 10GbE',
    waveform: 'dual_carrier',
    accentHex: '#22d3ee',
    modelKind: 'switch_server',
    connectors: ['24P Cat6A Patch', 'MikroTik CRS326/CCR2004', 'Dell R360 & KVM'],
    schematicBlocks: ['Patch Panel 40U', 'CRS326 & CCR2004', 'KVM Console 18.5"', 'Dell PowerEdge R360'],
    summary_id:
      'Referensi langsung Rak 42U Ruang Server Lantai 1: Patch Panel 24P, MikroTik CRS326 & CCR2004, Konsol KVM lipat, Server Dell R360, & kipas atap.',
    summary_en:
      'Direct Floor 1 Server Room 42U Rack: 24P Patch Panel, MikroTik CRS326 & CCR2004, hinged 18.5" KVM Console, Dell R360 server & roof fans.',
    subParts: [
      {
        id: 'net-switch',
        code: 'U24-40U',
        name_id: 'Patch Panel, MikroTik CRS326 & CCR2004',
        name_en: 'Patch Panel, MikroTik CRS326 & CCR2004',
        role_id: 'Kabel patch Cat6A terstruktur, switch VLAN & router core 10G SFP+',
        role_en: 'Structured Cat6A patch cords, VLAN switch & 10G SFP+ core router',
        anchor: [0, 0.22, 0.08],
        labelOffset: [-0.46, 0.24, 0.16],
        statusTag: 'VLAN 99.8%',
      },
      {
        id: 'net-server',
        code: 'U12-18U',
        name_id: 'Dell PowerEdge R360, KVM & Kipas 42U',
        name_en: 'Dell PowerEdge R360, KVM & 42U Fans',
        role_id: 'Server komputasi 1U, laci monitor KVM 18.5" & pendingin 4-kipas atas',
        role_en: '1U compute server, 18.5" clamshell KVM drawer & 4-fan exhaust',
        anchor: [0, -0.1, 0.1],
        labelOffset: [0.46, 0.08, 0.16],
        statusTag: 'RAID-10 OK',
      },
    ],
  },
  {
    id: 'mz-mod-ups',
    code: 'ELB-04 · PWR',
    name_id: 'Catu Daya APC Smart-UPS & Proteksi MCFA (L1)',
    name_en: 'APC Smart-UPS 3000VA & MCFA Access Protection (F1)',
    category: 'Jaringan & Catu Daya',
    category_en: 'Network & Power',
    voltage: '220V AC / 48V DC Battery · 24V MCFA',
    nominalVoltageV: 48.0,
    frequencyHz: 50,
    protocol: 'SNMP v3 · Modbus RTU · Fire Interlock',
    waveform: 'sine',
    accentHex: '#22c55e',
    modelKind: 'ups_power',
    connectors: ['APC 3000VA AC Bus', '6-Way Schuko PDU', 'MCFA Fire Interlock'],
    schematicBlocks: ['APC Smart-UPS 2U', '6-Way Schuko PDU', 'Flap Barrier Lock', 'Panel MCFA & Strobe'],
    summary_id:
      'Referensi langsung sistem proteksi & catu daya Lantai 1: unit APC Smart-UPS C 3000VA + PDU 6-Way dari Rak 42U bersanding dengan gerbang Akses & MCFA.',
    summary_en:
      'Direct Floor 1 power & protection assembly: 42U APC Smart-UPS C 3000VA + 6-Way PDU paired with Restricted Zone Access & MCFA Fire Panel.',
    subParts: [
      {
        id: 'ups-inverter',
        code: 'U06-UPS',
        name_id: 'APC Smart-UPS C 3000VA & 6-Way PDU',
        name_en: 'APC Smart-UPS C 3000VA & 6-Way PDU',
        role_id: 'Unit UPS LCD 2U & strip distribusi daya Schuko 6-soket dari Rak 42U',
        role_en: '2U LCD UPS & 6-way Schuko rackmount PDU from Floor 1 42U rack',
        anchor: [-0.36, -0.06, 0.06],
        labelOffset: [-0.44, 0.24, 0.16],
        statusTag: '231V · 100%',
      },
      {
        id: 'ups-battery',
        code: 'AF-LOCK',
        name_id: 'Flap Barrier, Maglock & Reader RFID',
        name_en: 'Flap Barrier, Maglock & RFID Reader',
        role_id: 'Gerbang akses terproteksi interlock pelepas otomatis saat alarm api',
        role_en: 'Access control flap barrier with fail-safe fire alarm interlock',
        anchor: [0.06, -0.04, 0.04],
        labelOffset: [0.04, 0.42, 0.12],
        statusTag: 'FAIL-SAFE',
      },
      {
        id: 'ups-relay',
        code: 'AF-MCFA',
        name_id: 'Panel Fire Alarm MCFA, MCP & Strobe',
        name_en: 'MCFA Fire Panel, Call Point & Strobe',
        role_id: 'Panel kontrol alarm kebakaran, detektor asap, tombol pecah kaca & sirine',
        role_en: 'Fire alarm control panel, smoke detector, manual call point & strobe',
        anchor: [0.36, 0.1, 0.08],
        labelOffset: [0.44, 0.2, 0.16],
        statusTag: 'ARMED',
      },
    ],
  },
];

export const MEZZANINE_MODULE_MAP: Record<string, MezzanineModuleSpec> = Object.fromEntries(
  MEZZANINE_MODULES.map((m) => [m.id, m])
);
