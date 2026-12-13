import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Mic,
  MicOff,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { Language } from '../types/elban';
import { VoiceEngineMode, VoiceSensorStatus } from '../hooks/useVoiceCommands';
import {
  ParsedVoiceIntent,
  VOICE_INTENT_REGISTRY,
  VoiceIntentDefinition,
} from '../utils/voiceCommandEngine';

interface VoiceCommandBarProps {
  lang: Language;
  supported: boolean;
  listening: boolean;
  micActive: boolean;
  micLevel: number;
  transcribing?: boolean;
  engineMode?: VoiceEngineMode;
  status: VoiceSensorStatus;
  transcript: string;
  lastResult: ParsedVoiceIntent | null;
  errorMsg: string | null;
  panelOpen: boolean;
  hologramActive?: boolean;
  onToggleListening: () => void;
  onFlushRecordedSpeech?: () => void;
  onClosePanel: () => void;
  onSubmitTextCommand: (text: string) => void;
}

const CATEGORY_TITLES: Record<VoiceIntentDefinition['category'], { id: string; en: string }> = {
  lighting: { id: 'Pencahayaan', en: 'Lighting' },
  navigation: { id: 'Lantai & Tur', en: 'Floors & Tour' },
  equipment: { id: 'Peralatan ELBAN', en: 'ELBAN Equipment' },
  workspace: { id: 'Mezanin & Windows', en: 'Mezzanine & Windows' },
};

const QUICK_FEATURED_IDS = [
  'LIGHT_ON',
  'LIGHT_OFF',
  'FLOOR_2',
  'FLOOR_1',
  'TOUR_START',
  'TOUR_STOP',
  'GOTO_XRAY',
  'GOTO_FIDS',
  'GOTO_SERVER',
  'GOTO_PAS',
  'GOTO_VIDEOTRON',
  'GOTO_CONSOLE',
] as const;

const HOLOGRAM_QUICK_IDS = [
  'HOLOGRAM_EQUIP_PAS',
  'HOLOGRAM_EQUIP_XRAY',
  'HOLOGRAM_EQUIP_WTMD',
  'HOLOGRAM_EQUIP_PABX',
  'HOLOGRAM_EQUIP_FIDS',
  'HOLOGRAM_EQUIP_CCTV',
  'HOLOGRAM_EQUIP_SWITCH',
  'HOLOGRAM_EQUIP_UPS',
  'HOLOGRAM_SCALE',
  'HOLOGRAM_LABELS_TOGGLE',
  'HOLOGRAM_DISCONNECT',
] as const;

