export type VoiceIntentId =
  | 'LIGHT_ON'
  | 'LIGHT_OFF'
  | 'FLOOR_2'
  | 'FLOOR_1'
  | 'TOUR_START'
  | 'TOUR_STOP'
  | 'GOTO_XRAY'
  | 'GOTO_FIDS'
  | 'GOTO_SERVER'
  | 'GOTO_PAS'
  | 'GOTO_VIDEOTRON'
  | 'GOTO_CONSOLE'
  | 'GOTO_BAGGAGE'
  | 'GOTO_TOC'
  | 'OPEN_WINDOWS_CHROME'
  | 'OPEN_WINDOWS_MAP'
  | 'OPEN_WINDOWS_MILESTONE';

export interface VoiceIntentDefinition {
  id: VoiceIntentId;
  category: 'lighting' | 'navigation' | 'equipment' | 'workspace';
  label_id: string;
  label_en: string;
  samplePhrase: string;
  exactPhrases: string[];
  keywordGroups: string[][];
}

export interface ParsedVoiceIntent {
  matched: boolean;
  intentId: VoiceIntentId | null;
  confidence: number; // 0..1
  normalizedText: string;
  actionLabel_id: string;
  actionLabel_en: string;
  suggestions: string[];
}

const FILLER_WORDS = new Set([
  'tolong',
  'coba',
  'bisakah',
  'bisa',
  'mohon',
  'silakan',
  'silahkan',
  'ayo',
  'yuk',
  'dong',
  'deh',
  'nih',
  'ya',
  'yah',
  'lah',
  'kah',
  'sekarang',
  'langsung',
  'tampilkan',
  'tunjukan',
  'tunjukkan',
  'tolonglah',
  'minta',
]);

