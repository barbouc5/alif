import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GripHorizontal,
  GripVertical,
  LayoutGrid,
  Mic,
  MicOff,
  RotateCcw,
  Square,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import {
  playSoundEffect,
  playVoiceCue,
  preloadArabicSpeech,
  speakArabicText,
} from '../utils/soundEngine';
import {
  blobToBase64,
  createOptionalArabicSpeechRecognition,
  encodePcm16ToWavBlob,
  evaluateTranscriptLocally,
  PronunciationEvaluationResult,
  SpeechRecognitionLike,
} from '../utils/vocalPronunciation';

type VocalPhase = 'idle' | 'listening' | 'analyzing' | 'result';

const MAX_RECORDING_MS = 3800;
const INITIAL_BARS = [0.18, 0.28, 0.42, 0.55, 0.42, 0.28, 0.18];

export const TestVocalView: React.FC = () => {
  const { progress, awardStars, markLetterMastered } = useProgress();

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [phase, setPhase] = useState<VocalPhase>('idle');
  const [evaluation, setEvaluation] = useState<PronunciationEvaluationResult | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [audioBars, setAudioBars] = useState<number[]>(INITIAL_BARS);

  const [correctCount, setCorrectCount] = useState(0);
  const [attemptsCount, setAttemptsCount] = useState(0);
  const [sessionSolvedIds, setSessionSolvedIds] = useState<string[]>([]);

  // Collapsible 28-letter selector drawer (collapsed by default)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const activeLetter: ArabicLetter = ARABIC_LETTERS[selectedIndex] || ARABIC_LETTERS[0];

  // Ephemeral in-memory refs for active capture (cleared immediately after analysis)
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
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

  useEffect(() => {
    activeLetterRef.current = activeLetter;
  }, [activeLetter]);

  // Quietly pre-warm the active letter's audio clip when viewed so speaker button plays reliably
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
        // Ignore recognition abort error
      }
      recognitionRef.current = null;
    }
    if (scriptNodeRef.current) {
      try {
        scriptNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect error
      }
      scriptNodeRef.current.onaudioprocess = null;
      scriptNodeRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop error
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
      recorderChunksRef.current = [];
      pcmChunksRef.current = [];
    };
  }, [cleanupRecordingResources]);

  useEffect(() => {
    if (!isDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDrawerOpen]);

  const applyEvaluationResult = useCallback(
    (result: PronunciationEvaluationResult, targetLetter: ArabicLetter, attemptSeq: number) => {
      if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;
      setEvaluation(result);
      setPhase('result');

      if (result.status === 'correct') {
        playSoundEffect('success', progress.soundEnabled);
        playVoiceCue('enc_bravo_pronounce', { enabled: progress.soundEnabled });
        setCorrectCount((prev) => prev + 1);
        setAttemptsCount((prev) => prev + 1);
        setSessionSolvedIds((prev) => {
          if (prev.includes(targetLetter.id)) return prev;
          awardStars(2, `Prononciation réussie : ${targetLetter.nameFr}`);
          markLetterMastered(targetLetter.id);
          return [...prev, targetLetter.id];
        });
      } else if (result.status === 'incorrect') {
        playSoundEffect('tryAgain', progress.soundEnabled);
        playVoiceCue('enc_try_again', { enabled: progress.soundEnabled });
        setAttemptsCount((prev) => prev + 1);
      } else {
        // Uncertain or silence: gently prompt retry WITHOUT counting an error
        playSoundEffect('pop', progress.soundEnabled);
        playVoiceCue('enc_listen_again', { enabled: progress.soundEnabled });
      }
    },
    [awardStars, markLetterMastered, progress.soundEnabled]
  );

  const finalizeAndEvaluate = useCallback(
    async (recordedBlob: Blob | null, targetLetter: ArabicLetter, attemptSeq: number) => {
      const capturedTranscript = transcriptRef.current.trim();
      const peakRms = peakRmsRef.current;
      const activeFrames = activeVoiceFramesRef.current;

      // Immediately release temporary recording buffers (never keep child audio)
      recorderChunksRef.current = [];
      pcmChunksRef.current = [];
      transcriptRef.current = '';

      if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;

      // 1. Voice Activity Detection check: silence or tiny noise -> uncertain, zero error counted
      if ((peakRms < 0.015 || activeFrames < 2) && !capturedTranscript) {
        applyEvaluationResult(
          {
            status: 'uncertain',
            heardSummary: 'Aucun son clair détecté dans le micro.',
            tipFr: 'Rapproche-toi du micro et prononce bien fort le nom de la lettre.',
            source: 'vad',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      // 2. If offline, evaluate locally using on-device speech recognition if supported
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
                  ? 'Continue comme ça !'
                  : 'Écoute le modèle avec le haut-parleur puis réessaie.',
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
            heardSummary: 'Mode hors ligne détecté sur cet appareil.',
            tipFr:
              'Écoute d’abord la lettre avec le haut-parleur pour comparer, ou connecte le Wi-Fi pour la vérification vocale automatique.',
            source: 'local',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      // 3. Transient online evaluation (audio stays strictly in RAM and is never stored)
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
          // Fall back cleanly to local SpeechRecognition check if available
        }
      }

      // 4. Fallback if server request could not complete
      if (capturedTranscript) {
        const localStatus = evaluateTranscriptLocally(capturedTranscript, targetLetter);
        applyEvaluationResult(
          {
            status: localStatus,
            heardSummary:
              localStatus === 'correct'
                ? `Bravo ! Tu as bien prononcé « ${targetLetter.nameFr} ».`
                : 'Résultat vérifié localement.',
            tipFr:
              localStatus === 'correct'
                ? ''
                : 'Écoute la lettre puis recommence doucement.',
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
          heardSummary: 'L’analyse vocale n’a pas pu se terminer.',
          tipFr: 'Aucune erreur comptée ! Réessaie dans un instant.',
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
        // Ignore stop errors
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
        // Fall through to PCM fallback below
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
    if (phase === 'listening' || phase === 'analyzing') return;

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
      setMicNotice(
        'Le microphone n’est pas accessible sur ce navigateur ou cette page (vérifie l’accès HTTPS).'
      );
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
        setMicNotice(
          'Autorisation du microphone refusée. Active le micro dans les réglages de ta tablette ou du navigateur puis réessaie.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setMicNotice('Aucun microphone détecté sur cet appareil.');
      } else {
        setMicNotice(
          'Impossible d’ouvrir le microphone pour le moment. Vérifie qu’aucune autre application ne l’utilise.'
        );
      }
      return;
    }

    if (!mountedRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    streamRef.current = stream;
    setPhase('listening');

    // Set up Web Audio AnalyserNode for live visual feedback & local VAD (plus PCM fallback)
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

        // Attach silent PCM capture when MediaRecorder isn't available or as safe backup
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
        // Continue with MediaRecorder even if Web Audio meter fails
      }
    }

    // Primary recorder: standard MediaRecorder if supported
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

    // Optional on-device SpeechRecognition (bonus offline support when browser provides it; never required)
    const recognition = createOptionalArabicSpeechRecognition();
    if (recognition) {
      recognitionRef.current = recognition;
      recognition.onresult = (ev) => {
        try {
          const first = ev.results?.[0]?.[0]?.transcript;
          if (first) {
            transcriptRef.current = first;
          }
        } catch {
          // Ignore parse errors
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
  }, [phase, stopRecordingAndAnalyze]);

  const handleMicToggle = () => {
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
    setSessionSolvedIds([]);
    setEvaluation(null);
    setPhase('idle');
    playSoundEffect('pop', progress.soundEnabled);
  };

  const handleEdgePointerDown = (e: React.PointerEvent) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleEdgePointerUp = (e: React.PointerEvent, action: 'open' | 'close') => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const isSwipeLeft = dx < -32 && Math.abs(dx) > Math.abs(dy);
    const isSwipeRight = dx > 36 && Math.abs(dx) > Math.abs(dy);
    const isSwipeUp = dy < -32 && Math.abs(dy) > Math.abs(dx);
    const isSwipeDown = dy > 36 && Math.abs(dy) > Math.abs(dx);

    if (action === 'open' && (isSwipeLeft || isSwipeUp)) {
      setIsDrawerOpen(true);
    } else if (action === 'close' && (isSwipeRight || isSwipeDown)) {
      setIsDrawerOpen(false);
    }
  };

  const accuracyPct = useMemo(() => {
    if (attemptsCount === 0) return null;
    return Math.round((correctCount / attemptsCount) * 100);
  }, [correctCount, attemptsCount]);

  return (
    <section className="relative max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-14 sm:pb-8">
      {/* Top Bar: Title, Score Counters, Reset Score & Collapsible 28-Letter Menu Button */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3 sm:mb-4">
        <div>
          <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-0.5">
            Test Vocal · Entraînement à la prononciation
          </p>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A]">
            Prononce les lettres arabes à voix haute
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Score & Attempts Counters */}
          <div className="flex items-center gap-2 bg-white border border-[#E2E8F0] rounded-xl px-3 min-h-[46px]">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#047857] tabular-nums">
              <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
              <span>{correctCount}</span>
              <span className="font-medium text-[#64748B]">
                {correctCount > 1 ? 'bonnes réponses' : 'bonne réponse'}
              </span>
            </div>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              ·
            </span>
            <div className="text-xs sm:text-sm font-semibold text-[#334155] tabular-nums">
              {attemptsCount} {attemptsCount > 1 ? 'tentatives' : 'tentative'}
              {accuracyPct !== null ? ` (${accuracyPct}%)` : ''}
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetScore}
            disabled={correctCount === 0 && attemptsCount === 0}
            className="min-h-[46px] px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-45 disabled:cursor-not-allowed text-xs sm:text-sm font-semibold text-[#334155] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Réinitialiser le score</span>
          </button>

          <button
            type="button"
            onClick={() => setIsDrawerOpen((prev) => !prev)}
            aria-expanded={isDrawerOpen}
            className={`min-h-[46px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap active:scale-[0.98] ${
              isDrawerOpen
                ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1]'
                : 'bg-white border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] shadow-xs'
            }`}
          >
            <LayoutGrid className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span>Choisir une lettre ({selectedIndex + 1}/28)</span>
            <span className="font-arabic text-base leading-none text-[#B45309]" dir="rtl">
              {activeLetter.letter}
            </span>
          </button>
        </div>
      </div>

      {/* Centered Practice Stage */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-6">
        {/* Letter Navigation Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 sm:pb-4 mb-4 border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => handleStepLetter(-1)}
            className="min-h-[46px] px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs sm:text-sm font-bold text-[#0F172A] inline-flex items-center gap-1.5 transition-colors active:scale-[0.98]"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>Lettre précédente</span>
          </button>

          <div className="text-center px-2">
            <span className="text-xs sm:text-sm font-semibold text-[#64748B] tabular-nums">
              Lettre {activeLetter.chapter} sur 28
            </span>
            {sessionSolvedIds.includes(activeLetter.id) && (
              <span className="ml-2 inline-flex items-center gap-1 text-xs font-bold text-[#047857]">
                <Star className="w-3.5 h-3.5 fill-[#10B981] text-[#10B981]" />
                Réussie
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleStepLetter(1)}
            className="min-h-[46px] px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs sm:text-sm font-bold text-[#0F172A] inline-flex items-center gap-1.5 transition-colors active:scale-[0.98]"
          >
            <span>Lettre suivante</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* Centered Letter Display + Microphone & Feedback Area */}
        <div className="max-w-3xl mx-auto flex flex-col items-center text-center gap-4 sm:gap-5 py-1 sm:py-2">
          {/* Large Letter Card + Model Speaker */}
          <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 sm:p-6">
            <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-2xl bg-white border-2 border-[#BAE6FD] flex items-center justify-center shadow-xs shrink-0">
              <span
                className="font-arabic text-7xl sm:text-8xl font-bold text-[#0F172A] leading-none select-none"
                dir="rtl"
              >
                {activeLetter.letter}
              </span>
            </div>

            <div className="flex flex-col items-center sm:items-start text-center sm:text-left gap-2">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
                  {activeLetter.nameFr}
                </h2>
                <span
                  className="font-arabic text-2xl sm:text-3xl font-bold text-[#0284C7]"
                  dir="rtl"
                >
                  {activeLetter.arabicName}
                </span>
              </div>
              <p className="text-sm sm:text-base font-medium text-[#475569]">
                Son attendu : <span className="font-bold text-[#0F172A]">[{activeLetter.phonetic}]</span>
              </p>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1">
                <button
                  type="button"
                  onClick={handleListenModel}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] text-[#0369A1] text-sm font-bold inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <Volume2 className="w-5 h-5 shrink-0" />
                  <span>Écouter la lettre</span>
                </button>

                <button
                  type="button"
                  onClick={() => playVoiceCue('cue_speak_now', { enabled: progress.soundEnabled })}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] text-sm font-bold inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <Volume2 className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span>Consigne</span>
                </button>

                <button
                  type="button"
                  onClick={handleRestartTest}
                  className="min-h-[48px] px-4 py-2.5 rounded-xl bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[#334155] text-sm font-bold inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Recommencer le test</span>
                </button>
              </div>
            </div>
          </div>

          {/* Microphone Permission / Hardware Alert */}
          {micNotice && (
            <div
              role="alert"
              className="w-full bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3.5 sm:p-4 flex items-start gap-3 text-left"
            >
              <MicOff className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-[#92400E] leading-relaxed">
                <p className="font-bold mb-0.5">Accès au microphone requis</p>
                <p>{micNotice}</p>
              </div>
            </div>
          )}

          {/* Microphone Action & Live Listening Visual Indicator */}
          <div className="w-full flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={handleMicToggle}
              disabled={phase === 'analyzing'}
              aria-pressed={phase === 'listening'}
              className={`w-full sm:w-auto min-w-[260px] min-h-[64px] px-6 py-3.5 rounded-2xl font-bold text-base sm:text-lg inline-flex items-center justify-center gap-3 transition-all active:scale-[0.98] ${
                phase === 'listening'
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white ring-4 ring-[#FECACA]'
                  : phase === 'analyzing'
                  ? 'bg-[#64748B] text-white cursor-wait'
                  : 'bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-sm'
              }`}
            >
              {phase === 'listening' ? (
                <>
                  <Square className="w-6 h-6 fill-white shrink-0" />
                  <span>J’écoute… Appuie pour arrêter</span>
                </>
              ) : phase === 'analyzing' ? (
                <>
                  <Mic className="w-6 h-6 animate-pulse shrink-0" />
                  <span>Analyse en cours…</span>
                </>
              ) : (
                <>
                  <Mic className="w-6 h-6 shrink-0" />
                  <span>Appuie sur le micro et prononce « {activeLetter.nameFr} »</span>
                </>
              )}
            </button>

            {/* Live Waveform Indicator while Microphone is Active */}
            {phase === 'listening' && (
              <div
                role="status"
                aria-live="polite"
                className="w-full max-w-md bg-[#FEF2F2] border border-[#FECACA] rounded-2xl px-4 py-3 flex flex-col items-center gap-2"
              >
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#B91C1C]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] animate-ping" />
                  <span>Micro actif · Prononce la lettre maintenant !</span>
                </div>
                <div
                  className="flex items-end justify-center gap-1.5 h-9"
                  aria-hidden="true"
                >
                  {audioBars.map((level, idx) => (
                    <span
                      key={idx}
                      className="w-2.5 rounded-full bg-[#DC2626] transition-all duration-75"
                      style={{ height: `${Math.round(level * 34)}px` }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Result Panel: Correct (✓), Incorrect (✗), or Uncertain (no error) */}
          {phase === 'result' && evaluation && (
            <div
              role="status"
              aria-live="polite"
              className={`w-full rounded-2xl border-2 p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left ${
                evaluation.status === 'correct'
                  ? 'bg-[#ECFDF5] border-[#10B981]'
                  : evaluation.status === 'incorrect'
                  ? 'bg-[#FEF2F2] border-[#EF4444]'
                  : 'bg-[#FFFBEB] border-[#F59E0B]'
              }`}
            >
              {/* Big Visual Status Badge */}
              <div
                className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center shrink-0 ${
                  evaluation.status === 'correct'
                    ? 'bg-[#10B981] text-white'
                    : evaluation.status === 'incorrect'
                    ? 'bg-[#EF4444] text-white'
                    : 'bg-[#F59E0B] text-white'
                }`}
              >
                {evaluation.status === 'correct' ? (
                  <Check className="w-10 h-10 sm:w-12 sm:h-12 stroke-[3]" />
                ) : evaluation.status === 'incorrect' ? (
                  <X className="w-10 h-10 sm:w-12 sm:h-12 stroke-[3]" />
                ) : (
                  <AlertCircle className="w-10 h-10 sm:w-12 sm:h-12" />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <h3
                  className={`text-lg sm:text-xl font-bold ${
                    evaluation.status === 'correct'
                      ? 'text-[#065F46]'
                      : evaluation.status === 'incorrect'
                      ? 'text-[#991B1B]'
                      : 'text-[#92400E]'
                  }`}
                >
                  {evaluation.status === 'correct'
                    ? `Bravo ! Bonne prononciation de « ${activeLetter.nameFr} » (+1 point)`
                    : evaluation.status === 'incorrect'
                    ? `Essaie encore ! Ce n’était pas « ${activeLetter.nameFr} »`
                    : 'On recommence ensemble ? (aucune erreur comptée)'}
                </h3>

                {evaluation.heardSummary && (
                  <p className="text-xs sm:text-sm font-medium text-[#334155]">
                    {evaluation.heardSummary}
                  </p>
                )}

                {evaluation.tipFr && (
                  <p className="text-xs sm:text-sm text-[#475569]">{evaluation.tipFr}</p>
                )}

                {evaluation.status === 'incorrect' && (
                  <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={handleListenModel}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#FCA5A5] hover:bg-[#FEF2F2] text-xs sm:text-sm font-bold text-[#991B1B] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Volume2 className="w-4 h-4 shrink-0" />
                      <span>Écouter la bonne prononciation</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void startRecording()}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>Réessayer</span>
                    </button>
                  </div>
                )}

                {evaluation.status === 'uncertain' && (
                  <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={() => void startRecording()}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Mic className="w-4 h-4 shrink-0" />
                      <span>Parler à nouveau</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleListenModel}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#FCD34D] hover:bg-[#FFFBEB] text-xs sm:text-sm font-bold text-[#92400E] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Volume2 className="w-4 h-4 shrink-0" />
                      <span>Écouter la lettre</span>
                    </button>
                  </div>
                )}

                {evaluation.status === 'correct' && (
                  <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={() => handleStepLetter(1)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Lettre suivante</span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Privacy Note */}
          <p className="text-[11px] sm:text-xs text-[#64748B]">
            Les voix ne sont jamais enregistrées ni conservées : l’analyse est immédiate et éphémère.
          </p>
        </div>
      </div>

      {/* Fixed Pull Handle on Screen Edge when Drawer is Collapsed */}
      {!isDrawerOpen && (
        <button
          type="button"
          onClick={() => setIsDrawerOpen(true)}
          onPointerDown={handleEdgePointerDown}
          onPointerUp={(e) => handleEdgePointerUp(e, 'open')}
          aria-label="Ouvrir le menu des 28 lettres"
          className="fixed right-2 bottom-20 md:bottom-auto md:top-1/2 md:-translate-y-1/2 z-30 min-h-[48px] px-3 py-2.5 rounded-2xl bg-[#0F172A]/90 hover:bg-[#0F172A] text-white shadow-lg flex items-center gap-1.5 text-xs font-bold backdrop-blur-xs touch-none"
        >
          <GripVertical className="w-4 h-4 text-[#38BDF8] hidden md:block" />
          <GripHorizontal className="w-4 h-4 text-[#38BDF8] md:hidden" />
          <span>28 lettres</span>
          <span className="font-arabic text-base leading-none text-[#FDE68A]" dir="rtl">
            {activeLetter.letter}
          </span>
        </button>
      )}

      {/* Backdrop & Collapsible Contextual 28-Letter Drawer */}
      {isDrawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F172A]/35 backdrop-blur-[1px]"
          onClick={() => setIsDrawerOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Choisir une lettre parmi les 28 lettres arabes"
        aria-hidden={!isDrawerOpen}
        onPointerDown={handleEdgePointerDown}
        onPointerUp={(e) => handleEdgePointerUp(e, 'close')}
        className={`fixed z-50 bg-white border-[#CBD5E1] shadow-2xl flex flex-col transition-transform duration-200 ease-out
          inset-x-0 bottom-0 max-h-[82vh] rounded-t-3xl border-t
          md:inset-y-0 md:left-auto md:right-0 md:w-[390px] md:max-w-[92vw] md:max-h-none md:rounded-t-none md:rounded-l-3xl md:border-t-0 md:border-l
          ${
            isDrawerOpen
              ? 'translate-y-0 md:translate-x-0'
              : 'translate-y-full md:translate-y-0 md:translate-x-full pointer-events-none'
          }`}
      >
        <div className="md:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-12 h-1.5 rounded-full bg-[#CBD5E1]" />
        </div>

        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#E2E8F0]">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#0F172A] truncate">
              Choisir une lettre (28)
            </h2>
            <p className="text-[11px] sm:text-xs text-[#64748B]">
              {sessionSolvedIds.length} / 28 réussies dans cette session
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsDrawerOpen(false)}
            aria-label="Refermer la liste des lettres"
            className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <X className="w-4 h-4" />
            <span>Fermer</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
          <div className="grid grid-cols-4 gap-2" dir="rtl">
            {ARABIC_LETTERS.map((item, idx) => {
              const isSelected = idx === selectedIndex;
              const isSolved = sessionSolvedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectLetter(idx, true)}
                  className={`relative min-h-[58px] rounded-xl border flex flex-col items-center justify-center py-1.5 px-1 transition-colors active:scale-[0.97] ${
                    isSelected
                      ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1]'
                      : isSolved
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A]'
                  }`}
                >
                  <span className="font-arabic text-2xl font-bold leading-none mb-0.5">
                    {item.letter}
                  </span>
                  <span className="text-[10px] font-semibold truncate max-w-full" dir="ltr">
                    {item.nameFr}
                  </span>
                  {isSolved && (
                    <span className="absolute top-1 left-1 w-2 h-2 rounded-full bg-[#10B981]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    </section>
  );
};
