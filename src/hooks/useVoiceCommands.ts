import { useCallback, useEffect, useRef, useState } from 'react';
import { Language } from '../types/elban';
import { ParsedVoiceIntent, parseVoiceIntent, VoiceIntentId } from '../utils/voiceCommandEngine';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((this: SpeechRecognitionInstance, ev: Event) => unknown) | null;
  onend: ((this: SpeechRecognitionInstance, ev: Event) => unknown) | null;
  onerror: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionErrorEventLike) => unknown) | null;
  onresult: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionEventLike) => unknown) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export type VoiceSensorStatus = 'idle' | 'listening' | 'executed' | 'fallback' | 'error';

export interface UseVoiceCommandsOptions {
  lang: Language;
  onExecuteIntent: (intentId: VoiceIntentId, parsed: ParsedVoiceIntent) => void;
}

export interface UseVoiceCommandsReturn {
  supported: boolean;
  listening: boolean;
  micActive: boolean;
  micLevel: number;
  status: VoiceSensorStatus;
  transcript: string;
  lastResult: ParsedVoiceIntent | null;
  errorMsg: string | null;
  panelOpen: boolean;
  setPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  startListening: () => void;
  stopListening: () => void;
  toggleListening: () => void;
  submitTextCommand: (text: string) => void;
  clearFeedback: () => void;
}