// Extensible Voice Intent Registry (FR-VC-05)
export const VOICE_INTENT_REGISTRY: VoiceIntentDefinition[] = [
  {
    id: 'LIGHT_ON',
    category: 'lighting',
    label_id: 'Nyalakan Lampu & Mode Siang',
    label_en: 'Turn Lights ON & Day Mode',
    samplePhrase: 'Nyalakan lampu',
    exactPhrases: [
      'nyalakan lampu',
      'hidupkan lampu',
      'terangi ruangan',
      'mode siang',
      'lampu nyala',
      'buka lampu',
      'nyalakan semua lampu',
      'hidupkan semua lampu',
      'terang',
      'turn on lights',
      'day mode',
    ],
    keywordGroups: [
      ['nyala', 'lampu'],
      ['nyalakan', 'lampu'],
      ['hidup', 'lampu'],
      ['hidupkan', 'lampu'],
      ['terang', 'ruang'],
      ['mode', 'siang'],
      ['siang'],
      ['lampu', 'on'],
    ],
  },
  {
    id: 'LIGHT_OFF',
    category: 'lighting',
    label_id: 'Matikan Lampu & Mode Malam',
    label_en: 'Dim/Turn Lights OFF & Night Mode',
    samplePhrase: 'Matikan lampu',
    exactPhrases: [
      'matikan lampu',
      'padamkan lampu',
      'gelapkan ruangan',
      'mode malam',
      'lampu mati',
      'matikan semua lampu',
      'gelap',
      'turn off lights',
      'night mode',
    ],
    keywordGroups: [
      ['mati', 'lampu'],
      ['matikan', 'lampu'],
      ['padam', 'lampu'],
      ['padamkan', 'lampu'],
      ['gelap', 'ruang'],
      ['gelapkan'],
      ['mode', 'malam'],
      ['malam'],
      ['lampu', 'off'],
    ],
  },
  {
    id: 'FLOOR_2',
    category: 'navigation',
    label_id: 'Naik ke Lantai 2 (Mezanin U)',
    label_en: 'Go Up to Floor 2 (U-Mezzanine)',
    samplePhrase: 'Naik ke lantai 2',
    exactPhrases: [
      'naik ke lantai 2',
      'naik ke lantai dua',
      'naik menuju lift',
      'menuju lift',
      'naik lift ke lantai 2',
      'naik lift ke lantai dua',
      'pakai lift ke lantai 2',
      'ke lantai 2',
      'ke lantai dua',
      'ke mezanin',
      'naik mezanin',
      'pergi ke lantai 2',
      'pergi ke lantai dua',
      'pergi ke mezanin',
      'naik ke atas',
      'lantai 2',
      'lantai dua',
      'mezanin',
      'naik lift',
      'go to floor 2',
      'mezzanine',
    ],
    keywordGroups: [
      ['lantai', '2'],
      ['lantai', 'dua'],
      ['naik', 'atas'],
      ['naik', 'lantai'],
      ['mezanin'],
      ['mezzanine'],
      ['naik', 'lift'],
      ['menuju', 'lift'],
    ],
  },
  {
    id: 'FLOOR_1',
    category: 'navigation',
    label_id: 'Turun ke Lantai 1 (Area ELBAN)',
    label_en: 'Go Down to Floor 1 (ELBAN Floor)',
    samplePhrase: 'Turun ke lantai 1',
    exactPhrases: [
      'turun ke lantai 1',
      'turun ke lantai satu',
      'dari lift turun ke lantai 1',
      'dari lift turun ke lantai satu',
      'turun lift ke lantai 1',
      'turun menggunakan lift',
      'turun pakai lift',
      'ke lantai 1',
      'ke lantai satu',
      'ke lantai dasar',
      'pergi ke lantai 1',
      'pergi ke lantai satu',
      'turun lift ke l1',
      'turun ke bawah',
      'lantai 1',
      'lantai satu',
      'lantai dasar',
      'turun lift',
      'go to floor 1',
    ],
    keywordGroups: [
      ['lantai', '1'],
      ['lantai', 'satu'],
      ['lantai', 'dasar'],
      ['turun', 'bawah'],
      ['turun', 'lantai'],
      ['turun', 'lift'],
      ['ke', 'l1'],
    ],
  },
  {
    id: 'TOUR_STOP',
    category: 'navigation',
    label_id: 'Hentikan Tur & Kendali Bebas',
    label_en: 'Stop Tour & Return Free Control',
    samplePhrase: 'Berhenti keliling',
    exactPhrases: [
      'berhenti keliling',
      'stop tur',
      'stop tour',
      'hentikan tur',
      'diam di sini',
      'diam',
      'berhenti',
      'keluar tur',
      'selesai tur',
      'cukup keliling',
      'stop',
    ],
    keywordGroups: [
      ['berhenti', 'keliling'],
      ['stop', 'tur'],
      ['stop', 'tour'],
      ['hentikan', 'tur'],
      ['henti', 'keliling'],
      ['keluar', 'tur'],
      ['diam', 'sini'],
      ['berhenti'],
      ['stop'],
    ],
  },
  {
    id: 'TOUR_START',
    category: 'navigation',
    label_id: 'Mulai Tur Keliling (Cinematic Tour)',
    label_en: 'Start Cinematic Airport Tour',
    samplePhrase: 'Ajak saya keliling',
    exactPhrases: [
      'ajak saya keliling',
      'ajak keliling',
      'mulai tur',
      'keliling ruangan',
      'keliling bandara',
      'cinematic tour',
      'tur otomatis',
      'jalan jalan',
      'keliling',
      'start tour',
    ],
    keywordGroups: [
      ['ajak', 'keliling'],
      ['mulai', 'tur'],
      ['mulai', 'tour'],
      ['keliling', 'ruang'],
      ['keliling', 'bandara'],
      ['cinematic', 'tour'],
      ['tur', 'otomatis'],
      ['keliling'],
    ],
  },
  {
    id: 'GOTO_XRAY',
    category: 'equipment',
    label_id: 'Arahkan ke Mesin X-Ray (SCP)',
    label_en: 'Navigate to X-Ray Scanner (SCP)',
    samplePhrase: 'Pergi ke X-Ray',
    exactPhrases: [
      'pergi ke x ray',
      'pergi ke xray',
      'ke mesin x ray',
      'ke mesin xray',
      'fokus x ray',
      'fokus xray',
      'lihat x ray',
      'lihat xray',
      'mesin x ray',
      'x ray',
      'xray',
      'eksrei',
      'eks ray',
      'area scp',
      'ke scp',
    ],
    keywordGroups: [
      ['x', 'ray'],
      ['xray'],
      ['eksrei'],
      ['eks', 'ray'],
      ['pemindai'],
      ['scp'],
    ],
  },
  {
    id: 'GOTO_FIDS',
    category: 'equipment',
    label_id: 'Arahkan ke Layar FIDS (Jadwal)',
    label_en: 'Navigate to FIDS Flight Display',
    samplePhrase: 'Pergi ke FIDS',
    exactPhrases: [
      'pergi ke fids',
      'lihat fids',
      'ke layar fids',
      'fokus fids',
      'info penerbangan',
      'jadwal penerbangan',
      'papan jadwal',
      'fids',
      'concourse',
    ],
    keywordGroups: [
      ['fids'],
      ['fits'],
      ['info', 'penerbangan'],
      ['jadwal', 'penerbangan'],
      ['layar', 'jadwal'],
    ],
  },
  {
    id: 'GOTO_SERVER',
    category: 'equipment',
    label_id: 'Arahkan ke Ruang Server ELBAN',
    label_en: 'Navigate to ELBAN Server Room',
    samplePhrase: 'Pergi ke Server',
    exactPhrases: [
      'pergi ke server',
      'ke ruang server',
      'lihat server',
      'ke rack server',
      'ke rak server',
      'ruang server',
      'rak server',
      'server elban',
      'server',
    ],
    keywordGroups: [
      ['ruang', 'server'],
      ['rak', 'server'],
      ['rack', 'server'],
      ['ke', 'server'],
      ['server'],
    ],
  },
  {
    id: 'GOTO_PAS',
    category: 'equipment',
    label_id: 'Arahkan ke PAS & Panel Audio Zona',
    label_en: 'Navigate to PAS & Open Audio Zone Panel',
    samplePhrase: 'Pergi ke PAS',
    exactPhrases: [
      'pergi ke pas',
      'ke audio zona',
      'lihat pas',
      'kontrol audio zona',
      'buka pas',
      'panel pas',
      'public address',
      'speaker terminal',
      'audio zona',
      'pas',
    ],
    keywordGroups: [
      ['ke', 'pas'],
      ['lihat', 'pas'],
      ['panel', 'pas'],
      ['audio', 'zona'],
      ['public', 'address'],
      ['bosch', 'pas'],
      ['pas'],
    ],
  },
  {
    id: 'GOTO_VIDEOTRON',
    category: 'workspace',
    label_id: 'Fokus Layar Videotron Dinding',
    label_en: 'Focus Curved Back-Wall Videotron',
    samplePhrase: 'Pergi ke Videotron',
    exactPhrases: [
      'pergi ke videotron',
      'lihat videotron',
      'fokus videotron',
      'fokus layar',
      'ke videotron',
      'layar videotron',
      'videotron',
      'video tron',
    ],
    keywordGroups: [
      ['videotron'],
      ['video', 'tron'],
      ['fokus', 'layar'],
      ['layar', 'dinding'],
    ],
  },
  {
    id: 'GOTO_CONSOLE',
    category: 'workspace',
    label_id: 'Fokus Meja Konsol & Laptop Mezanin',
    label_en: 'Focus Mezzanine Console & Laptops',
    samplePhrase: 'Ke meja laptop',
    exactPhrases: [
      'ke meja laptop',
      'pergi ke meja laptop',
      'ke konsol mezanin',
      'meja konsol',
      'meja laptop',
      'lihat laptop',
      'kursi gaming',
      'meja operator',
      'workstation',
    ],
    keywordGroups: [
      ['meja', 'laptop'],
      ['meja', 'konsol'],
      ['konsol', 'mezanin'],
      ['lihat', 'laptop'],
      ['kursi', 'gaming'],
      ['meja', 'operator'],
    ],
  },
  {
    id: 'GOTO_BAGGAGE',
    category: 'equipment',
    label_id: 'Arahkan ke Baggage Claim & BIDS',
    label_en: 'Navigate to Baggage Claim & BIDS',
    samplePhrase: 'Pergi ke Baggage',
    exactPhrases: ['pergi ke baggage', 'ke bagasi', 'lihat bids', 'baggage claim', 'area bagasi'],
    keywordGroups: [['baggage'], ['bagasi'], ['bids']],
  },
  {
    id: 'GOTO_TOC',
    category: 'equipment',
    label_id: 'Arahkan ke Ruang TOC (Evaluasi)',
    label_en: 'Navigate to TOC Evaluation Room',
    samplePhrase: 'Pergi ke TOC',
    exactPhrases: ['pergi ke toc', 'ruang toc', 'meja evaluasi', 'uji kompetensi'],
    keywordGroups: [['toc'], ['evaluasi'], ['logbook']],
  },
  {
    id: 'OPEN_WINDOWS_CHROME',
    category: 'workspace',
    label_id: 'Buka Google Chrome di Windows Mezanin',
    label_en: 'Open Google Chrome in Mezzanine Windows',
    samplePhrase: 'Buka Google Chrome',
    exactPhrases: ['buka chrome', 'buka google chrome', 'buka google', 'buka browser'],
    keywordGroups: [['chrome'], ['google'], ['browser']],
  },
  {
    id: 'OPEN_WINDOWS_MAP',
    category: 'workspace',
    label_id: 'Buka Peta Bandara Indonesia',
    label_en: 'Open Indonesia Airport Map',
    samplePhrase: 'Buka Peta Indonesia',
    exactPhrases: ['buka peta', 'buka peta indonesia', 'peta bandara', 'lihat peta'],
    keywordGroups: [['peta', 'indonesia'], ['peta', 'bandara'], ['buka', 'peta']],
  },
  {
    id: 'OPEN_WINDOWS_MILESTONE',
    category: 'workspace',
    label_id: 'Buka Milestone POV (8 Kamera)',
    label_en: 'Open Milestone POV (8 Cameras)',
    samplePhrase: 'Buka Milestone',
    exactPhrases: ['buka milestone', 'buka cctv', 'lihat milestone', 'kamera milestone'],
    keywordGroups: [['milestone'], ['buka', 'cctv']],
  },
];