export const VoiceCommandBar: React.FC<VoiceCommandBarProps> = ({
  lang,
  supported,
  listening,
  micActive,
  micLevel,
  transcribing = false,
  engineMode = 'speech',
  status,
  transcript,
  lastResult,
  errorMsg,
  panelOpen,
  hologramActive = false,
  onToggleListening,
  onFlushRecordedSpeech,
  onClosePanel,
  onSubmitTextCommand,
}) => {
  const [textInput, setTextInput] = useState('');
  const [catalogOpen, setCatalogOpen] = useState(false);

  const visible =
    panelOpen ||
    listening ||
    status === 'executed' ||
    status === 'fallback' ||
    status === 'error';

  if (!visible) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = textInput.trim();
    if (!val) return;
    onSubmitTextCommand(val);
    setTextInput('');
  };

  const activeQuickIds = hologramActive ? HOLOGRAM_QUICK_IDS : QUICK_FEATURED_IDS;
  const featuredCommands = activeQuickIds
    .map((id) => VOICE_INTENT_REGISTRY.find((item) => item.id === id))
    .filter((item): item is VoiceIntentDefinition => Boolean(item));

  const borderTone =
    status === 'executed'
      ? 'border-emerald-400/70'
      : status === 'fallback' || status === 'error'
        ? 'border-amber-400/70'
        : listening
          ? 'border-[#FFDB00]/75'
          : 'border-[#525252]';

  const containerPositionClass = hologramActive
    ? 'fixed top-[68px] left-1/2 -translate-x-1/2 lg:left-4 lg:translate-x-0 z-25 w-[min(640px,94vw)] lg:w-[min(560px,calc(100vw-475px))]'
    : 'fixed top-[68px] left-1/2 -translate-x-1/2 z-25 w-[min(680px,94vw)]';

  return (
    <div className={containerPositionClass}>
      <div
        className={`bg-[#222630]/96 border ${borderTone} rounded-2xl shadow-2xl px-3.5 py-2.5 text-[#F5F3EE]`}
      >
        {/* Top Row: Sensor Status + Live Transcript / Feedback + Controls */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onToggleListening}
              title={
                listening
                  ? lang === 'id' ? 'Matikan Sensor Suara (V)' : 'Stop Voice Sensor (V)'
                  : lang === 'id' ? 'Aktifkan Sensor Suara (V)' : 'Start Voice Sensor (V)'
              }
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors border ${
                listening
                  ? 'bg-[#FFDB00] text-[#242424] border-[#FFDB00]'
                  : 'bg-[#2f3543] hover:bg-[#3d4456] text-[#F5F3EE] border-[#4f5668]'
              }`}
            >
              {listening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4 text-[#C4C1B9]" />}
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-tech">
                <span
                  className={`font-bold px-1.5 py-0.5 rounded ${
                    listening
                      ? 'bg-[#FFDB00]/20 text-[#FFDB00]'
                      : status === 'executed'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : status === 'fallback' || status === 'error'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-700/70 text-slate-300'
                  }`}
                >
                  {transcribing
                    ? lang === 'id' ? 'MEMPROSES SUARA...' : 'PROCESSING VOICE...'
                    : listening
                      ? engineMode === 'recorder'
                        ? lang === 'id' ? 'MENDENGARKAN (MIC AI)' : 'LISTENING (AI MIC)'
                        : lang === 'id' ? 'MENDENGARKAN (id-ID)' : 'LISTENING (id-ID)'
                      : status === 'executed'
                        ? lang === 'id' ? 'AKSI DIJALANKAN' : 'ACTION EXECUTED'
                        : status === 'fallback'
                          ? lang === 'id' ? 'SARAN PERINTAH' : 'COMMAND SUGGESTIONS'
                          : status === 'error'
                            ? lang === 'id' ? 'MODE TEKS / FALLBACK' : 'TEXT FALLBACK'
                            : lang === 'id' ? 'KONTROL SUARA SIAP' : 'VOICE CONTROL READY'}
                </span>

                {listening && (
                  <span
                    className="inline-flex items-end gap-0.5 h-3.5 px-1.5 py-0.5 rounded bg-[#181b22] border border-[#FFDB00]/40"
                    title={micActive ? (lang === 'id' ? 'Mikrofon Aktif' : 'Microphone Live') : (lang === 'id' ? 'Menyiapkan Mikrofon' : 'Starting Microphone')}
                  >
                    {[0.18, 0.36, 0.56, 0.76, 0.92].map((thresh, idx) => {
                      const activeBar = micActive && micLevel >= thresh * 0.65;
                      return (
                        <span
                          key={idx}
                          className={`w-1 rounded-xs transition-all duration-75 ${
                            activeBar ? 'bg-emerald-400' : micActive ? 'bg-[#FFDB00]/40' : 'bg-slate-600'
                          }`}
                          style={{ height: `${Math.round((0.35 + idx * 0.16) * 100)}%` }}
                        />
                      );
                    })}
                    <span className="text-[10px] text-emerald-300 font-semibold ml-1">
                      {micActive ? 'MIC ON' : 'MIC...'}
                    </span>
                  </span>
                )}

                {status === 'executed' && lastResult && (
                  <span className="text-emerald-300 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="truncate">
                      {lang === 'id' ? lastResult.actionLabel_id : lastResult.actionLabel_en}
                    </span>
                  </span>
                )}
              </div>

              {/* Transcript / Error / Idle Prompt */}
              <div className="text-xs text-[#E6E3DC] mt-0.5 truncate">
                {errorMsg ? (
                  <span className="text-amber-200">{errorMsg}</span>
                ) : transcribing ? (
                  <span className="text-sky-300 font-medium">
                    {lang === 'id'
                      ? 'Mengenali perintah suara Anda dari mikrofon...'
                      : 'Recognizing your spoken command from microphone...'}
                  </span>
                ) : transcript ? (
                  <span>
                    <span className="text-[#9E9B93] mr-1">
                      {lang === 'id' ? 'Terucap:' : 'Heard:'}
                    </span>
                    <span className="font-semibold text-white">&ldquo;{transcript}&rdquo;</span>
                  </span>
                ) : listening ? (
                  <span className="text-[#D6D3CB]">
                    {hologramActive
                      ? lang === 'id'
                        ? 'Mode suara Hologram aktif — ucapkan: "Tampilkan PAS pada proyektor hologram", "Tampilkan X-Ray", "FIDS", "CCTV"'
                        : 'Hologram voice active — say: "Tampilkan PAS pada proyektor hologram", "X-Ray", "FIDS", "CCTV"'
                      : lang === 'id'
                        ? 'Mikrofon aktif — silakan bicara: "Nyalakan lampu", "Naik ke lantai 2", "Ajak saya keliling"'
                        : 'Microphone active — speak now: "Nyalakan lampu", "Naik ke lantai 2", "Ajak saya keliling"'}
                  </span>
                ) : (
                  <span className="text-[#BDBAB2]">
                    {supported
                      ? lang === 'id'
                        ? 'Tekan ikon Mic atau ketik perintah Bahasa Indonesia di bawah.'
                        : 'Click Mic or type an Indonesian voice command below.'
                      : lang === 'id'
                        ? 'Gunakan kotak teks atau tombol perintah cepat di bawah.'
                        : 'Use the text box or quick command buttons below.'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {listening && micActive && onFlushRecordedSpeech && (
              <button
                type="button"
                onClick={onFlushRecordedSpeech}
                disabled={transcribing}
                title={
                  lang === 'id'
                    ? 'Proses suara yang baru diucapkan sekarang'
                    : 'Process spoken audio immediately'
                }
                className="px-2 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-55 text-[#0f172a] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Send className="w-3 h-3" />
                <span>{lang === 'id' ? 'Kirim Suara' : 'Send Voice'}</span>
              </button>
            )}
            {supported && !listening && (
              <button
                type="button"
                onClick={onToggleListening}
                className="px-2.5 py-1 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Aktifkan Mic' : 'Enable Mic'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setCatalogOpen((v) => !v)}
              className="px-2 py-1 rounded-lg bg-[#2e3442] hover:bg-[#3b4254] border border-[#4a5163] text-[11px] font-semibold text-[#E6E3DC] flex items-center gap-1 cursor-pointer transition-colors"
              title={lang === 'id' ? 'Lihat Semua Perintah Suara' : 'View All Voice Commands'}
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#FFDB00]" />
              <span className="hidden sm:inline">{lang === 'id' ? 'Katalog' : 'Catalog'}</span>
              {catalogOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {panelOpen && (
              <button
                type="button"
                onClick={onClosePanel}
                className="p-1.5 rounded-lg hover:bg-[#353b4a] text-[#C4C1B9] cursor-pointer transition-colors"
                title={lang === 'id' ? 'Tutup Panel Suara' : 'Close Voice Panel'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Unrecognized Command Guardrail & Closest Suggestions */}
        {status === 'fallback' && lastResult && lastResult.suggestions.length > 0 && (
          <div className="mt-2 pt-2 border-t border-[#3b4150] flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-amber-300 font-semibold flex items-center gap-1 mr-1">
              <Sparkles className="w-3.5 h-3.5" />
              {lang === 'id' ? 'Mungkin maksud Anda:' : 'Did you mean:'}
            </span>
            {lastResult.suggestions.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => onSubmitTextCommand(phrase)}
                className="px-2 py-0.5 rounded-md bg-[#333948] hover:bg-[#FFDB00] hover:text-[#242424] border border-[#4c5468] text-[#F5F3EE] text-[11px] font-semibold cursor-pointer transition-colors"
              >
                &ldquo;{phrase}&rdquo;
              </button>
            ))}
          </div>
        )}

        {/* Text Fallback Input + Quick Command Strip (shown when panel is open or mic unavailable) */}
        {(panelOpen || !supported || status === 'error') && (
          <div className="mt-2 pt-2 border-t border-[#383e4d] flex flex-col gap-2">
            <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={
                  hologramActive
                    ? lang === 'id'
                      ? 'Ucapkan/ketik: "Tampilkan PAS pada proyektor hologram", "Tampilkan X-Ray", "FIDS", "UPS"'
                      : 'Speak/type: "Tampilkan PAS pada proyektor hologram", "Tampilkan X-Ray", "FIDS", "UPS"'
                    : lang === 'id'
                      ? 'Ketik perintah (mis: "Nyalakan lampu", "Naik ke lantai 2", "Pergi ke PAS", "Ajak saya keliling")'
                      : 'Type command (e.g. "Nyalakan lampu", "Naik ke lantai 2", "Pergi ke PAS")'
                }
                className="flex-1 min-w-0 bg-[#171a22] border border-[#434959] focus:border-[#FFDB00] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#8e93a2] outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-[#FFDB00] hover:bg-[#E6C500] text-[#242424] text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Jalankan' : 'Run'}</span>
              </button>
            </form>

            {/* Quick Featured Commands */}
            <div className="flex items-center gap-1.5 overflow-x-auto elban-scroll pb-0.5">
              {featuredCommands.map((cmd) => (
                <button
                  key={cmd.id}
                  type="button"
                  onClick={() => onSubmitTextCommand(cmd.samplePhrase)}
                  className="px-2 py-1 rounded-md bg-[#2c313f] hover:bg-[#FFDB00] hover:text-[#242424] border border-[#434a5c] text-[11px] font-semibold text-[#E6E3DC] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {cmd.samplePhrase}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Full Categorized Voice Intent Catalog */}
        {catalogOpen && (
          <div className="mt-2 pt-2 border-t border-[#383e4d] grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto elban-scroll">
            {(['lighting', 'navigation', 'equipment', 'workspace'] as const).map((cat) => {
              const items = VOICE_INTENT_REGISTRY.filter((i) => i.category === cat);
              return (
                <div key={cat} className="bg-[#1a1d26] border border-[#343a49] rounded-xl p-2">
                  <div className="font-mono-tech text-[10px] font-bold text-[#FFDB00] uppercase tracking-wider mb-1.5">
                    {lang === 'id' ? CATEGORY_TITLES[cat].id : CATEGORY_TITLES[cat].en}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onSubmitTextCommand(item.samplePhrase);
                          setCatalogOpen(false);
                        }}
                        className="px-2 py-0.5 rounded bg-[#292e3b] hover:bg-[#FFDB00] hover:text-[#242424] text-[11px] text-[#E6E3DC] font-medium cursor-pointer transition-colors text-left"
                        title={item.exactPhrases.slice(0, 4).join(' · ')}
                      >
                        &ldquo;{item.samplePhrase}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
