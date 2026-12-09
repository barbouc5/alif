import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  LayoutGrid,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  Square,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import {
  playSoundEffect,
  preloadArabicSpeech,
  speakArabicText,
  speakFrenchAudio,
  speakFrenchRetry,
  stopSpeech,
} from '../utils/soundEngine';
import {
  blobToBase64,
  createOptionalArabicSpeechRecognition,
  encodePcm16ToWavBlob,
  evaluateTranscriptLocally,
  PronunciationEvaluationResult,
  SpeechRecognitionLike,
} from '../utils/vocalPronunciation';
import { ActivityStage } from './ui/ActivityStage';
import { EdgePullHandle } from './ui/EdgePullHandle';
import { LetterPickerGrid } from './ui/LetterPickerGrid';
import { SlidingPanel } from './ui/SlidingPanel';

type VocalPhase = 'idle' | 'listening' | 'analyzing' | 'result';

const MAX_RECORDING_MS = 3800;
const INITIAL_BARS = [0.18, 0.28, 0.42, 0.55, 0.42, 0.28, 0.18];
const VOICE_CONSENT_STORAGE_KEY = 'alif_vocal_online_consent_v1';

function isNativeCapacitorApp(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
        .Capacitor?.isNativePlatform?.()
    )
  );
}

function readStoredVoiceConsent(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(VOICE_CONSENT_STORAGE_KEY) === 'granted';
  } catch {
    return false;
  }
}