export function normalizeVoiceText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/x-ray/g, 'x ray')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripFillers(normalized: string): string {
  const tokens = normalized.split(' ').filter((t) => t.length > 0 && !FILLER_WORDS.has(t));
  return tokens.join(' ');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

function phraseSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 0;
  return 1 - levenshtein(a, b) / maxLen;
}

export function parseVoiceIntent(rawText: string): ParsedVoiceIntent {
  const normalized = normalizeVoiceText(rawText);
  const cleaned = stripFillers(normalized) || normalized;

  if (!cleaned) {
    return {
      matched: false,
      intentId: null,
      confidence: 0,
      normalizedText: normalized,
      actionLabel_id: 'Tidak ada suara terdeteksi',
      actionLabel_en: 'No speech detected',
      suggestions: ['Nyalakan lampu', 'Naik ke lantai 2', 'Pergi ke X-Ray', 'Ajak saya keliling'],
    };
  }

  const tokens = cleaned.split(' ');
  let bestDef: VoiceIntentDefinition | null = null;
  let bestScore = 0;

  for (const def of VOICE_INTENT_REGISTRY) {
    let defScore = 0;

    // 1. Exact or near-exact phrase match
    for (const phrase of def.exactPhrases) {
      if (cleaned === phrase || normalized === phrase) {
        defScore = Math.max(defScore, 1.0);
        break;
      }
      if (cleaned.includes(phrase) || normalized.includes(phrase)) {
        // Long phrase containment has very high confidence
        const bonus = Math.min(0.96, 0.8 + phrase.length * 0.01);
        defScore = Math.max(defScore, bonus);
      } else {
        const sim = phraseSimilarity(cleaned, phrase);
        if (sim >= 0.72) {
          defScore = Math.max(defScore, sim * 0.92);
        }
      }
    }

    // 2. Keyword group matching (handles natural phrasing & Indonesian speech-recognition variations)
    for (const group of def.keywordGroups) {
      let matchedTokens = 0;
      for (const kw of group) {
        const hit = tokens.some(
          (tok) => tok === kw || tok.includes(kw) || (kw.length >= 4 && phraseSimilarity(tok, kw) >= 0.78)
        );
        if (hit) matchedTokens++;
      }
      if (matchedTokens === group.length) {
        // Specific multi-keyword groups score higher than single-keyword fallbacks
        const groupScore = group.length >= 2 ? 0.88 : 0.72;
        defScore = Math.max(defScore, groupScore);
      }
    }

    if (defScore > bestScore) {
      bestScore = defScore;
      bestDef = def;
    }
  }

  // Confidence guardrail: avoid accidental triggers on low-similarity noise
  if (!bestDef || bestScore < 0.6) {
    // Find top 3 closest sample phrases as helpful fallback suggestions
    const ranked = VOICE_INTENT_REGISTRY.map((def) => {
      let s = 0;
      for (const p of def.exactPhrases) {
        s = Math.max(s, phraseSimilarity(cleaned, p));
      }
      return { phrase: def.samplePhrase, s };
    })
      .sort((a, b) => b.s - a.s)
      .slice(0, 4)
      .map((r) => r.phrase);

    return {
      matched: false,
      intentId: null,
      confidence: Number(bestScore.toFixed(2)),
      normalizedText: normalized,
      actionLabel_id: 'Perintah belum dikenali',
      actionLabel_en: 'Command not recognized',
      suggestions: ranked,
    };
  }

  return {
    matched: true,
    intentId: bestDef.id,
    confidence: Number(bestScore.toFixed(2)),
    normalizedText: normalized,
    actionLabel_id: bestDef.label_id,
    actionLabel_en: bestDef.label_en,
    suggestions: [],
  };
}
