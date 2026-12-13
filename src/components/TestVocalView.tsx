import { PedagogicalFeedback, useSupervisorSpeech } from './ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../curriculum/progressionService';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { ArabicLetter } from '../data/arabicCurriculum';
import { useCurriculum } from '../curriculum/CurriculumContext';
import {
  resolveToolInstanceConfig,
  resolveVocalConfig,
  type ResolvedVocalConfig,
} from '../curriculum/activityConfig';
import { LETTER_RECORDING_MS } from '../curriculum/vocalDuration';
import type { ActivityInstanceId } from '../curriculum/types';
import { useProgress } from '../context/ProgressContext';
import {
  resolveLiveApiUrl,
  setAudioMode,
  useAudioConfig,
} from '../utils/audioModeConfig';
import {
  FirebaseVocalEvaluationError,
  VocalQuotaState,
  evaluatePronunciationViaFirebaseAi,
  getGeminiVocalServiceStatus,
  getVocalEvaluationModelName,
  isFirebaseAiConfigured,
  logFirebaseDiag,
  normalizeGeminiAudioMimeType,
} from '../utils/firebaseAiService';
import {
  playSoundEffect,
  preloadArabicSpeech,
  speakArabicText,
  stopSpeech,
} from '../utils/soundEngine';
import {
  blobToBase64,
  createOptionalArabicSpeechRecognition,
  encodePcm16ToWavBlob,
  evaluateTranscriptLocally,
  getVocalAudioContextConstructor,
  getVocalRms,
  readStoredVoiceConsent,
  storeVoiceConsent,
  VOCAL_ACTIVE_FRAME_RMS,
  VOCAL_MIC_CONSTRAINTS,
  PronunciationEvaluationResult,
  SpeechRecognitionLike,
} from '../utils/vocalPronunciation';
import { PronunciationStudio } from './PronunciationStudio';
import { ActivityStage } from './ui/ActivityStage';
import { LetterPickerGrid } from './ui/LetterPickerGrid';
import { SlidingPanel } from './ui/SlidingPanel';

type VocalPhase = 'idle' | 'listening' | 'analyzing' | 'result';
type MicPermissionDiag = 'granted' | 'denied' | 'not-found' | 'unsupported' | 'error';
type EvalServiceDiag = 'firebase-ai' | 'backend-api' | 'browser-speech' | 'local-only' | 'none';
type VocalErrorKindDiag =
  | 'none'
  | 'mic-access'
  | 'recording-error'
  | 'format-incompatible'
  | 'service-unavailable'
  | 'quota-daily'
  | 'quota-rate'
  | 'offline'
  | 'vad-silence'
  | 'local-practice';

const BACKEND_RATE_LIMIT_COOLDOWN_MS = 30_000;
const INITIAL_BARS = [0.18, 0.28, 0.42, 0.55, 0.42, 0.28, 0.18];

function isMicrophoneApiAvailable(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')
  );
}

function nowMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

interface TestVocalViewProps {
  activityId?: ActivityInstanceId;
  initialDifficultyId?: string;
  onBack?: () => void;
}

export const TestVocalView: React.FC<TestVocalViewProps> = (props) => {
  const { getActivityToolBinding } = useCurriculum();
  const binding = props.activityId && getActivityToolBinding(props.activityId);
  if (props.activityId && binding && binding.toolId === 'pronunciation-studio' && binding.mode === 'practice') {
    return <PronunciationStudio key={props.activityId + ':' + (props.initialDifficultyId ?? '')} {...props} activityId={props.activityId} />;
  }
  return <LegacyTestVocalView {...props} />;
};

