export type MezzanineModelKind =
  | 'xray_array'
  | 'wtmd_coil'
  | 'acs_board'
  | 'mcfa_loop'
  | 'pas_dsp'
  | 'fids_clock'
  | 'cisco_switch'
  | 'robot_rig';

export type WaveformShape = 'sine' | 'square' | 'pulse' | 'dual_carrier';

export interface MezzanineModuleSpec {
  id: string;
  code: string;
  name_id: string;
  name_en: string;
  category: string;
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
}

export const MEZZANINE_MODULES: MezzanineModuleSpec[] = [
  {
    id: 'mz-mod-xray',
    code: 'MZ-DEV-01',
    name_id: 'Array Dioda X-Ray Dual-Energy',
    name_en: 'Dual-Energy X-Ray Diode Array',
    category: 'Security Screening',
    voltage: '24V DC / 140kV Tube Ref',
    nominalVoltageV: 24.0,
    frequencyHz: 45,
    protocol: 'LVDS High-Speed Bus',
    waveform: 'dual_carrier',
    accentHex: '#06b6d4',
    modelKind: 'xray_array',
    connectors: ['J1: 24V Bus', 'J2: LVDS Data', 'J3: High/Low Energy Sync'],
    schematicBlocks: ['X-Ray Photodiode', 'Dual-Energy Filter', '16-Bit ADC', 'FPGA Image Bus'],
    summary_id: 'Detektor fotodioda L-shaped dual-energi (Organik/Inorganik/Logam) untuk pemindaian bagasi SCP.',
    summary_en: 'L-shaped dual-energy photodiode detector (Organic/Inorganic/Metal) for SCP baggage inspection.',
  },
  {
    id: 'mz-mod-wtmd',
    code: 'MZ-DEV-02',
    name_id: 'Matriks Koil Eddy-Current WTMD',
    name_en: 'WTMD Eddy-Current Coil Matrix',
    category: 'Security Screening',
    voltage: '±12V DC Pulse',
    nominalVoltageV: 12.0,
    frequencyHz: 18,
    protocol: 'RS-485 Zone Telemetry',
    waveform: 'pulse',
    accentHex: '#38bdf8',
    modelKind: 'wtmd_coil',
    connectors: ['TX1-TX6 Coil Out', 'RX1-RX6 Sense In', 'SYNC Optical Bus'],
    schematicBlocks: ['Pulse Generator', 'TX Excitation Coil', 'Eddy Receiver', 'DSP Alarm Logic'],
    summary_id: 'Pembangkit pulsa elektromagnetik multi-zona untuk mendeteksi distorsi arus eddy logam konduktif.',
    summary_en: 'Multi-zone electromagnetic pulse exciter detecting conductive metal eddy-current distortion.',
  },
  {
    id: 'mz-mod-acs',
    code: 'MZ-DEV-03',
    name_id: 'Kontroler ACS RFID & Flap Barrier',
    name_en: 'RFID & Flap Barrier Controller',
    category: 'Access Control',
    voltage: '24V DC / OSDP',
    nominalVoltageV: 24.0,
    frequencyHz: 14,
    protocol: 'RS-485 OSDP v2 + Wiegand',
    waveform: 'square',
    accentHex: '#22c55e',
    modelKind: 'acs_board',
    connectors: ['P1: RFID 13.56MHz', 'P2: Maglock NC/COM', 'P3: Fire Override Input'],
    schematicBlocks: ['MIFARE Reader', 'OSDP Crypto MCU', 'MOSFET Relay', 'Flap Servo Drive'],
    summary_id: 'Unit pengontrol akses biometrik/RFID dengan interlock otomatis pelepasan kunci saat sinyal kebakaran aktif.',
    summary_en: 'RFID/biometric access controller featuring automatic fail-safe release upon fire alarm override.',
  },
  {
    id: 'mz-mod-mcfa',
    code: 'MZ-DEV-04',
    name_id: 'Kartu Loop Addressable MCFA Notifier',
    name_en: 'Notifier MCFA Addressable Loop Card',
    category: 'Life Safety',
    voltage: '24V SLC Class-A',
    nominalVoltageV: 24.2,
    frequencyHz: 28,
    protocol: 'FlashScan SLC Polling',
    waveform: 'pulse',
    accentHex: '#f43f5e',
    modelKind: 'mcfa_loop',
    connectors: ['SLC OUT +/-', 'SLC RETURN +/-', 'NAC Siren Bus'],
    schematicBlocks: ['Smoke/Heat Node', 'SLC Loop Driver', 'MCU Polling', 'NAC & PAS Trigger'],
    summary_id: 'Modul loop pengawas 159 detektor asap/panas addressable dengan redundansi jalur balik Class-A.',
    summary_en: 'Supervisory loop card polling 159 addressable smoke/heat sensors with Class-A return redundancy.',
  },
  {
    id: 'mz-mod-pas',
    code: 'MZ-DEV-05',
    name_id: 'Prosesor DSP Bosch Praesensa & OMNEO',
    name_en: 'Bosch Praesensa DSP & OMNEO Node',
    category: 'Public Address',
    voltage: '48V DC / 100V Line',
    nominalVoltageV: 48.0,
    frequencyHz: 32,
    protocol: 'AES67 / Dante IP Audio',
    waveform: 'sine',
    accentHex: '#f59e0b',
    modelKind: 'pas_dsp',
    connectors: ['OMNEO Pri/Sec', '100V Zone Ch1-8', '24V DC Backup'],
    schematicBlocks: ['Call Station Mic', 'OMNEO IP Matrix', 'Class-D 100V Amp', 'Zone Line Monitor'],
    summary_id: 'Matriks audio digital berbasis IP dengan pemantauan impedansi jalur speaker 100V secara real-time.',
    summary_en: 'IP-based digital audio matrix with continuous real-time 100V speaker line impedance supervision.',
  },
  {
    id: 'mz-mod-fids',
    code: 'MZ-DEV-06',
    name_id: 'Unit Sinkronisasi FIDS & Master Clock NTP',
    name_en: 'FIDS & NTP Master Clock Module',
    category: 'Airport Display',
    voltage: '12V PoE+ / GPS PPS',
    nominalVoltageV: 12.1,
    frequencyHz: 10,
    protocol: 'PTP IEEE-1588 / NTP v4',
    waveform: 'square',
    accentHex: '#a855f7',
    modelKind: 'fids_clock',
    connectors: ['GNSS Antenna SMA', 'Eth0 PoE+ Trunk', '1PPS Reference Out'],
    schematicBlocks: ['GPS Receiver', 'OCXO Oscillator', 'NTP/PTP Server', 'FIDS/BIDS Sync'],
    summary_id: 'Generator waktu presisi GNSS/NTP untuk menyeragamkan jadwal FIDS, BIDS, dan stempel waktu CCTV NVR.',
    summary_en: 'GNSS/NTP precision time server synchronizing FIDS, BIDS, and CCTV NVR timestamps.',
  },
  {
    id: 'mz-mod-cisco',
    code: 'MZ-DEV-07',
    name_id: 'Modul Trunk Switch Cisco Catalyst 10G',
    name_en: 'Cisco Catalyst 10G VLAN Switch Blade',
    category: 'Core Network',
    voltage: '12V Backplane / PoE',
    nominalVoltageV: 12.0,
    frequencyHz: 60,
    protocol: '802.1Q VLAN + SFP+ 10GbE',
    waveform: 'dual_carrier',
    accentHex: '#0ea5e9',
    modelKind: 'cisco_switch',
    connectors: ['SFP+ Uplink 1-4', 'RJ45 VLAN 10/20/30', 'Console RJ45 9600'],
    schematicBlocks: ['SFP+ Fiber Rx', 'L3 ASIC Fabric', 'VLAN QoS Policy', 'ELBAN Subnets'],
    summary_id: 'Saklar inti Layer-3 untuk memisahkan segmen lalu lintas CCTV, PAS Dante, FIDS, dan IP-PBX secara aman.',
    summary_en: 'Layer-3 core switch isolating CCTV, Dante PAS, FIDS, and IP-PBX traffic across dedicated VLANs.',
  },
  {
    id: 'mz-mod-actuator',
    code: 'MZ-DEV-08',
    name_id: 'Rig Aktuator Robotik & Limit Switch IoT',
    name_en: 'IoT Robotic Actuator & Limit Switch Rig',
    category: 'Mechatronics & IoT',
    voltage: '5.0V / 24V PWM',
    nominalVoltageV: 5.0,
    frequencyHz: 25,
    protocol: 'UART Serial 115200bps',
    waveform: 'square',
    accentHex: '#ec4899',
    modelKind: 'robot_rig',
    connectors: ['PWM Servo S1-S3', 'Limit SW1 NC', 'ADC0 Feedback Pin'],
    schematicBlocks: ['Serial CLI MCU', 'PWM H-Bridge', 'Robotic Arm', 'Reed Limit Switch'],
    summary_id: 'Lengan aktuator uji mekanik untuk kalibrasi interlock penghalang gerbang dan umpan balik sensor batas.',
    summary_en: 'Testbed robotic actuator arm validating gate interlock timing and mechanical limit-switch feedback.',
  },
];

export const MEZZANINE_MODULE_MAP: Record<string, MezzanineModuleSpec> = Object.fromEntries(
  MEZZANINE_MODULES.map((m) => [m.id, m])
);