export const TestVocalView: React.FC = () => {
  const { progress, awardStars, markLetterMastered } = useProgress();

  const isNativeMobile = isNativeCapacitorApp();

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [phase, setPhase] = useState<VocalPhase>('idle');
  const [evaluation, setEvaluation] = useState<PronunciationEvaluationResult | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [audioBars, setAudioBars] = useState<number[]>(INITIAL_BARS);
  const [voiceConsentGranted, setVoiceConsentGranted] = useState<boolean>(() =>
    readStoredVoiceConsent()
  );

  const [correctCount, setCorrectCount] = useState(0);
  const [attemptsCount, setAttemptsCount] = useState(0);
  const [sessionSolvedIds, setSessionSolvedIds] = useState<string[]>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const activeLetter: ArabicLetter = ARABIC_LETTERS[selectedIndex] || ARABIC_LETTERS[0];

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<BlobPart[]>([]);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef<string>('');
  const peakRmsRef = useRef<number>(0);
  const activeVoiceFramesRef = useRef<number>(0);
  const isStoppingRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const attemptSeqRef = useRef<number>(0);
  const activeLetterRef = useRef<ArabicLetter>(activeLetter);
  const sessionSolvedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    activeLetterRef.current = activeLetter;
  }, [activeLetter]);

  useEffect(() => {
    void preloadArabicSpeech(activeLetter.arabicName, 'letter');
  }, [activeLetter.arabicName]);

  const cleanupRecordingResources = useCallback(() => {
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    if (scriptNodeRef.current) {
      try {
        scriptNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      scriptNodeRef.current.onaudioprocess = null;
      scriptNodeRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      });
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      const ctxToClose = audioCtxRef.current;
      audioCtxRef.current = null;
      ctxToClose.close().catch(() => {});
    }
    mediaRecorderRef.current = null;
    setAudioBars(INITIAL_BARS);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupRecordingResources();
      stopSpeech();
      recorderChunksRef.current = [];
      pcmChunksRef.current = [];
    };
  }, [cleanupRecordingResources]);

  const handleToggleVoiceConsent = (granted: boolean) => {
    if (!granted) {
      attemptSeqRef.current += 1;
      if (phase === 'listening' || phase === 'analyzing') {
        cleanupRecordingResources();
      }
      setPhase('idle');
      setEvaluation(null);
      setMicNotice(null);
    }
    setVoiceConsentGranted(granted);
    try {
      if (granted) {
        window.localStorage.setItem(VOICE_CONSENT_STORAGE_KEY, 'granted');
      } else {
        window.localStorage.removeItem(VOICE_CONSENT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage failures
    }
  };

  const applyEvaluationResult = useCallback(
    (result: PronunciationEvaluationResult, targetLetter: ArabicLetter, attemptSeq: number) => {
      if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;
      setEvaluation(result);
      setPhase('result');

      if (result.status === 'correct') {
        playSoundEffect('success', progress.soundEnabled);
        speakFrenchAudio('enc_vocal_success', { enabled: progress.soundEnabled });
        setCorrectCount((prev) => prev + 1);
        setAttemptsCount((prev) => prev + 1);
        if (!sessionSolvedIdsRef.current.has(targetLetter.id)) {
          sessionSolvedIdsRef.current.add(targetLetter.id);
          setSessionSolvedIds((prev) =>
            prev.includes(targetLetter.id) ? prev : [...prev, targetLetter.id]
          );
          awardStars(2, `Prononciation réussie : ${targetLetter.nameFr}`);
          markLetterMastered(targetLetter.id);
        }
      } else if (result.status === 'incorrect') {
        playSoundEffect('tryAgain', progress.soundEnabled);
        speakFrenchRetry({ enabled: progress.soundEnabled });
        setAttemptsCount((prev) => prev + 1);
      } else {
        playSoundEffect('pop', progress.soundEnabled);
        if (result.source === 'vad') {
          speakFrenchAudio('retry_vocal_uncertain', { enabled: progress.soundEnabled });
        }
      }
    },
    [awardStars, markLetterMastered, progress.soundEnabled]
  );

  const finalizeAndEvaluate = useCallback(
    async (recordedBlob: Blob | null, targetLetter: ArabicLetter, attemptSeq: number) => {
      const capturedTranscript = transcriptRef.current.trim();
      const peakRms = peakRmsRef.current;
      const activeFrames = activeVoiceFramesRef.current;

      recorderChunksRef.current = [];
      pcmChunksRef.current = [];
      transcriptRef.current = '';

      if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;

      if ((peakRms < 0.015 || activeFrames < 2) && !capturedTranscript) {
        applyEvaluationResult(
          {
            status: 'uncertain',
            heardSummary: 'Aucun son clair détecté dans le micro.',
            tipFr: 'Rapproche-toi du micro et prononce bien fort.',
            source: 'vad',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      if (!isOnline) {
        if (capturedTranscript) {
          const localStatus = evaluateTranscriptLocally(capturedTranscript, targetLetter);
          applyEvaluationResult(
            {
              status: localStatus,
              heardSummary:
                localStatus === 'correct'
                  ? `Bravo ! Tu as bien prononcé « ${targetLetter.nameFr} ».`
                  : localStatus === 'incorrect'
                  ? 'Ce son ressemble à une autre lettre.'
                  : 'Je n’ai pas bien reconnu la lettre.',
              tipFr:
                localStatus === 'correct'
                  ? 'Continue !'
                  : 'Écoute la lettre puis réessaie.',
              source: 'local',
            },
            targetLetter,
            attemptSeq
          );
          return;
        }

        applyEvaluationResult(
          {
            status: 'uncertain',
            heardSummary: 'Connexion Internet requise pour l’évaluation vocale en ligne.',
            tipFr: 'Écoute la lettre pour comparer, ou vérifie la connexion.',
            source: 'local',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      if (recordedBlob && recordedBlob.size > 200) {
        try {
          const audioBase64 = await blobToBase64(recordedBlob);
          const mimeType = recordedBlob.type || 'audio/wav';

          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 12_000);
          try {
            const res = await fetch('/api/evaluate-pronunciation', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType,
                letter: targetLetter.letter,
                arabicName: targetLetter.arabicName,
                nameFr: targetLetter.nameFr,
                phonetic: targetLetter.phonetic,
              }),
              signal: controller.signal,
            });

            if (res.ok) {
              const data = (await res.json()) as {
                status?: 'correct' | 'incorrect' | 'uncertain';
                heardSummary?: string;
                tipFr?: string;
              };
              const normalizedStatus =
                data.status === 'correct' ||
                data.status === 'incorrect' ||
                data.status === 'uncertain'
                  ? data.status
                  : 'uncertain';

              applyEvaluationResult(
                {
                  status: normalizedStatus,
                  heardSummary: data.heardSummary || '',
                  tipFr: data.tipFr || '',
                  source: 'server',
                },
                targetLetter,
                attemptSeq
              );
              return;
            }
          } finally {
            window.clearTimeout(timeoutId);
          }
        } catch {
          // Fall through to local transcript or non-penalizing uncertain notice
        }
      }

      if (capturedTranscript) {
        const localStatus = evaluateTranscriptLocally(capturedTranscript, targetLetter);
        applyEvaluationResult(
          {
            status: localStatus,
            heardSummary:
              localStatus === 'correct'
                ? `Bravo ! Tu as bien prononcé « ${targetLetter.nameFr} ».`
                : 'Résultat vérifié à partir de la transcription navigateur.',
            tipFr: localStatus === 'correct' ? '' : 'Écoute puis recommence.',
            source: 'local',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      applyEvaluationResult(
        {
          status: 'uncertain',
          heardSummary: 'L’analyse vocale en ligne n’a pas pu se terminer.',
          tipFr: 'Aucune erreur comptée ! Réessaie.',
          source: 'local',
        },
        targetLetter,
        attemptSeq
      );
    },
    [applyEvaluationResult]
  );

  const stopRecordingAndAnalyze = useCallback(() => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;

    const targetLetter = activeLetterRef.current;
    const attemptSeq = attemptSeqRef.current;
    const sampleRate = audioCtxRef.current?.sampleRate || 16000;
    const activeRecorder = mediaRecorderRef.current;

    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
    }

    setPhase('analyzing');

    if (activeRecorder && activeRecorder.state !== 'inactive') {
      const mimeType = activeRecorder.mimeType || 'audio/webm';
      let finished = false;
      let fallbackTimer: number | null = null;

      const completeStop = () => {
        if (finished) return;
        finished = true;
        if (fallbackTimer !== null) {
          window.clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        const blob =
          recorderChunksRef.current.length > 0
            ? new Blob(recorderChunksRef.current, { type: mimeType })
            : pcmChunksRef.current.length > 0
            ? encodePcm16ToWavBlob(pcmChunksRef.current, sampleRate)
            : null;
        cleanupRecordingResources();
        void finalizeAndEvaluate(blob, targetLetter, attemptSeq);
      };

      activeRecorder.onstop = completeStop;
      fallbackTimer = window.setTimeout(completeStop, 650);

      try {
        activeRecorder.stop();
        return;
      } catch {
        finished = true;
        if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      }
    }

    const wavBlob =
      pcmChunksRef.current.length > 0
        ? encodePcm16ToWavBlob(pcmChunksRef.current, sampleRate)
        : null;
    cleanupRecordingResources();
    void finalizeAndEvaluate(wavBlob, targetLetter, attemptSeq);
  }, [cleanupRecordingResources, finalizeAndEvaluate]);

  const startRecording = useCallback(async () => {
    if (isNativeMobile || !voiceConsentGranted) return;
    if (phase === 'listening' || phase === 'analyzing') return;

    stopSpeech();
    attemptSeqRef.current += 1;
    setMicNotice(null);
    setEvaluation(null);
    recorderChunksRef.current = [];
    pcmChunksRef.current = [];
    transcriptRef.current = '';
    peakRmsRef.current = 0;
    activeVoiceFramesRef.current = 0;
    isStoppingRef.current = false;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setMicNotice('Le microphone n’est pas accessible sur ce navigateur.');
      return;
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
    } catch (err) {
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setMicNotice('Autorisation du microphone refusée. Active le micro dans les réglages.');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setMicNotice('Aucun microphone détecté sur cet appareil.');
      } else {
        setMicNotice('Impossible d’ouvrir le microphone pour le moment.');
      }
      return;
    }

    if (!mountedRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    streamRef.current = stream;
    setPhase('listening');

    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    let usePcmFallback = typeof MediaRecorder === 'undefined';

    if (AudioCtxCtor) {
      try {
        const ctx = new AudioCtxCtor();
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const timeData = new Uint8Array(analyser.fftSize);
        const freqData = new Uint8Array(analyser.frequencyBinCount);

        const updateMeter = () => {
          if (!mountedRef.current || !audioCtxRef.current) return;
          analyser.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          if (rms > peakRmsRef.current) peakRmsRef.current = rms;
          if (rms > 0.022) activeVoiceFramesRef.current += 1;

          analyser.getByteFrequencyData(freqData);
          const nextBars = Array.from({ length: 7 }, (_, barIdx) => {
            const binStart = 2 + barIdx * 3;
            const val =
              ((freqData[binStart] || 0) +
                (freqData[binStart + 1] || 0) +
                (freqData[binStart + 2] || 0)) /
              (3 * 255);
            return Math.min(1, Math.max(0.16, val * 1.65 + rms * 1.4));
          });
          setAudioBars(nextBars);

          rafRef.current = window.requestAnimationFrame(updateMeter);
        };
        rafRef.current = window.requestAnimationFrame(updateMeter);

        if (typeof ctx.createScriptProcessor === 'function') {
          const proc = ctx.createScriptProcessor(4096, 1, 1);
          const muteGain = ctx.createGain();
          muteGain.gain.value = 0;
          proc.onaudioprocess = (ev) => {
            if (isStoppingRef.current) return;
            const input = ev.inputBuffer.getChannelData(0);
            pcmChunksRef.current.push(new Float32Array(input));
          };
          source.connect(proc);
          proc.connect(muteGain);
          muteGain.connect(ctx.destination);
          scriptNodeRef.current = proc;
        }
      } catch {
        // Ignore meter setup failures
      }
    }

    if (!usePcmFallback) {
      try {
        const preferredTypes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg;codecs=opus',
        ];
        const chosenMime = preferredTypes.find(
          (t) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t)
        );
        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recorderChunksRef.current.push(ev.data);
          }
        };
        recorder.start(250);
        mediaRecorderRef.current = recorder;
      } catch {
        usePcmFallback = true;
        mediaRecorderRef.current = null;
      }
    }

    const recognition = createOptionalArabicSpeechRecognition();
    if (recognition) {
      recognitionRef.current = recognition;
      recognition.onresult = (ev) => {
        try {
          const first = ev.results?.[0]?.[0]?.transcript;
          if (first) transcriptRef.current = first;
        } catch {
          // Ignore
        }
      };
      recognition.onerror = () => {};
      try {
        recognition.start();
      } catch {
        recognitionRef.current = null;
      }
    }

    stopTimeoutRef.current = window.setTimeout(() => {
      stopRecordingAndAnalyze();
    }, MAX_RECORDING_MS);
  }, [isNativeMobile, phase, stopRecordingAndAnalyze, voiceConsentGranted]);

  const handleMicToggle = () => {
    if (isNativeMobile || !voiceConsentGranted) return;
    if (phase === 'listening') {
      stopRecordingAndAnalyze();
    } else if (phase !== 'analyzing') {
      void startRecording();
    }
  };

  const handleListenModel = () => {
    speakArabicText(activeLetter.arabicName, {
      enabled: progress.soundEnabled,
      style: 'letter',
    });
  };

  const handleSelectLetter = (index: number, closeDrawer = false) => {
    attemptSeqRef.current += 1;
    if (phase === 'listening' || phase === 'analyzing') {
      cleanupRecordingResources();
    }
    setSelectedIndex(index);
    setPhase('idle');
    setEvaluation(null);
    setMicNotice(null);
    if (closeDrawer) {
      setIsDrawerOpen(false);
    }
  };

  const handleStepLetter = (delta: number) => {
    const nextIdx = (selectedIndex + delta + ARABIC_LETTERS.length) % ARABIC_LETTERS.length;
    handleSelectLetter(nextIdx, false);
  };

  const handleRestartTest = () => {
    attemptSeqRef.current += 1;
    if (phase === 'listening' || phase === 'analyzing') {
      cleanupRecordingResources();
    }
    setPhase('idle');
    setEvaluation(null);
    setMicNotice(null);
    playSoundEffect('pop', progress.soundEnabled);
  };

  const handleResetScore = () => {
    attemptSeqRef.current += 1;
    if (phase === 'listening' || phase === 'analyzing') {
      cleanupRecordingResources();
    }
    setCorrectCount(0);
    setAttemptsCount(0);
    sessionSolvedIdsRef.current.clear();
    setSessionSolvedIds([]);
    setEvaluation(null);
    setPhase('idle');
    playSoundEffect('pop', progress.soundEnabled);
  };

  const micDisabled = isNativeMobile || !voiceConsentGranted || phase === 'analyzing';

  return (
    <ActivityStage
      title="Test Vocal"
      subtitle={`Lettre ${activeLetter.chapter}/28 · ${correctCount} ✓ / ${attemptsCount} essais`}
      actions={
        <>
          <div className="inline-flex items-center gap-1.5 bg-white border border-[#E2E8F0] rounded-xl px-2.5 min-h-[44px] text-xs font-bold tabular-nums">
            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
            <span className="text-[#047857]">{correctCount}</span>
            <span className="text-[#CBD5E1]">/</span>
            <span className="text-[#475569]">{attemptsCount}</span>
          </div>

          <button
            type="button"
            onClick={handleResetScore}
            disabled={correctCount === 0 && attemptsCount === 0}
            aria-label="Réinitialiser le score"
            className="min-h-[44px] px-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-45 text-xs font-bold text-[#334155] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Réinitialiser le score</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            aria-expanded={isDrawerOpen}
            className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LayoutGrid className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span>Choisir ({selectedIndex + 1}/28)</span>
            <span className="font-arabic text-base leading-none text-[#B45309]" dir="rtl">
              {activeLetter.letter}
            </span>
          </button>
        </>
      }
    >
      {/* Centered Practice Card */}
      <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex flex-col justify-between overflow-y-auto md:overflow-hidden">
        {/* Letter Navigation Strip */}
        <div className="shrink-0 flex items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => handleStepLetter(-1)}
            className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs sm:text-sm font-bold text-[#0F172A] inline-flex items-center gap-1 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>Précédente</span>
          </button>

          <div className="text-center text-xs sm:text-sm font-bold text-[#475569] tabular-nums">
            <span>{activeLetter.chapter} / 28</span>
            {sessionSolvedIds.includes(activeLetter.id) && (
              <span className="ml-2 inline-flex items-center gap-1 text-[#059669]">
                <Star className="w-3.5 h-3.5 fill-[#10B981] text-[#10B981]" />
                Réussie
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleStepLetter(1)}
            className="min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs sm:text-sm font-bold text-[#0F172A] inline-flex items-center gap-1 transition-colors"
          >
            <span>Suivante</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* Center Hero: Giant Letter + Audio/Retry + Microphone */}
        <div className="flex-1 min-h-0 max-w-2xl w-full mx-auto flex flex-col items-center justify-center gap-3 sm:gap-4 py-2 text-center">
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-7">
            <button
              type="button"
              onClick={handleListenModel}
              className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl bg-[#E0F2FE]/45 border-2 border-[#BAE6FD] hover:border-[#0284C7] flex items-center justify-center shadow-xs transition-transform active:scale-[0.97]"
              aria-label={`Écouter ${activeLetter.nameFr}`}
            >
              <span
                className="font-arabic text-7xl sm:text-8xl font-bold text-[#0F172A] leading-none"
                dir="rtl"
              >
                {activeLetter.letter}
              </span>
            </button>

            <div className="flex flex-col items-center sm:items-start gap-1.5">
              <div className="flex items-center gap-2.5">
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
                  {activeLetter.nameFr}
                </h2>
                <span className="font-arabic text-2xl font-bold text-[#0284C7]" dir="rtl">
                  {activeLetter.arabicName}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#64748B]">
                Son [{activeLetter.phonetic}]
              </p>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleListenModel}
                  className="min-h-[46px] px-4 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4 shrink-0" />
                  <span>Écouter</span>
                </button>
                {!isNativeMobile && (
                  <button
                    type="button"
                    onClick={handleRestartTest}
                    className="min-h-[46px] px-3.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EEF2F6] border border-[#CBD5E1] text-[#334155] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Recommencer</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {isNativeMobile && (
            <div
              role="status"
              aria-live="polite"
              className="w-full bg-[#F0F9FF] border border-[#BAE6FD] rounded-2xl p-3.5 flex items-start gap-2.5 text-left text-xs sm:text-sm text-[#0C4A6E]"
            >
              <Info className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
              <p>
                L’évaluation vocale automatique est actuellement réservée à la version PC en ligne.
                Sur cet appareil mobile, tu peux choisir chaque lettre et écouter sa prononciation
                de référence.
              </p>
            </div>
          )}

          {!isNativeMobile && !voiceConsentGranted && (
            <div
              role="region"
              aria-label="Autorisation d’analyse vocale en ligne"
              className="w-full bg-[#F0F9FF] border border-[#BAE6FD] rounded-2xl p-3.5 flex flex-col gap-2.5 text-left text-xs sm:text-sm text-[#0C4A6E]"
            >
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
                <p>
                  <strong className="font-bold text-[#0F172A]">
                    Autorisation parentale requise (mode en ligne) :
                  </strong>{' '}
                  sur PC, le Test Vocal transmet temporairement la voix au serveur Alif (API Gemini)
                  et, si disponible, au service vocal du navigateur pour évaluer la prononciation.
                  Aucun enregistrement n’est conservé.
                </p>
              </div>
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none font-bold text-[#0369A1] pl-0.5">
                <input
                  type="checkbox"
                  checked={voiceConsentGranted}
                  onChange={(e) => handleToggleVoiceConsent(e.target.checked)}
                  className="w-4 h-4 rounded border-[#0284C7] text-[#0284C7] focus:ring-[#0284C7]"
                />
                <span>J’autorise l’envoi temporaire de la voix pour le Test Vocal en ligne</span>
              </label>
            </div>
          )}

          {!isNativeMobile && micNotice && (
            <div
              role="alert"
              className="w-full bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3 flex items-center gap-2.5 text-left text-xs sm:text-sm text-[#92400E]"
            >
              <MicOff className="w-5 h-5 text-[#D97706] shrink-0" />
              <span>{micNotice}</span>
            </div>
          )}

          {/* Primary Microphone Button */}
          <button
            type="button"
            onClick={handleMicToggle}
            disabled={micDisabled}
            aria-pressed={phase === 'listening'}
            className={`w-full sm:w-auto min-w-[260px] min-h-[60px] px-6 py-3 rounded-2xl font-bold text-base inline-flex items-center justify-center gap-3 transition-transform active:scale-[0.98] ${
              isNativeMobile || !voiceConsentGranted
                ? 'bg-[#CBD5E1] text-[#64748B] cursor-not-allowed'
                : phase === 'listening'
                ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white ring-4 ring-[#FECACA]'
                : phase === 'analyzing'
                ? 'bg-[#64748B] text-white cursor-wait'
                : 'bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-sm'
            }`}
          >
            {isNativeMobile ? (
              <>
                <MicOff className="w-5 h-5 shrink-0" />
                <span>Évaluation vocale sur PC uniquement</span>
              </>
            ) : !voiceConsentGranted ? (
              <>
                <MicOff className="w-5 h-5 shrink-0" />
                <span>Autorisation requise</span>
              </>
            ) : phase === 'listening' ? (
              <>
                <Square className="w-5 h-5 fill-white shrink-0" />
                <span>J’écoute… Arrêter</span>
              </>
            ) : phase === 'analyzing' ? (
              <>
                <Mic className="w-5 h-5 animate-pulse shrink-0" />
                <span>Analyse…</span>
              </>
            ) : (
              <>
                <Mic className="w-6 h-6 shrink-0" />
                <span>Parler au micro</span>
              </>
            )}
          </button>

          {!isNativeMobile && voiceConsentGranted && phase === 'idle' && !micNotice && (
            <div className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] sm:text-xs text-[#64748B]">
              <span>Analyse vocale en ligne active (audio non enregistré)</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => handleToggleVoiceConsent(false)}
                className="font-semibold text-[#0369A1] hover:underline"
              >
                Retirer l’autorisation
              </button>
            </div>
          )}

          {/* Live Audio Level Indicator */}
          {!isNativeMobile && phase === 'listening' && (
            <div
              role="status"
              aria-live="polite"
              className="w-full max-w-sm bg-[#FEF2F2] border border-[#FECACA] rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3"
            >
              <span className="text-xs font-bold text-[#B91C1C]">
                Micro actif · Prononce « {activeLetter.nameFr} »
              </span>
              <div className="flex items-end gap-1 h-7" aria-hidden="true">
                {audioBars.map((level, idx) => (
                  <span
                    key={idx}
                    className="w-2 rounded-full bg-[#DC2626] transition-transform duration-75"
                    style={{ height: `${Math.round(level * 26)}px` }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Result Banner */}
          {!isNativeMobile && phase === 'result' && evaluation && (
            <div
              role="status"
              aria-live="polite"
              className={`w-full rounded-2xl border-2 p-3 sm:p-4 flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left ${
                evaluation.status === 'correct'
                  ? 'bg-[#ECFDF5] border-[#10B981]'
                  : evaluation.status === 'incorrect'
                  ? 'bg-[#FEF2F2] border-[#EF4444]'
                  : 'bg-[#FFFBEB] border-[#F59E0B]'
              }`}
            >
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                  evaluation.status === 'correct'
                    ? 'bg-[#10B981] text-white'
                    : evaluation.status === 'incorrect'
                    ? 'bg-[#EF4444] text-white'
                    : 'bg-[#F59E0B] text-white'
                }`}
              >
                {evaluation.status === 'correct' ? (
                  <Check className="w-9 h-9 stroke-[3]" />
                ) : evaluation.status === 'incorrect' ? (
                  <X className="w-9 h-9 stroke-[3]" />
                ) : (
                  <AlertCircle className="w-9 h-9" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <h3
                  className={`text-base sm:text-lg font-bold ${
                    evaluation.status === 'correct'
                      ? 'text-[#065F46]'
                      : evaluation.status === 'incorrect'
                      ? 'text-[#991B1B]'
                      : 'text-[#92400E]'
                  }`}
                >
                  {evaluation.status === 'correct'
                    ? `Bravo ! « ${activeLetter.nameFr} » (+1 point)`
                    : evaluation.status === 'incorrect'
                    ? `Essaie encore ! Ce n’était pas « ${activeLetter.nameFr} »`
                    : 'On recommence ? (aucune erreur comptée)'}
                </h3>
                {(evaluation.heardSummary || evaluation.tipFr) && (
                  <p className="text-xs text-[#475569] truncate">
                    {evaluation.heardSummary || evaluation.tipFr}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {evaluation.status === 'incorrect' && (
                  <button
                    type="button"
                    onClick={handleListenModel}
                    className="min-h-[44px] px-3 rounded-xl bg-white border border-[#FCA5A5] text-xs font-bold text-[#991B1B] inline-flex items-center gap-1"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Écouter</span>
                  </button>
                )}
                {evaluation.status === 'correct' ? (
                  <button
                    type="button"
                    onClick={() => handleStepLetter(1)}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-xs font-bold text-white inline-flex items-center gap-1"
                  >
                    <span>Suivante</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startRecording()}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#0284C7] text-xs font-bold text-white inline-flex items-center gap-1"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Réessayer</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <EdgePullHandle
        isVisible={!isDrawerOpen}
        onOpen={() => setIsDrawerOpen(true)}
        label="28 lettres"
        badgeGlyph={activeLetter.letter}
        ariaLabel="Choisir une lettre"
      />

      <SlidingPanel
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title="Choisir une lettre (28)"
        subtitle={`${sessionSolvedIds.length}/28 réussies`}
        placement="bottom-md-right"
        widthClass="md:w-[400px]"
      >
        <LetterPickerGrid
          selectedId={activeLetter.id}
          completedIds={sessionSolvedIds}
          onSelect={(_, idx) => handleSelectLetter(idx, true)}
        />
      </SlidingPanel>
    </ActivityStage>
  );
};