export function useVoiceCommands({
  lang,
  onExecuteIntent,
}: UseVoiceCommandsOptions): UseVoiceCommandsReturn {
  const [supported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [listening, setListening] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [status, setStatus] = useState<VoiceSensorStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [lastResult, setLastResult] = useState<ParsedVoiceIntent | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isRecognizingRef = useRef(false);
  const wantListeningRef = useRef(false);
  const startingRef = useRef(false);
  const audioCaptureRetriedRef = useRef(false);
  const langFallbackTriedRef = useRef(false);
  const consecutiveErrorRef = useRef(0);
  const recognitionLangRef = useRef<'id-ID' | 'en-US'>('id-ID');
  const restartTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const executeIntentRef = useRef(onExecuteIntent);
  executeIntentRef.current = onExecuteIntent;
  const langRef = useRef(lang);
  langRef.current = lang;

  const releaseMicrophoneHardware = useCallback(() => {
    if (meterTimerRef.current) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        // Ignore AudioContext close errors
      }
      audioCtxRef.current = null;
    }
    setMicActive(false);
    setMicLevel(0);
  }, []);

  const activateMicrophoneHardware = useCallback(async (): Promise<
    'granted' | 'denied' | 'not-found' | 'unsupported' | 'aborted' | 'busy'
  > => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported';
    }
    const existingLive = mediaStreamRef.current
      ?.getAudioTracks()
      .some((track) => track.readyState === 'live');
    if (existingLive && mediaStreamRef.current) {
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        try {
          await audioCtxRef.current.resume();
        } catch {
          // Ignore AudioContext resume errors
        }
      }
      setMicActive(true);
      return 'granted';
    }
    if (mediaStreamRef.current) {
      releaseMicrophoneHardware();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!wantListeningRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return 'aborted';
      }
      mediaStreamRef.current = stream;
      setMicActive(true);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          try {
            await ctx.resume();
          } catch {
            // Ignore resume failures until next user gesture
          }
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        if (meterTimerRef.current) window.clearInterval(meterTimerRef.current);
        meterTimerRef.current = window.setInterval(() => {
          if (!wantListeningRef.current) return;
          analyser.getByteTimeDomainData(data);
          let sumSq = 0;
          for (let i = 0; i < data.length; i++) {
            const norm = (data[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / data.length);
          setMicLevel(Math.min(1, rms * 4.5));
        }, 65);
      }
      return 'granted';
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        wantListeningRef.current = false;
        setListening(false);
        setMicActive(false);
        setStatus('error');
        setPanelOpen(true);
        setErrorMsg(
          langRef.current === 'id'
            ? 'Izin mikrofon ditolak browser. Klik ikon gembok/mikrofon di bilah alamat untuk mengizinkan, atau ketik perintah di bawah.'
            : 'Browser microphone permission denied. Allow mic access in the address bar or type commands below.'
        );
        return 'denied';
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        wantListeningRef.current = false;
        setListening(false);
        setMicActive(false);
        setStatus('error');
        setPanelOpen(true);
        setErrorMsg(
          langRef.current === 'id'
            ? 'Perangkat mikrofon tidak ditemukan. Gunakan input teks atau tombol perintah cepat di bawah.'
            : 'No microphone hardware found. Use text input or quick command buttons below.'
        );
        return 'not-found';
      }
      setMicActive(false);
      return 'busy';
    }
  }, [releaseMicrophoneHardware]);

  const scheduleFeedbackReset = useCallback((nextIdleStatus: 'listening' | 'idle', delayMs = 4500) => {
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setStatus((cur) => {
        if (cur === 'executed' || cur === 'fallback') {
          return wantListeningRef.current ? 'listening' : nextIdleStatus;
        }
        return cur;
      });
    }, delayMs);
  }, []);

  const processRecognizedText = useCallback(
    (rawText: string) => {
      const cleaned = rawText.trim();
      if (!cleaned) return;
      setTranscript(cleaned);
      const parsed = parseVoiceIntent(cleaned);
      setLastResult(parsed);

      if (parsed.matched && parsed.intentId) {
        setStatus('executed');
        setErrorMsg(null);
        executeIntentRef.current(parsed.intentId, parsed);
        scheduleFeedbackReset('idle', 4200);
      } else {
        setStatus('fallback');
        scheduleFeedbackReset('idle', 6500);
      }
    },
    [scheduleFeedbackReset]
  );

  const stopListening = useCallback(() => {
    wantListeningRef.current = false;
    startingRef.current = false;
    isRecognizingRef.current = false;
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop errors if recognition already stopped
    }
    releaseMicrophoneHardware();
    setListening(false);
    setStatus((cur) => (cur === 'listening' ? 'idle' : cur));
  }, [releaseMicrophoneHardware]);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg(
        langRef.current === 'id'
          ? 'Browser belum mendukung sensor mikrofon Web Speech (disarankan Chrome/Edge). Gunakan input teks atau tombol cepat di bawah.'
          : 'Web Speech microphone is unavailable in this browser (Chrome/Edge recommended). Use text input or quick commands below.'
      );
      setStatus('error');
      setPanelOpen(true);
      return;
    }

    if (startingRef.current) return;

    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    wantListeningRef.current = true;
    startingRef.current = true;
    audioCaptureRetriedRef.current = false;
    langFallbackTriedRef.current = false;
    consecutiveErrorRef.current = 0;
    recognitionLangRef.current = 'id-ID';
    setErrorMsg(null);
    setPanelOpen(true);

    void (async () => {
      try {
        // Acquire and verify microphone permission cleanly BEFORE starting SpeechRecognition
        // so browser permission prompt resolves without triggering premature 'not-allowed' errors.
        const hwStatus = await activateMicrophoneHardware();
        if (!wantListeningRef.current || hwStatus === 'aborted' || hwStatus === 'denied' || hwStatus === 'not-found') {
          return;
        }

        if (!recognitionRef.current) {
          const rec = new Ctor();
          rec.continuous = true;
          rec.interimResults = true;
          rec.maxAlternatives = 2;

          rec.onstart = () => {
            consecutiveErrorRef.current = 0;
            isRecognizingRef.current = true;
            setListening(true);
            setErrorMsg(null);
            setStatus((cur) => (cur === 'executed' ? cur : 'listening'));
          };

          rec.onresult = (event) => {
            consecutiveErrorRef.current = 0;
            let interim = '';
            let finalText = '';
            for (let i = event.resultIndex; i < event.results.length; i++) {
              const res = event.results[i];
              const alt = res[0]?.transcript ?? '';
              if (res.isFinal) {
                finalText += ` ${alt}`;
              } else {
                interim += ` ${alt}`;
              }
            }
            if (interim.trim()) {
              setTranscript(interim.trim());
              setStatus('listening');
            }
            if (finalText.trim()) {
              processRecognizedText(finalText.trim());
            }
          };

          rec.onerror = (event) => {
            const code = event.error;
            if (code === 'no-speech') {
              return;
            }
            if (code === 'aborted' && !wantListeningRef.current) {
              isRecognizingRef.current = false;
              return;
            }

            if (code === 'language-not-supported' && !langFallbackTriedRef.current) {
              langFallbackTriedRef.current = true;
              recognitionLangRef.current = 'en-US';
              return;
            }

            if (code === 'audio-capture' && mediaStreamRef.current && !audioCaptureRetriedRef.current) {
              // Release getUserMedia stream once for audio drivers that lock mic exclusively
              audioCaptureRetriedRef.current = true;
              releaseMicrophoneHardware();
              return;
            }

            consecutiveErrorRef.current += 1;

            const fatalError =
              code === 'not-allowed' ||
              code === 'service-not-allowed' ||
              code === 'audio-capture' ||
              code === 'network' ||
              code === 'language-not-supported' ||
              consecutiveErrorRef.current >= 2;

            if (fatalError) {
              isRecognizingRef.current = false;
              wantListeningRef.current = false;
              releaseMicrophoneHardware();
              setListening(false);
              setStatus('error');
              setPanelOpen(true);
              setErrorMsg(
                code === 'audio-capture'
                  ? langRef.current === 'id'
                    ? 'Mikrofon tidak terdeteksi atau sedang dipakai aplikasi lain. Gunakan input teks di bawah.'
                    : 'No microphone detected or device busy. Use text commands below.'
                  : code === 'network'
                    ? langRef.current === 'id'
                      ? 'Layanan pengenalan suara browser butuh koneksi internet aktif. Gunakan input teks di bawah sementara waktu.'
                      : 'Browser speech recognition service requires internet access. Use text commands below.'
                    : langRef.current === 'id'
                      ? 'Izin mikrofon ditolak atau diblokir. Izinkan mikrofon pada bilah alamat browser atau ketik perintah di bawah.'
                      : 'Microphone permission denied or blocked. Allow mic access in the browser or type commands below.'
              );
              return;
            }

            setErrorMsg(
              langRef.current === 'id'
                ? `Sensor suara terkendala (${code}). Anda dapat mengetik perintah di bawah.`
                : `Voice sensor issue (${code}). You can type commands below.`
            );
          };

          rec.onend = () => {
            isRecognizingRef.current = false;
            setListening(false);
            if (wantListeningRef.current) {
              restartTimerRef.current = window.setTimeout(() => {
                if (!wantListeningRef.current || !recognitionRef.current || isRecognizingRef.current) return;
                try {
                  recognitionRef.current.lang = recognitionLangRef.current;
                  recognitionRef.current.start();
                } catch {
                  wantListeningRef.current = false;
                  setListening(false);
                  setStatus('error');
                  setErrorMsg(
                    langRef.current === 'id'
                      ? 'Sensor suara terhenti otomatis. Klik Aktifkan Mic untuk mencoba lagi atau ketik perintah di bawah.'
                      : 'Voice sensor stopped automatically. Click Enable Mic to retry or type commands below.'
                  );
                }
              }, 260);
            } else {
              setStatus((cur) => (cur === 'listening' ? 'idle' : cur));
            }
          };

          recognitionRef.current = rec;
        }

        if (!wantListeningRef.current) return;

        if (!isRecognizingRef.current) {
          try {
            recognitionRef.current.lang = recognitionLangRef.current;
            recognitionRef.current.start();
            setListening(true);
            setStatus('listening');
          } catch (err) {
            if (err instanceof Error && err.name === 'InvalidStateError') {
              isRecognizingRef.current = true;
              setListening(true);
              setStatus('listening');
            } else {
              wantListeningRef.current = false;
              releaseMicrophoneHardware();
              setListening(false);
              setStatus('error');
              setErrorMsg(
                langRef.current === 'id'
                  ? 'Gagal memulai sensor mikrofon. Coba izinkan mikrofon browser atau gunakan input teks di bawah.'
                  : 'Failed to start microphone sensor. Check browser mic permissions or type commands below.'
              );
            }
          }
        } else {
          setListening(true);
          setStatus('listening');
        }
      } finally {
        startingRef.current = false;
      }
    })();
  }, [activateMicrophoneHardware, processRecognizedText, releaseMicrophoneHardware]);

  const toggleListening = useCallback(() => {
    if (wantListeningRef.current || listening || startingRef.current) {
      stopListening();
    } else {
      startListening();
    }
  }, [listening, startListening, stopListening]);

  const submitTextCommand = useCallback(
    (text: string) => {
      processRecognizedText(text);
    },
    [processRecognizedText]
  );

  const clearFeedback = useCallback(() => {
    setTranscript('');
    setLastResult(null);
    setErrorMsg(null);
    setStatus(wantListeningRef.current ? 'listening' : 'idle');
  }, []);

  useEffect(() => {
    return () => {
      wantListeningRef.current = false;
      isRecognizingRef.current = false;
      if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
      recognitionRef.current = null;
      releaseMicrophoneHardware();
    };
  }, [releaseMicrophoneHardware]);

  return {
    supported,
    listening,
    micActive,
    micLevel,
    status,
    transcript,
    lastResult,
    errorMsg,
    panelOpen,
    setPanelOpen,
    startListening,
    stopListening,
    toggleListening,
    submitTextCommand,
    clearFeedback,
  };
}