const LegacyTestVocalView: React.FC<TestVocalViewProps> = ({ activityId, onBack }) => {
  const { speakFrenchAudio, speakFrenchRetry } = useSupervisorSpeech();
  const { activeCurriculum, activeLanguage, activeResources } = useCurriculum();
  const fontClass = activeLanguage.typography.fontClass;
  const readingDir = activeLanguage.readingDirection;
  const speechRecognitionLocale = activeLanguage.audio.speechRecognitionLocale;
  const { progress, recordPedagogicalEvent } = useProgress();
  const [progressSessionId] = useState(createPedagogicalSessionId);
  const audioConfig = useAudioConfig();

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveToolInstanceConfig(activeCurriculum, activityId, {
            resources: activeResources,
            expectedToolId: 'pronunciation-studio',
            expectedMode: 'letter',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedVocalConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedVocalConfig;
    }
    return resolveVocalConfig(activeCurriculum, undefined, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);
  const letters = config.letters;

  const isOnlineMode = audioConfig.mode === 'gemini-live';
  const micApiAvailable = isMicrophoneApiAvailable();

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

  const activeLetter: ArabicLetter = letters[selectedIndex] || letters[0];
  const safeSelectedIndex = Math.max(
    0,
    letters.findIndex((l) => l.id === activeLetter.id)
  );
  const prevConfigSignatureRef = useRef<string>(config.configSignature);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const evalAbortRef = useRef<AbortController | null>(null);
  const recorderChunksRef = useRef<BlobPart[]>([]);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const scriptNodeRef = useRef<ScriptProcessorNode | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef<string>('');
  const peakRmsRef = useRef<number>(0);
  const activeVoiceFramesRef = useRef<number>(0);
  const recordingStartedAtRef = useRef<number>(0);
  const recordingErrorRef = useRef<string | null>(null);
  const backendQuotaCooldownUntilRef = useRef<number>(0);
  const isStoppingRef = useRef<boolean>(false);
  const awaitingMicRef = useRef(false);
  const mountedRef = useRef<boolean>(true);
  const attemptSeqRef = useRef<number>(0);
  const vocalRunIdRef = useRef<number>(1);
  const activeLetterRef = useRef<ArabicLetter>(activeLetter);
  const sessionSolvedIdsRef = useRef<Set<string>>(new Set());
  const isOnlineModeRef = useRef<boolean>(isOnlineMode);
  const voiceConsentRef = useRef<boolean>(voiceConsentGranted);

  useEffect(() => {
    activeLetterRef.current = activeLetter;
  }, [activeLetter]);

  useEffect(() => {
    isOnlineModeRef.current = isOnlineMode;
  }, [isOnlineMode]);

  useEffect(() => {
    voiceConsentRef.current = voiceConsentGranted;
  }, [voiceConsentGranted]);

  useEffect(() => {
    if (isInstanceUnavailable) return;
    void preloadArabicSpeech(activeLetter.arabicName, 'letter');
  }, [activeLetter.arabicName, isInstanceUnavailable]);

  const emitVocalDiag = useCallback(
    (
      level: 'info' | 'warn' | 'error',
      message: string,
      details: {
        letterId?: string;
        micAvailable?: boolean;
        micPermission?: MicPermissionDiag;
        mimeType?: string;
        durationMs?: number;
        sizeBytes?: number;
        evalService?: EvalServiceDiag;
        model?: string;
        resultStatus?: 'correct' | 'incorrect' | 'uncertain' | 'error';
        errorKind?: VocalErrorKindDiag;
        errorCode?: string;
        quotaState?: VocalQuotaState;
      }
    ) => {
      // Strictly non-personal technical metadata: never logs audio data, transcripts, or keys
      logFirebaseDiag('vocal-eval', level, message, {
        mode: isOnlineModeRef.current ? 'online' : 'local',
        letterId: details.letterId ?? activeLetterRef.current.id,
        micAvailable: details.micAvailable ?? micApiAvailable,
        micPermission: details.micPermission,
        mimeType: details.mimeType,
        durationMs: details.durationMs,
        sizeBytes: details.sizeBytes,
        evalService: details.evalService,
        model: details.model,
        resultStatus: details.resultStatus,
        errorKind: details.errorKind,
        errorCode: details.errorCode,
        quotaState: details.quotaState,
      });
    },
    [micApiAvailable]
  );

  const cleanupRecordingResources = useCallback(() => {
    if (stopTimeoutRef.current !== null) {
      window.clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (evalAbortRef.current) {
      try {
        evalAbortRef.current.abort();
      } catch {
        // Ignore
      }
      evalAbortRef.current = null;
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
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.onstop = recorder.ondataavailable = recorder.onerror = null;
      if (recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* Tracks have already stopped. */ }
      }
    }
    mediaRecorderRef.current = null;
    setAudioBars(INITIAL_BARS);
  }, []);

  useEffect(() => {
    if (isInstanceUnavailable) return;
    recordPedagogicalEvent({
      type: 'activity_started',
      activityId: config.activityId,
      toolId: 'pronunciation-studio',
      mode: 'letter',
      measurable: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.configSignature, isInstanceUnavailable]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      attemptSeqRef.current += 1;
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
    voiceConsentRef.current = granted;
    setVoiceConsentGranted(granted);
    storeVoiceConsent(granted);
  };

  const appliedAttemptRef = useRef<number | null>(null);
  const applyEvaluationResult = useCallback(
    (result: PronunciationEvaluationResult, targetLetter: ArabicLetter, attemptSeq: number) => {
      if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;
      if (appliedAttemptRef.current === attemptSeq) return;
      appliedAttemptRef.current = attemptSeq;
      setEvaluation(result);
      setPhase('result');

      if (result.status === 'correct') {
        const firstSuccessForLetter = !sessionSolvedIdsRef.current.has(targetLetter.id);
        playSoundEffect('success', progress.soundEnabled);
        speakFrenchAudio('enc_vocal_success', { enabled: progress.soundEnabled });
        setCorrectCount((prev) => prev + 1);
        setAttemptsCount((prev) => prev + 1);
        recordPedagogicalEvent({
          type: 'answer_correct',
          activityId: config.activityId,
          toolId: 'pronunciation-studio',
          mode: 'letter',
          resourceId: targetLetter.id,
          contentType: 'letter',
          firstTry: true,
          measurable: true,
        });
        recordPedagogicalEvent({
          type: 'exercise_completed',
          activityId: config.activityId,
          toolId: 'pronunciation-studio',
          mode: 'letter',
          resourceId: targetLetter.id,
          contentType: 'letter',
          measurable: true,
          dedupeKey: `${progressSessionId}:voc_ex_${config.activityId}_${targetLetter.id}_${vocalRunIdRef.current}_${attemptSeq}`,
        }, config.schoolLevelId, {
          reward: firstSuccessForLetter
            ? { stars: config.rewardStars, reason: `Prononciation réussie : ${targetLetter.nameFr}`, masteredLetterId: targetLetter.id }
            : undefined,
        });
        if (firstSuccessForLetter) {
          sessionSolvedIdsRef.current.add(targetLetter.id);
          setSessionSolvedIds((prev) =>
            prev.includes(targetLetter.id) ? prev : [...prev, targetLetter.id]
          );
        }
      } else if (result.status === 'incorrect') {
        playSoundEffect('tryAgain', progress.soundEnabled);
        speakFrenchRetry({ enabled: progress.soundEnabled });
        setAttemptsCount((prev) => prev + 1);
        recordPedagogicalEvent({
          type: 'answer_incorrect',
          activityId: config.activityId,
          toolId: 'pronunciation-studio',
          mode: 'letter',
          resourceId: targetLetter.id,
          contentType: 'letter',
          measurable: true,
          technical: false,
        });
      } else {
        // Technical / VAD / offline / quota / local-practice results are NEVER counted as errors.
        playSoundEffect('pop', progress.soundEnabled);
        if (result.source === 'vad') {
          speakFrenchAudio('retry_vocal_uncertain', { enabled: progress.soundEnabled });
        }
      }
    },
    [
      config.activityId,
      config.rewardStars,
      config.schoolLevelId,
      progress.soundEnabled,
      recordPedagogicalEvent,
    ]
  );

  const finalizeAndEvaluate = useCallback(
    async (
      recordedBlob: Blob | null,
      targetLetter: ArabicLetter,
      attemptSeq: number,
      meta: { durationMs: number; recordingError: string | null }
    ) => {
      const capturedTranscript = transcriptRef.current.trim();
      const peakRms = peakRmsRef.current;
      const activeFrames = activeVoiceFramesRef.current;
      const blobSizeBytes = recordedBlob?.size ?? 0;
      const rawMimeType = recordedBlob?.type || 'none';

      // Never retain audio buffers after stopping
      recorderChunksRef.current = [];
      pcmChunksRef.current = [];
      transcriptRef.current = '';

      if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;

      // 1. Real recording failure (no usable audio captured and recorder failed)
      if (meta.recordingError && blobSizeBytes <= 200 && !capturedTranscript) {
        emitVocalDiag('warn', 'Erreur d’enregistrement audio', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: rawMimeType,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: 'none',
          resultStatus: 'error',
          errorKind: 'recording-error',
          errorCode: meta.recordingError,
        });
        applyEvaluationResult(
          {
            status: 'uncertain',
            heardSummary: 'Erreur lors de l’enregistrement audio sur cet appareil.',
            tipFr: 'Aucune erreur comptée ! Réessaie ou vérifie le micro.',
            source: 'local',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      // 2. VAD silence / low signal check
      if ((peakRms < 0.015 || activeFrames < 2) && !capturedTranscript) {
        emitVocalDiag('info', 'Aucun son clair détecté (VAD)', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: rawMimeType,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: 'local-only',
          resultStatus: 'uncertain',
          errorKind: 'vad-silence',
        });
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

      // 3. Mode Local: never transmit audio externally — allow local practice with reference audio
      if (!isOnlineModeRef.current || !voiceConsentRef.current) {
        emitVocalDiag('info', 'Entraînement local terminé sans envoi externe', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: rawMimeType,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: 'local-only',
          resultStatus: 'uncertain',
          errorKind: 'local-practice',
        });
        applyEvaluationResult(
          {
            status: 'uncertain',
            heardSummary: 'Voix bien captée en mode Local (aucune transmission externe).',
            tipFr: 'Écoute la lettre pour comparer, ou active le mode En ligne pour l’évaluation Gemini.',
            source: 'local',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      // 4. Offline check
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      if (!isOnline) {
        emitVocalDiag('warn', 'Évaluation impossible : appareil hors connexion', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: rawMimeType,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: 'none',
          resultStatus: 'uncertain',
          errorKind: 'offline',
          errorCode: 'OFFLINE',
        });
        applyEvaluationResult(
          {
            status: 'uncertain',
            heardSummary: 'Aucune connexion Internet détectée.',
            tipFr: 'Connecte l’appareil pour l’évaluation en ligne ou entraîne-toi en mode Local.',
            source: 'local',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      // 5. Audio buffer / MIME format compatibility check
      if (!recordedBlob || blobSizeBytes <= 200) {
        if (capturedTranscript) {
          const localStatus = evaluateTranscriptLocally(capturedTranscript, targetLetter);
          emitVocalDiag('info', 'Évaluation via transcription navigateur (blob vide)', {
            letterId: targetLetter.id,
            micPermission: 'granted',
            mimeType: rawMimeType,
            durationMs: meta.durationMs,
            sizeBytes: blobSizeBytes,
            evalService: 'browser-speech',
            resultStatus: localStatus,
            errorKind: 'none',
          });
          applyEvaluationResult(
            {
              status: localStatus,
              heardSummary:
                localStatus === 'correct'
                  ? `Bravo ! Tu as bien prononcé « ${targetLetter.nameFr} ».`
                  : localStatus === 'incorrect'
                  ? 'Ce son ressemble à une autre lettre.'
                  : 'Je n’ai pas bien reconnu la lettre.',
              tipFr: localStatus === 'correct' ? '' : 'Écoute la lettre puis recommence.',
              source: 'local',
            },
            targetLetter,
            attemptSeq
          );
          return;
        }

        emitVocalDiag('warn', 'Enregistrement audio vide ou trop court', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: rawMimeType,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: 'none',
          resultStatus: 'error',
          errorKind: 'recording-error',
          errorCode: 'EMPTY_AUDIO_BLOB',
        });
        applyEvaluationResult(
          {
            status: 'uncertain',
            heardSummary: 'L’enregistrement audio n’a pas pu être capturé correctement.',
            tipFr: 'Aucune erreur comptée ! Réessaie en parlant bien près du micro.',
            source: 'local',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      const normalizedMime = normalizeGeminiAudioMimeType(recordedBlob.type || 'audio/wav');
      if (!normalizedMime) {
        emitVocalDiag('warn', 'Format audio incompatible pour l’évaluation Gemini', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: rawMimeType,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: isFirebaseAiConfigured() ? 'firebase-ai' : 'backend-api',
          resultStatus: 'error',
          errorKind: 'format-incompatible',
          errorCode: 'UNSUPPORTED_AUDIO_MIME',
        });
        applyEvaluationResult(
          {
            status: 'uncertain',
            heardSummary: 'Format audio incompatible sur cet appareil.',
            tipFr: 'Aucune erreur comptée ! Écoute la lettre pour t’entraîner.',
            source: 'local',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      const audioBase64 = await blobToBase64(recordedBlob);
      if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;

      const controller = new AbortController();
      evalAbortRef.current = controller;

      // 6A. Firebase AI Logic path (standalone Android APK & Firebase-configured Web builds)
      if (isFirebaseAiConfigured()) {
        const vocalStatus = getGeminiVocalServiceStatus();
        const modelName = getVocalEvaluationModelName();

        if (vocalStatus.status === 'daily-quota' || vocalStatus.status === 'cooldown') {
          const isDaily = vocalStatus.status === 'daily-quota';
          emitVocalDiag('warn', 'Appel Gemini ignoré : quota vocal en pause', {
            letterId: targetLetter.id,
            micPermission: 'granted',
            mimeType: normalizedMime,
            durationMs: meta.durationMs,
            sizeBytes: blobSizeBytes,
            evalService: 'firebase-ai',
            model: modelName,
            resultStatus: 'uncertain',
            errorKind: isDaily ? 'quota-daily' : 'quota-rate',
            errorCode: isDaily ? 'VOCAL_DAILY_QUOTA_CIRCUIT' : 'VOCAL_COOLDOWN_CIRCUIT',
            quotaState: isDaily ? 'daily-quota' : 'cooldown',
          });
          applyEvaluationResult(
            {
              status: 'uncertain',
              heardSummary: isDaily
                ? 'Quota journalier Gemini atteint pour le Test Vocal.'
                : 'Quota temporaire Gemini atteint pour le Test Vocal.',
              tipFr: 'Aucune erreur comptée ! Réessaie un peu plus tard ou entraîne-toi en mode Local.',
              source: 'local',
            },
            targetLetter,
            attemptSeq
          );
          return;
        }

        try {
          const result = await evaluatePronunciationViaFirebaseAi({
            audioBase64,
            mimeType: normalizedMime,
            letter: targetLetter.letter,
            arabicName: targetLetter.arabicName,
            nameFr: targetLetter.nameFr,
            phonetic: targetLetter.phonetic,
            signal: controller.signal,
            timeoutMs: 15_000,
          });

          emitVocalDiag('info', 'Évaluation vocale Gemini réussie via Firebase AI Logic', {
            letterId: targetLetter.id,
            micPermission: 'granted',
            mimeType: normalizedMime,
            durationMs: meta.durationMs,
            sizeBytes: blobSizeBytes,
            evalService: 'firebase-ai',
            model: result.modelUsed,
            resultStatus: result.status,
            errorKind: 'none',
            quotaState: 'available',
          });

          applyEvaluationResult(
            {
              status: result.status,
              heardSummary: result.heardSummary,
              tipFr: result.tipFr,
              source: 'server',
            },
            targetLetter,
            attemptSeq
          );
          return;
        } catch (err) {
          if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;

          if (err instanceof FirebaseVocalEvaluationError) {
            if (err.kind === 'aborted') return;

            if (err.kind === 'quota-daily' || err.kind === 'quota-rate') {
              emitVocalDiag('warn', 'Quota Gemini dépassé pour le Test Vocal (Firebase AI)', {
                letterId: targetLetter.id,
                micPermission: 'granted',
                mimeType: normalizedMime,
                durationMs: meta.durationMs,
                sizeBytes: blobSizeBytes,
                evalService: 'firebase-ai',
                model: err.modelUsed,
                resultStatus: 'uncertain',
                errorKind: err.kind,
                errorCode: err.errorCode,
                quotaState: err.quotaState,
              });
              applyEvaluationResult(
                {
                  status: 'uncertain',
                  heardSummary:
                    err.kind === 'quota-daily'
                      ? 'Quota journalier Gemini dépassé pour le Test Vocal.'
                      : 'Limite temporaire Gemini atteinte pour le Test Vocal.',
                  tipFr:
                    'Aucune erreur comptée ! Réessaie plus tard ou entraîne-toi en mode Local.',
                  source: 'local',
                },
                targetLetter,
                attemptSeq
              );
              return;
            }

            if (err.kind === 'format-incompatible') {
              emitVocalDiag('warn', 'Format audio rejeté par Gemini (Firebase AI)', {
                letterId: targetLetter.id,
                micPermission: 'granted',
                mimeType: normalizedMime,
                durationMs: meta.durationMs,
                sizeBytes: blobSizeBytes,
                evalService: 'firebase-ai',
                model: err.modelUsed,
                resultStatus: 'error',
                errorKind: 'format-incompatible',
                errorCode: err.errorCode,
                quotaState: err.quotaState,
              });
              applyEvaluationResult(
                {
                  status: 'uncertain',
                  heardSummary: 'Format audio incompatible avec le service Gemini.',
                  tipFr: 'Aucune erreur comptée ! Réessaie ou écoute la lettre.',
                  source: 'local',
                },
                targetLetter,
                attemptSeq
              );
              return;
            }

            emitVocalDiag('warn', 'Service Gemini inaccessible via Firebase AI Logic', {
              letterId: targetLetter.id,
              micPermission: 'granted',
              mimeType: normalizedMime,
              durationMs: meta.durationMs,
              sizeBytes: blobSizeBytes,
              evalService: 'firebase-ai',
              model: err.modelUsed,
              resultStatus: 'error',
              errorKind: 'service-unavailable',
              errorCode: err.errorCode,
              quotaState: err.quotaState,
            });
          } else {
            emitVocalDiag('warn', 'Erreur inattendue Firebase AI Logic (Test Vocal)', {
              letterId: targetLetter.id,
              micPermission: 'granted',
              mimeType: normalizedMime,
              durationMs: meta.durationMs,
              sizeBytes: blobSizeBytes,
              evalService: 'firebase-ai',
              model: modelName,
              resultStatus: 'error',
              errorKind: 'service-unavailable',
              errorCode: 'FIREBASE_UNKNOWN',
              quotaState: 'available',
            });
          }

          // Optional browser speech fallback only if available and not a quota block
          if (capturedTranscript) {
            const localStatus = evaluateTranscriptLocally(capturedTranscript, targetLetter);
            emitVocalDiag('info', 'Repli sur transcription navigateur après indisponibilité Gemini', {
              letterId: targetLetter.id,
              micPermission: 'granted',
              mimeType: normalizedMime,
              durationMs: meta.durationMs,
              sizeBytes: blobSizeBytes,
              evalService: 'browser-speech',
              resultStatus: localStatus,
              errorKind: 'none',
            });
            applyEvaluationResult(
              {
                status: localStatus,
                heardSummary:
                  localStatus === 'correct'
                    ? `Bravo ! Tu as bien prononcé « ${targetLetter.nameFr} ».`
                    : localStatus === 'incorrect'
                    ? 'Ce son ressemble à une autre lettre.'
                    : 'Je n’ai pas bien reconnu la lettre.',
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
              heardSummary: 'Service Gemini momentanément inaccessible.',
              tipFr: 'Aucune erreur comptée ! Réessaie dans un instant.',
              source: 'local',
            },
            targetLetter,
            attemptSeq
          );
          return;
        } finally {
          if (evalAbortRef.current === controller) {
            evalAbortRef.current = null;
          }
        }
      }

      // 6B. PC / Backend Express API path (`/api/evaluate-pronunciation`)
      if (Date.now() < backendQuotaCooldownUntilRef.current) {
        emitVocalDiag('warn', 'Appel backend ignoré : quota vocal en pause temporaire', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: normalizedMime,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: 'backend-api',
          resultStatus: 'uncertain',
          errorKind: 'quota-rate',
          errorCode: 'BACKEND_QUOTA_COOLDOWN',
          quotaState: 'cooldown',
        });
        applyEvaluationResult(
          {
            status: 'uncertain',
            heardSummary: 'Quota Gemini temporairement dépassé pour le Test Vocal.',
            tipFr: 'Aucune erreur comptée ! Réessaie dans quelques secondes.',
            source: 'local',
          },
          targetLetter,
          attemptSeq
        );
        return;
      }

      const timeoutId = window.setTimeout(() => controller.abort(), 14_000);
      try {
        const res = await fetch(resolveLiveApiUrl('/api/evaluate-pronunciation'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: normalizedMime,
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
            modelUsed?: string;
          };
          const normalizedStatus =
            data.status === 'correct' ||
            data.status === 'incorrect' ||
            data.status === 'uncertain'
              ? data.status
              : 'uncertain';

          emitVocalDiag('info', 'Évaluation vocale réussie via backend Alif', {
            letterId: targetLetter.id,
            micPermission: 'granted',
            mimeType: normalizedMime,
            durationMs: meta.durationMs,
            sizeBytes: blobSizeBytes,
            evalService: 'backend-api',
            model: data.modelUsed || 'gemini-4-hydrogen',
            resultStatus: normalizedStatus,
            errorKind: 'none',
            quotaState: 'available',
          });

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

        if (res.status === 429) {
          backendQuotaCooldownUntilRef.current = Date.now() + BACKEND_RATE_LIMIT_COOLDOWN_MS;
          emitVocalDiag('warn', 'Quota Gemini dépassé (backend HTTP 429)', {
            letterId: targetLetter.id,
            micPermission: 'granted',
            mimeType: normalizedMime,
            durationMs: meta.durationMs,
            sizeBytes: blobSizeBytes,
            evalService: 'backend-api',
            resultStatus: 'uncertain',
            errorKind: 'quota-rate',
            errorCode: 'HTTP_429',
            quotaState: 'rate-limit',
          });
          applyEvaluationResult(
            {
              status: 'uncertain',
              heardSummary: 'Quota Gemini temporairement dépassé pour le Test Vocal.',
              tipFr: 'Aucune erreur comptée ! Réessaie dans quelques instants.',
              source: 'local',
            },
            targetLetter,
            attemptSeq
          );
          return;
        }

        if (res.status === 400) {
          emitVocalDiag('warn', 'Format audio ou payload rejeté (backend HTTP 400)', {
            letterId: targetLetter.id,
            micPermission: 'granted',
            mimeType: normalizedMime,
            durationMs: meta.durationMs,
            sizeBytes: blobSizeBytes,
            evalService: 'backend-api',
            resultStatus: 'error',
            errorKind: 'format-incompatible',
            errorCode: 'HTTP_400',
            quotaState: 'available',
          });
          applyEvaluationResult(
            {
              status: 'uncertain',
              heardSummary: 'Format audio incompatible avec le service d’évaluation.',
              tipFr: 'Aucune erreur comptée ! Réessaie ou écoute la lettre.',
              source: 'local',
            },
            targetLetter,
            attemptSeq
          );
          return;
        }

        emitVocalDiag('warn', 'Service Gemini backend inaccessible', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: normalizedMime,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: 'backend-api',
          resultStatus: 'error',
          errorKind: 'service-unavailable',
          errorCode: `HTTP_${res.status}`,
          quotaState: 'available',
        });
      } catch (err) {
        if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;
        const isAbort = err instanceof DOMException && err.name === 'AbortError';
        emitVocalDiag('warn', 'Erreur réseau vers le backend d’évaluation vocale', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: normalizedMime,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: 'backend-api',
          resultStatus: 'error',
          errorKind: 'service-unavailable',
          errorCode: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR',
          quotaState: 'available',
        });
      } finally {
        window.clearTimeout(timeoutId);
        if (evalAbortRef.current === controller) {
          evalAbortRef.current = null;
        }
      }

      if (capturedTranscript) {
        const localStatus = evaluateTranscriptLocally(capturedTranscript, targetLetter);
        emitVocalDiag('info', 'Repli sur transcription navigateur après erreur backend', {
          letterId: targetLetter.id,
          micPermission: 'granted',
          mimeType: normalizedMime,
          durationMs: meta.durationMs,
          sizeBytes: blobSizeBytes,
          evalService: 'browser-speech',
          resultStatus: localStatus,
          errorKind: 'none',
        });
        applyEvaluationResult(
          {
            status: localStatus,
            heardSummary:
              localStatus === 'correct'
                ? `Bravo ! Tu as bien prononcé « ${targetLetter.nameFr} ».`
                : localStatus === 'incorrect'
                ? 'Ce son ressemble à une autre lettre.'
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
          heardSummary: 'Service Gemini inaccessible pour le moment.',
          tipFr: 'Aucune erreur comptée ! Réessaie ou vérifie la configuration en ligne.',
          source: 'local',
        },
        targetLetter,
        attemptSeq
      );
    },
    [applyEvaluationResult, emitVocalDiag]
  );

  const stopRecordingAndAnalyze = useCallback(() => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;

    const targetLetter = activeLetterRef.current;
    const attemptSeq = attemptSeqRef.current;
    const sampleRate = audioCtxRef.current?.sampleRate || 16000;
    const activeRecorder = mediaRecorderRef.current;
    const durationMs =
      recordingStartedAtRef.current > 0
        ? Math.max(0, Math.round(nowMs() - recordingStartedAtRef.current))
        : 0;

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

    const buildPreferredBlob = (recorderMime?: string): Blob | null => {
      const normalizedRecorderMime = normalizeGeminiAudioMimeType(recorderMime);
      if (recorderChunksRef.current.length > 0 && normalizedRecorderMime) {
        return new Blob(recorderChunksRef.current, { type: normalizedRecorderMime });
      }
      if (pcmChunksRef.current.length > 0) {
        return encodePcm16ToWavBlob(pcmChunksRef.current, sampleRate);
      }
      if (recorderChunksRef.current.length > 0) {
        return new Blob(recorderChunksRef.current, {
          type: recorderMime || 'application/octet-stream',
        });
      }
      return null;
    };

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
        if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;
        const blob = buildPreferredBlob(mimeType);
        const recErr = recordingErrorRef.current;
        cleanupRecordingResources();
        void finalizeAndEvaluate(blob, targetLetter, attemptSeq, {
          durationMs,
          recordingError: recErr,
        });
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

    const wavBlob = buildPreferredBlob(undefined);
    const recErr = recordingErrorRef.current;
    cleanupRecordingResources();
    void finalizeAndEvaluate(wavBlob, targetLetter, attemptSeq, {
      durationMs,
      recordingError: recErr,
    });
  }, [cleanupRecordingResources, finalizeAndEvaluate]);

  const startRecording = useCallback(async () => {
    if (isOnlineMode && !voiceConsentGranted) return;
    if (awaitingMicRef.current || phase === 'listening' || phase === 'analyzing') return;

    stopSpeech();
    const attemptSeq = ++attemptSeqRef.current;
    setMicNotice(null);
    setEvaluation(null);
    recorderChunksRef.current = [];
    pcmChunksRef.current = [];
    transcriptRef.current = '';
    peakRmsRef.current = 0;
    activeVoiceFramesRef.current = 0;
    recordingErrorRef.current = null;
    recordingStartedAtRef.current = 0;
    isStoppingRef.current = false;

    if (!isMicrophoneApiAvailable()) {
      setMicNotice('Le microphone n’est pas pris en charge sur cet appareil ou ce navigateur.');
      emitVocalDiag('warn', 'API microphone indisponible', {
        micAvailable: false,
        micPermission: 'unsupported',
        evalService: 'none',
        resultStatus: 'error',
        errorKind: 'mic-access',
        errorCode: 'MEDIA_DEVICES_UNSUPPORTED',
      });
      return;
    }

    let stream: MediaStream;
    awaitingMicRef.current = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia(VOCAL_MIC_CONSTRAINTS);
    } catch (err) {
      if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) return;
      const errName = err instanceof Error ? err.name : 'UnknownError';
      let permissionDiag: MicPermissionDiag = 'error';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        permissionDiag = 'denied';
        setMicNotice('Autorisation du microphone refusée. Active le micro dans les réglages.');
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        permissionDiag = 'not-found';
        setMicNotice('Aucun microphone détecté sur cet appareil.');
      } else {
        setMicNotice('Impossible d’ouvrir le microphone pour le moment.');
      }
      emitVocalDiag('warn', 'Échec d’accès au microphone', {
        micAvailable: true,
        micPermission: permissionDiag,
        evalService: 'none',
        resultStatus: 'error',
        errorKind: 'mic-access',
        errorCode: errName,
      });
      return;
    } finally {
      awaitingMicRef.current = false;
    }

    if (!mountedRef.current || attemptSeq !== attemptSeqRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    streamRef.current = stream;
    recordingStartedAtRef.current = nowMs();
    setPhase('listening');

    const AudioCtxCtor = getVocalAudioContextConstructor();

    let usePcmFallback = typeof MediaRecorder === 'undefined';
    let chosenRecorderMime = 'audio/wav';

    if (AudioCtxCtor) {
      try {
        const ctx = new AudioCtxCtor();
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        if (!mountedRef.current || attemptSeq !== attemptSeqRef.current || audioCtxRef.current !== ctx || isStoppingRef.current) return;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);

        const timeData = new Uint8Array(analyser.fftSize);
        const freqData = new Uint8Array(analyser.frequencyBinCount);

        const updateMeter = () => {
          if (!mountedRef.current || !audioCtxRef.current) return;
          const rms = getVocalRms(analyser, timeData);
          if (rms > peakRmsRef.current) peakRmsRef.current = rms;
          if (rms > VOCAL_ACTIVE_FRAME_RMS) activeVoiceFramesRef.current += 1;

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
        // Ignore meter setup failures; MediaRecorder can still capture audio
      }
    }

    if (!usePcmFallback) {
      try {
        const preferredTypes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/ogg;codecs=opus',
          'audio/mp4',
        ];
        const chosenMime = preferredTypes.find(
          (t) =>
            typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t)
        );
        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);

        chosenRecorderMime = recorder.mimeType || chosenMime || 'audio/webm';

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recorderChunksRef.current.push(ev.data);
          }
        };
        recorder.onerror = () => {
          recordingErrorRef.current = 'MEDIA_RECORDER_ERROR';
        };
        recorder.start(250);
        mediaRecorderRef.current = recorder;
      } catch {
        usePcmFallback = true;
        mediaRecorderRef.current = null;
        chosenRecorderMime = 'audio/wav';
      }
    }

    emitVocalDiag('info', 'Enregistrement micro démarré', {
      micAvailable: true,
      micPermission: 'granted',
      mimeType: chosenRecorderMime,
      evalService: !isOnlineMode
        ? 'local-only'
        : isFirebaseAiConfigured()
        ? 'firebase-ai'
        : 'backend-api',
      model: !isOnlineMode
        ? 'none'
        : isFirebaseAiConfigured()
        ? getVocalEvaluationModelName()
        : 'backend-gemini',
    });

    // Optional browser speech recognition ONLY in Online mode with explicit parental consent
    if (isOnlineMode && voiceConsentGranted) {
      const recognition = createOptionalArabicSpeechRecognition(speechRecognitionLocale);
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
    }

    stopTimeoutRef.current = window.setTimeout(() => {
      stopRecordingAndAnalyze();
    }, LETTER_RECORDING_MS);
  }, [
    emitVocalDiag,
    isOnlineMode,
    phase,
    speechRecognitionLocale,
    stopRecordingAndAnalyze,
    voiceConsentGranted,
  ]);

  const handleMicToggle = () => {
    if (!micApiAvailable || (isOnlineMode && !voiceConsentGranted)) return;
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

  useEffect(() => {
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    attemptSeqRef.current += 1;
    vocalRunIdRef.current += 1;
    cleanupRecordingResources();
    stopSpeech();
    setSelectedIndex(0);
    setCorrectCount(0);
    setAttemptsCount(0);
    sessionSolvedIdsRef.current.clear();
    setSessionSolvedIds([]);
    setPhase('idle');
    setEvaluation(null);
    setMicNotice(null);
  }, [cleanupRecordingResources, config.configSignature]);

  const handleStepLetter = (delta: number) => {
    const nextIdx = (safeSelectedIndex + delta + letters.length) % letters.length;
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
    vocalRunIdRef.current += 1;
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

  const requiresParentalConsent = isOnlineMode && !voiceConsentGranted;
  const micDisabled = !micApiAvailable || requiresParentalConsent || phase === 'analyzing';

  const solvedInCurriculumCount = sessionSolvedIds.filter((id) =>
    letters.some((l) => l.id === id)
  ).length;

  useReportPedagogicalExercise({
    resourceId: activeLetter.id, contentType: 'letter',
    instructionAudioBlocked: phase === 'listening' || phase === 'analyzing',
    microphoneActive: phase === 'listening' && Boolean(streamRef.current?.active),
    outcome: evaluation?.status === 'uncertain' && evaluation.source === 'local'
      ? 'not-evaluated' : evaluation?.status,
  });

  if (isInstanceUnavailable) {
    const errorMessage =
      instanceResolution && !instanceResolution.ok
        ? instanceResolution.message
        : `L'instance « ${activityId} » est désactivée ou indisponible dans ce programme.`;
    return (
      <ActivityStage
        title="Activité indisponible"
        subtitle={errorMessage}
        onBack={onBack}
      >
        <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-6 flex flex-col items-center justify-center text-center gap-3">
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">
            Ce studio vocal n’est pas disponible actuellement.
          </p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{errorMessage}</p>
        </div>
      </ActivityStage>
    );
  }

  const baseSubtitle = `Lettre ${safeSelectedIndex + 1}/${letters.length} · ${correctCount} ✓ / ${attemptsCount} essais`;
  const stageSubtitle = config.descriptionFr
    ? `${config.descriptionFr} · ${baseSubtitle}`
    : baseSubtitle;

  return (
    <ActivityStage
      title={config.labelFr}
      subtitle={stageSubtitle}
      onBack={onBack}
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
            aria-haspopup="dialog"
            aria-expanded={isDrawerOpen}
            className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LayoutGrid className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span>
              Choisir ({safeSelectedIndex + 1}/{letters.length})
            </span>
            <span
              className={`${fontClass} text-base leading-none text-[#B45309]`}
              dir={readingDir}
            >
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
            <span>
              {safeSelectedIndex + 1} / {letters.length}
            </span>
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
                className={`${fontClass} text-7xl sm:text-8xl font-bold text-[#0F172A] leading-none`}
                dir={readingDir}
              >
                {activeLetter.letter}
              </span>
            </button>

            <div className="flex flex-col items-center sm:items-start gap-1.5">
              <div className="flex items-center gap-2.5">
                <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
                  {activeLetter.nameFr}
                </h2>
                <span className={`${fontClass} text-2xl font-bold text-[#0284C7]`} dir={readingDir}>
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
                <button
                  type="button"
                  onClick={handleRestartTest}
                  className="min-h-[46px] px-3.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EEF2F6] border border-[#CBD5E1] text-[#334155] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>Recommencer</span>
                </button>
              </div>
            </div>
          </div>

          {!micApiAvailable && (
            <div
              role="alert"
              className="w-full bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3.5 flex items-start gap-2.5 text-left text-xs sm:text-sm text-[#92400E]"
            >
              <MicOff className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
              <p>
                Le microphone n’est pas pris en charge sur cet appareil ou ce navigateur. Tu peux
                toujours choisir chaque lettre et écouter sa prononciation de référence.
              </p>
            </div>
          )}

          {micApiAvailable && !isOnlineMode && phase === 'idle' && !micNotice && (
            <div
              role="status"
              aria-live="polite"
              className="w-full bg-[#F0F9FF] border border-[#BAE6FD] rounded-2xl p-3 flex items-start gap-2.5 text-left text-xs sm:text-sm text-[#0C4A6E]"
            >
              <Info className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
              <p>
                <strong className="font-bold text-[#0F172A]">Mode Local :</strong> aucun
                enregistrement vocal n’est transmis en ligne. Tu peux écouter les lettres et
                t’entraîner au micro localement, ou{' '}
                <button
                  type="button"
                  onClick={() => setAudioMode('gemini-live')}
                  className="font-bold text-[#0369A1] underline hover:text-[#075985]"
                >
                  passer en mode En ligne
                </button>{' '}
                pour activer l’évaluation Gemini.
              </p>
            </div>
          )}

          {micApiAvailable && requiresParentalConsent && (
            <div
              role="region"
              aria-label="Autorisation d’analyse vocale en ligne"
              className="w-full bg-[#F0F9FF] border border-[#BAE6FD] rounded-2xl p-3.5 flex flex-col gap-2.5 text-left text-xs sm:text-sm text-[#0C4A6E]"
            >
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
                <p>
                  <strong className="font-bold text-[#0F172A]">
                    Autorisation parentale requise (mode En ligne) :
                  </strong>{' '}
                  le Test Vocal transmet temporairement la voix au service Gemini (via Firebase AI
                  Logic ou le serveur Alif) pour évaluer la prononciation. Aucun enregistrement
                  n’est conservé dans l’application.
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

          {micNotice && (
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
              !micApiAvailable || requiresParentalConsent
                ? 'bg-[#CBD5E1] text-[#64748B] cursor-not-allowed'
                : phase === 'listening'
                ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white ring-4 ring-[#FECACA]'
                : phase === 'analyzing'
                ? 'bg-[#64748B] text-white cursor-wait'
                : 'bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-sm'
            }`}
          >
            {!micApiAvailable ? (
              <>
                <MicOff className="w-5 h-5 shrink-0" />
                <span>Micro non pris en charge</span>
              </>
            ) : requiresParentalConsent ? (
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

          {micApiAvailable && isOnlineMode && voiceConsentGranted && phase === 'idle' && !micNotice && (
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
          {phase === 'listening' && (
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
          {phase === 'result' && evaluation && (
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
                  <PedagogicalFeedback kind={evaluation.status === 'correct' ? 'success' : 'encouragement'} essential
                    text={evaluation.status === 'correct'
                      ? `Bravo ! « ${activeLetter.nameFr} » (+1 point)`
                      : evaluation.status === 'incorrect'
                      ? `Essaie encore ! Ce n’était pas « ${activeLetter.nameFr} »`
                      : 'On recommence ? (aucune erreur comptée)'} />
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

      <SlidingPanel
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={`Choisir une lettre (${letters.length})`}
        subtitle={`${solvedInCurriculumCount}/${letters.length} réussies`}
        placement="bottom-md-right"
        widthClass="md:w-[400px]"
      >
        <LetterPickerGrid
          letters={letters}
          selectedId={activeLetter.id}
          completedIds={sessionSolvedIds}
          onSelect={(_, idx) => handleSelectLetter(idx, true)}
        />
      </SlidingPanel>
    </ActivityStage>
  );
};
