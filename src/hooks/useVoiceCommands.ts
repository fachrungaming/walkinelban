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

function hasMediaRecorderSupport(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const t of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {
      // Ignore MIME check errors
    }
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca data audio.'));
    reader.readAsDataURL(blob);
  });
}

export type VoiceSensorStatus = 'idle' | 'listening' | 'executed' | 'fallback' | 'error';
export type VoiceEngineMode = 'speech' | 'recorder';

export interface UseVoiceCommandsOptions {
  lang: Language;
  hologramActive?: boolean;
  onExecuteIntent: (intentId: VoiceIntentId, parsed: ParsedVoiceIntent) => void;
}

export interface UseVoiceCommandsReturn {
  supported: boolean;
  listening: boolean;
  micActive: boolean;
  micLevel: number;
  transcribing: boolean;
  engineMode: VoiceEngineMode;
  status: VoiceSensorStatus;
  transcript: string;
  lastResult: ParsedVoiceIntent | null;
  errorMsg: string | null;
  panelOpen: boolean;
  setPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  startListening: () => void;
  stopListening: () => void;
  toggleListening: () => void;
  flushRecordedSpeech: () => void;
  submitTextCommand: (text: string) => void;
  clearFeedback: () => void;
}

export function useVoiceCommands({
  lang,
  hologramActive = false,
  onExecuteIntent,
}: UseVoiceCommandsOptions): UseVoiceCommandsReturn {
  const [supported] = useState<boolean>(
    () => getSpeechRecognitionCtor() !== null || hasMediaRecorderSupport()
  );
  const [listening, setListening] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [engineMode, setEngineMode] = useState<VoiceEngineMode>(() =>
    getSpeechRecognitionCtor() !== null ? 'speech' : 'recorder'
  );
  const [status, setStatus] = useState<VoiceSensorStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [lastResult, setLastResult] = useState<ParsedVoiceIntent | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const isRecognizingRef = useRef(false);
  const wantListeningRef = useRef(false);
  const startingRef = useRef(false);
  const engineModeRef = useRef<VoiceEngineMode>(engineMode);
  const recognitionLangRef = useRef<'id-ID' | 'en-US'>('id-ID');
  const langFallbackTriedRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const segmentActionRef = useRef<'auto' | 'force' | 'discard'>('auto');
  const segmentStartedAtRef = useRef(0);
  const speechDetectedRef = useRef(false);
  const speechStartedAtRef = useRef(0);
  const lastVoiceAtRef = useRef(0);
  const noiseFloorRef = useRef(0.012);
  const lastSpeechApiFinalAtRef = useRef(0);
  const activeTranscribeCountRef = useRef(0);

  const executeIntentRef = useRef(onExecuteIntent);
  executeIntentRef.current = onExecuteIntent;
  const langRef = useRef(lang);
  langRef.current = lang;
  const hologramActiveRef = useRef(hologramActive);
  hologramActiveRef.current = hologramActive;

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
      const parsed = parseVoiceIntent(cleaned, {
        hologramActive: hologramActiveRef.current,
      });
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

  const transcribeAudioBlob = useCallback(
    async (blob: Blob, utteranceStartAt: number) => {
      if (blob.size < 900) return;
      if (
        engineModeRef.current === 'speech' &&
        lastSpeechApiFinalAtRef.current >= utteranceStartAt - 400
      ) {
        return;
      }

      activeTranscribeCountRef.current += 1;
      setTranscribing(true);
      try {
        const audioBase64 = await blobToBase64(blob);
        if (!audioBase64 || audioBase64.length < 32) return;

        const resp = await fetch('/api/voice/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: blob.type || 'audio/webm',
            lang: langRef.current,
          }),
        });

        const payload = (await resp.json().catch(() => ({}))) as {
          transcript?: string;
          error?: string;
        };

        if (!resp.ok) {
          if (payload.error && wantListeningRef.current) {
            setErrorMsg(payload.error);
          }
          return;
        }

        const text = (payload.transcript ?? '').trim();
        if (!text) return;

        // Avoid double execution if Web Speech finished while upload was in flight
        if (
          engineModeRef.current === 'speech' &&
          lastSpeechApiFinalAtRef.current >= utteranceStartAt - 400
        ) {
          return;
        }
        processRecognizedText(text);
      } catch {
        // Keep microphone alive; user can retry or use text input
      } finally {
        activeTranscribeCountRef.current = Math.max(0, activeTranscribeCountRef.current - 1);
        if (activeTranscribeCountRef.current === 0) {
          setTranscribing(false);
        }
      }
    },
    [processRecognizedText]
  );

  const startRecorderSegment = useCallback(() => {
    const stream = mediaStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined' || !wantListeningRef.current) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') return;

    const hasLiveTrack = stream.getAudioTracks().some((t) => t.readyState === 'live');
    if (!hasLiveTrack) return;

    try {
      const mimeType = pickAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      segmentActionRef.current = 'auto';
      segmentStartedAtRef.current = Date.now();
      speechDetectedRef.current = false;
      speechStartedAtRef.current = 0;
      lastVoiceAtRef.current = 0;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const action = segmentActionRef.current;
        const hadSpeech = speechDetectedRef.current;
        const speechAt = speechStartedAtRef.current || segmentStartedAtRef.current;
        const chunks = recordedChunksRef.current;
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';

        mediaRecorderRef.current = null;
        recordedChunksRef.current = [];

        const shouldTranscribe =
          action === 'force' || (action === 'auto' && hadSpeech && chunks.length > 0);

        if (shouldTranscribe && chunks.length > 0) {
          const blob = new Blob(chunks, { type: finalMime });
          void transcribeAudioBlob(blob, speechAt);
        }

        if (wantListeningRef.current && mediaStreamRef.current) {
          window.setTimeout(() => {
            startRecorderSegment();
          }, 40);
        }
      };

      recorder.onerror = () => {
        mediaRecorderRef.current = null;
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
    } catch {
      mediaRecorderRef.current = null;
    }
  }, [transcribeAudioBlob]);

  const stopRecorderSegment = useCallback((action: 'auto' | 'force' | 'discard') => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    segmentActionRef.current = action;
    try {
      recorder.stop();
    } catch {
      mediaRecorderRef.current = null;
    }
  }, []);

  const releaseMicrophoneHardware = useCallback(
    (flushActiveUtterance = false) => {
      if (meterTimerRef.current) {
        window.clearInterval(meterTimerRef.current);
        meterTimerRef.current = null;
      }

      const activeRec = mediaRecorderRef.current;
      if (activeRec && activeRec.state !== 'inactive') {
        const shouldFlush =
          flushActiveUtterance &&
          speechDetectedRef.current &&
          Date.now() - speechStartedAtRef.current >= 280;
        segmentActionRef.current = shouldFlush ? 'force' : 'discard';
        try {
          activeRec.stop();
        } catch {
          mediaRecorderRef.current = null;
        }
      } else {
        mediaRecorderRef.current = null;
      }

      if (mediaStreamRef.current) {
        const streamToStop = mediaStreamRef.current;
        mediaStreamRef.current = null;
        // If flushing a final clip, delay track stop briefly so MediaRecorder flushes onstop data
        const stopTracks = () => {
          streamToStop.getTracks().forEach((track) => {
            try {
              track.stop();
            } catch {
              // Ignore track stop errors
            }
          });
        };
        if (flushActiveUtterance && activeRec && activeRec.state !== 'inactive') {
          window.setTimeout(stopTracks, 220);
        } else {
          stopTracks();
        }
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
    },
    []
  );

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
      startRecorderSegment();
      return 'granted';
    }
    if (mediaStreamRef.current) {
      releaseMicrophoneHardware(false);
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (firstErr) {
      const firstName = firstErr instanceof Error ? firstErr.name : '';
      if (
        firstName === 'NotAllowedError' ||
        firstName === 'PermissionDeniedError' ||
        firstName === 'SecurityError'
      ) {
        return 'denied';
      }
      if (firstName === 'NotFoundError' || firstName === 'DevicesNotFoundError') {
        return 'not-found';
      }
      // Fallback to unconstrained audio for virtual/headset mics that reject echoCancellation flags
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (fallbackErr) {
        const fbName = fallbackErr instanceof Error ? fallbackErr.name : '';
        if (
          fbName === 'NotAllowedError' ||
          fbName === 'PermissionDeniedError' ||
          fbName === 'SecurityError'
        ) {
          return 'denied';
        }
        if (fbName === 'NotFoundError' || fbName === 'DevicesNotFoundError') {
          return 'not-found';
        }
        return 'busy';
      }
    }

    if (!wantListeningRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return 'aborted';
    }

    mediaStreamRef.current = stream;
    setMicActive(true);
    startRecorderSegment();

    // AudioContext level meter + Voice Activity Detection (isolated so AudioContext quirks never break mic)
    try {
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
          setMicLevel(Math.min(1, rms * 5.2));

          const now = Date.now();
          const threshold = Math.max(0.022, noiseFloorRef.current * 2.35);

          if (rms >= threshold) {
            if (!speechDetectedRef.current) {
              speechDetectedRef.current = true;
              speechStartedAtRef.current = now;
            }
            lastVoiceAtRef.current = now;
          } else if (!speechDetectedRef.current) {
            noiseFloorRef.current = Math.min(
              0.045,
              Math.max(0.006, noiseFloorRef.current * 0.94 + rms * 0.06)
            );
          }

          if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            const silenceTimeoutMs = engineModeRef.current === 'speech' ? 1250 : 850;
            if (
              speechDetectedRef.current &&
              now - speechStartedAtRef.current >= 260 &&
              now - lastVoiceAtRef.current >= silenceTimeoutMs
            ) {
              stopRecorderSegment('auto');
            } else if (
              speechDetectedRef.current &&
              now - speechStartedAtRef.current >= 9000
            ) {
              stopRecorderSegment('auto');
            } else if (
              !speechDetectedRef.current &&
              now - segmentStartedAtRef.current >= 5000
            ) {
              stopRecorderSegment('discard');
            }
          }
        }, 65);
      }
    } catch {
      // Recorder still works via manual Send / Stop even if AudioContext meter is unavailable
    }

    return 'granted';
  }, [releaseMicrophoneHardware, startRecorderSegment, stopRecorderSegment]);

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
    releaseMicrophoneHardware(true);
    setListening(false);
    setStatus((cur) => (cur === 'listening' ? 'idle' : cur));
  }, [releaseMicrophoneHardware]);

  const flushRecordedSpeech = useCallback(() => {
    if (!wantListeningRef.current) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      stopRecorderSegment('force');
    }
  }, [stopRecorderSegment]);

  const switchToRecorderEngine = useCallback(() => {
    engineModeRef.current = 'recorder';
    setEngineMode('recorder');
    isRecognizingRef.current = false;
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore abort errors
    }
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    const canRecord = hasMediaRecorderSupport();

    if (!Ctor && !canRecord) {
      setErrorMsg(
        langRef.current === 'id'
          ? 'Browser tidak mendukung input suara/mikrofon. Gunakan kotak teks atau tombol cepat di bawah.'
          : 'Voice/microphone input is unavailable in this browser. Use text input or quick commands below.'
      );
      setStatus('error');
      setPanelOpen(true);
      return;
    }

    if (wantListeningRef.current || isRecognizingRef.current || startingRef.current) {
      setPanelOpen(true);
      return;
    }

    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    wantListeningRef.current = true;
    startingRef.current = true;
    langFallbackTriedRef.current = false;
    recognitionLangRef.current = 'id-ID';
    setErrorMsg(null);
    setPanelOpen(true);
    setListening(true);
    setStatus('listening');

    const initialEngine: VoiceEngineMode = Ctor ? 'speech' : 'recorder';
    engineModeRef.current = initialEngine;
    setEngineMode(initialEngine);

    // Start Web Speech synchronously inside the click gesture if available so browser retains activation
    if (Ctor) {
      if (!recognitionRef.current) {
        const rec = new Ctor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 2;

        rec.onstart = () => {
          isRecognizingRef.current = true;
          if (wantListeningRef.current) {
            setListening(true);
            setErrorMsg(null);
            setStatus((cur) => (cur === 'executed' ? cur : 'listening'));
          }
        };

        rec.onresult = (event) => {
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
            lastSpeechApiFinalAtRef.current = Date.now();
            processRecognizedText(finalText.trim());
          }
        };

        rec.onerror = (event) => {
          const code = event.error;
          if (code === 'no-speech') return;
          if (code === 'aborted' && (!wantListeningRef.current || engineModeRef.current === 'recorder')) {
            isRecognizingRef.current = false;
            return;
          }

          if (code === 'language-not-supported' && !langFallbackTriedRef.current) {
            langFallbackTriedRef.current = true;
            recognitionLangRef.current = 'en-US';
            return;
          }

          // Whenever Web Speech API fails (e.g. network, iframe restriction, audio-capture lock, or browser limitation),
          // seamlessly stay on the live microphone using MediaRecorder + Gemini Speech Transcription!
          if (hasMediaRecorderSupport()) {
            switchToRecorderEngine();
            setListening(true);
            setErrorMsg(null);
            setStatus((cur) => (cur === 'executed' ? cur : 'listening'));
            return;
          }

          isRecognizingRef.current = false;
          wantListeningRef.current = false;
          releaseMicrophoneHardware(false);
          setListening(false);
          setStatus('error');
          setPanelOpen(true);
          setErrorMsg(
            langRef.current === 'id'
              ? `Sensor suara terkendala (${code}). Izinkan mikrofon di browser atau ketik perintah di bawah.`
              : `Voice sensor issue (${code}). Allow browser mic access or type commands below.`
          );
        };

        rec.onend = () => {
          isRecognizingRef.current = false;
          if (!wantListeningRef.current) {
            setListening(false);
            setStatus((cur) => (cur === 'listening' ? 'idle' : cur));
            return;
          }
          if (engineModeRef.current === 'speech') {
            restartTimerRef.current = window.setTimeout(() => {
              if (
                !wantListeningRef.current ||
                engineModeRef.current !== 'speech' ||
                !recognitionRef.current ||
                isRecognizingRef.current
              ) {
                return;
              }
              try {
                recognitionRef.current.lang = recognitionLangRef.current;
                recognitionRef.current.start();
              } catch {
                if (hasMediaRecorderSupport()) {
                  switchToRecorderEngine();
                } else {
                  wantListeningRef.current = false;
                  setListening(false);
                  setStatus('error');
                }
              }
            }, 260);
          }
        };

        recognitionRef.current = rec;
      }

      try {
        recognitionRef.current.lang = recognitionLangRef.current;
        recognitionRef.current.start();
      } catch (err) {
        if (err instanceof Error && err.name === 'InvalidStateError') {
          isRecognizingRef.current = true;
        } else if (hasMediaRecorderSupport()) {
          switchToRecorderEngine();
        }
      }
    }

    // Activate actual microphone hardware (level meter + MediaRecorder fallback/VAD)
    void (async () => {
      try {
        const hwStatus = await activateMicrophoneHardware();
        if (!wantListeningRef.current || hwStatus === 'aborted') {
          return;
        }

        if (hwStatus === 'denied') {
          // If Web Speech is also not running, report mic permission error clearly
          if (!isRecognizingRef.current) {
            wantListeningRef.current = false;
            setListening(false);
            setMicActive(false);
            setStatus('error');
            setPanelOpen(true);
            setErrorMsg(
              langRef.current === 'id'
                ? 'Izin mikrofon ditolak browser. Klik ikon gembok/mikrofon di bilah alamat untuk mengizinkan akses mikrofon.'
                : 'Browser microphone permission denied. Click the lock/mic icon in the address bar to allow microphone access.'
            );
          }
          return;
        }

        if (hwStatus === 'not-found') {
          if (!isRecognizingRef.current) {
            wantListeningRef.current = false;
            setListening(false);
            setMicActive(false);
            setStatus('error');
            setPanelOpen(true);
            setErrorMsg(
              langRef.current === 'id'
                ? 'Perangkat mikrofon tidak terdeteksi pada komputer/perangkat Anda.'
                : 'No microphone hardware was detected on your device.'
            );
          }
          return;
        }

        if (hwStatus === 'busy' && !isRecognizingRef.current && (engineModeRef.current === 'recorder' || !Ctor)) {
          wantListeningRef.current = false;
          setListening(false);
          setMicActive(false);
          setStatus('error');
          setPanelOpen(true);
          setErrorMsg(
            langRef.current === 'id'
              ? 'Mikrofon sedang dipakai aplikasi lain atau tidak dapat diakses.'
              : 'Microphone is busy in another app or inaccessible.'
          );
        }
      } finally {
        startingRef.current = false;
      }
    })();
  }, [
    activateMicrophoneHardware,
    processRecognizedText,
    releaseMicrophoneHardware,
    switchToRecorderEngine,
  ]);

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
      releaseMicrophoneHardware(false);
    };
  }, [releaseMicrophoneHardware]);

  return {
    supported,
    listening,
    micActive,
    micLevel,
    transcribing,
    engineMode,
    status,
    transcript,
    lastResult,
    errorMsg,
    panelOpen,
    setPanelOpen,
    startListening,
    stopListening,
    toggleListening,
    flushRecordedSpeech,
    submitTextCommand,
    clearFeedback,
  };
}
