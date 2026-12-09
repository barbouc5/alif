import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Info,
  LayoutGrid,
  Mic,
  MicOff,
  RefreshCw,
  RotateCcw,
  Settings,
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
  attachNativeSpeechListeners,
  cancelNativeSpeechListening,
  checkNativeSpeechCapability,
  downloadNativeArabicSpeechModel,
  NativeSpeechCapability,
  NativeSpeechCapabilityStatus,
  NativeSpeechErrorCode,
  openNativeSpeechSettings,
  startNativeSpeechListening,
  stopNativeSpeechListening,
} from '../utils/nativeSpeechBridge';
import {
  evaluateCandidatesLocally,
  logAlifVocal,
  PronunciationEvaluationResult,
  VocalRejectionReason,
} from '../utils/vocalPronunciation';
import { ActivityStage } from './ui/ActivityStage';
import { EdgePullHandle } from './ui/EdgePullHandle';
import { LetterPickerGrid } from './ui/LetterPickerGrid';
import { SlidingPanel } from './ui/SlidingPanel';

type VocalPhase = 'idle' | 'listening' | 'analyzing' | 'result';

const MAX_LISTENING_MS = 4500;
const INITIAL_BARS = [0.18, 0.28, 0.42, 0.55, 0.42, 0.28, 0.18];
const BAR_WEIGHTS = [0.55, 0.78, 0.94, 1.0, 0.94, 0.78, 0.55];

function mapRmsDbToBars(rmsdB: number): number[] {
  // Android SpeechRecognizer onRmsChanged typically ranges from ~ -2 dB (silence) to +10 dB (loud voice).
  const normalized = Math.min(1, Math.max(0, (rmsdB + 2) / 12));
  return BAR_WEIGHTS.map((weight, idx) => {
    const jitter = idx % 2 === 0 ? 0.04 : -0.02;
    return Math.min(1, Math.max(0.16, 0.18 + normalized * 0.82 * weight + jitter * normalized));
  });
}

export const TestVocalView: React.FC = () => {
  const { progress, awardStars, markLetterMastered } = useProgress();

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [phase, setPhase] = useState<VocalPhase>('idle');
  const [evaluation, setEvaluation] = useState<PronunciationEvaluationResult | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [audioBars, setAudioBars] = useState<number[]>(INITIAL_BARS);

  const [capability, setCapability] = useState<NativeSpeechCapability | null>(null);
  const [isCheckingCapability, setIsCheckingCapability] = useState(true);
  const [isDownloadingModel, setIsDownloadingModel] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [downloadPercent, setDownloadPercent] = useState<number | null>(null);
  const [justBecameReady, setJustBecameReady] = useState(false);

  const [correctCount, setCorrectCount] = useState(0);
  const [attemptsCount, setAttemptsCount] = useState(0);
  const [sessionSolvedIds, setSessionSolvedIds] = useState<string[]>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const activeLetter: ArabicLetter = ARABIC_LETTERS[selectedIndex] || ARABIC_LETTERS[0];

  const mountedRef = useRef<boolean>(true);
  const activeLetterRef = useRef<ArabicLetter>(activeLetter);
  const capabilityRef = useRef<NativeSpeechCapability | null>(null);
  const phaseRef = useRef<VocalPhase>('idle');
  const sessionSeqRef = useRef<number>(0);
  const activeListeningSessionRef = useRef<number | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const downloadPollTimerRef = useRef<number | null>(null);
  const downloadPollAttemptsRef = useRef<number>(0);
  const sessionStartedAtRef = useRef<number | null>(null);
  const peakRmsDbRef = useRef<number | null>(null);
  const rmsSamplesRef = useRef<number>(0);
  const speechDetectedRef = useRef<boolean>(false);
  const sessionSolvedIdsRef = useRef<Set<string>>(new Set());
  const wasNotReadyRef = useRef<boolean>(false);

  useEffect(() => {
    activeLetterRef.current = activeLetter;
  }, [activeLetter]);

  useEffect(() => {
    capabilityRef.current = capability;
  }, [capability]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    void preloadArabicSpeech(activeLetter.arabicName, 'letter');
  }, [activeLetter.arabicName]);

  const clearStopTimer = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
  }, []);

  const invalidateActiveSession = useCallback(() => {
    clearStopTimer();
    sessionSeqRef.current += 1;
    activeListeningSessionRef.current = null;
    setAudioBars(INITIAL_BARS);
    void cancelNativeSpeechListening();
  }, [clearStopTimer]);

  const clearDownloadPollTimer = useCallback(() => {
    if (downloadPollTimerRef.current !== null) {
      window.clearInterval(downloadPollTimerRef.current);
      downloadPollTimerRef.current = null;
    }
    downloadPollAttemptsRef.current = 0;
  }, []);

  const refreshCapability = useCallback(
    async (options?: { silent?: boolean; notifyIfReady?: boolean }) => {
      if (!options?.silent) {
        setIsCheckingCapability(true);
      }
      const prevStatus = capabilityRef.current?.status ?? null;
      const cap = await checkNativeSpeechCapability();
      if (!mountedRef.current) return cap;

      setCapability(cap);
      capabilityRef.current = cap;
      if (!options?.silent) {
        setIsCheckingCapability(false);
      }

      if (cap.status === 'ready') {
        clearDownloadPollTimer();
        setDownloadNotice(null);
        setDownloadPercent(null);
        setIsDownloadingModel(false);
        if (
          options?.notifyIfReady ||
          wasNotReadyRef.current ||
          (prevStatus !== null && prevStatus !== 'ready')
        ) {
          setJustBecameReady(true);
          wasNotReadyRef.current = false;
        }
      } else {
        wasNotReadyRef.current = true;
        setJustBecameReady(false);
      }

      const currentLetter = activeLetterRef.current;
      const capRejection = mapCapabilityStatusToRejection(cap.status);
      const micDisabledReason = getMicrophoneDisabledReason(cap);

      logAlifVocal({
        event: 'vocal_capability_check',
        attemptSeq: sessionSeqRef.current,
        expectedLetter: {
          id: currentLetter.id,
          letter: currentLetter.letter,
          arabicName: currentLetter.arabicName,
          nameFr: currentLetter.nameFr,
        },
        engine: cap.supported ? 'android_on_device_speech_recognizer' : 'none',
        androidVersion: cap.androidVersion,
        androidApiLevel: cap.apiLevel,
        onDeviceEngineAvailable: cap.onDeviceEngineAvailable,
        recognitionProvider: cap.recognitionProvider,
        locale: cap.locale,
        capabilityStatus: cap.status,
        microphoneDisabledReason: micDisabledReason,
        languages: {
          installedLocal: cap.installedLocalLanguages,
          supportedLocal: cap.supportedLocalLanguages,
          downloadableLocal: cap.downloadableLocalLanguages,
          installedArabic: cap.installedArabicLocales,
          supportedArabic: cap.supportedArabicLocales,
          pendingArabic: cap.pendingArabicLocales,
          downloadableArabic: cap.downloadableArabicLocales,
        },
        referenceAudio: {
          source: 'static_mp3_kore_playback_only',
          usedForComparison: false,
        },
        session: {
          durationMs: 0,
          peakRmsDb: null,
          rmsSamples: 0,
          speechDetected: false,
        },
        recognition: {
          candidateCount: 0,
          topConfidence: null,
          matchedRank: null,
          matchedConfidence: null,
          ambiguous: false,
          androidErrorCode: null,
        },
        outcome: {
          status: 'uncertain',
          rejectionReason: capRejection,
        },
        processingDurationMs: 0,
        privacy: {
          strictlyOnDevice: true,
          externalNetworkDependency: false,
          geminiQuotaDependency: false,
        },
      });

      return cap;
    },
    [clearDownloadPollTimer]
  );

  const startDownloadReadinessPolling = useCallback(() => {
    clearDownloadPollTimer();
    downloadPollAttemptsRef.current = 0;
    downloadPollTimerRef.current = window.setInterval(() => {
      if (!mountedRef.current) {
        clearDownloadPollTimer();
        return;
      }
      if (document.visibilityState !== 'visible') return;
      downloadPollAttemptsRef.current += 1;
      if (downloadPollAttemptsRef.current > 30) {
        clearDownloadPollTimer();
        return;
      }
      void refreshCapability({ silent: true, notifyIfReady: true }).then((nextCap) => {
        if (nextCap && nextCap.status === 'ready') {
          clearDownloadPollTimer();
        }
      });
    }, 4000);
  }, [clearDownloadPollTimer, refreshCapability]);

  const applyEvaluationResult = useCallback(
    (result: PronunciationEvaluationResult, targetLetter: ArabicLetter, sessionId: number) => {
      if (!mountedRef.current || sessionId !== sessionSeqRef.current) return;
      setEvaluation(result);
      setPhase('result');
      setAudioBars(INITIAL_BARS);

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
        if (result.source === 'system') {
          speakFrenchAudio('retry_vocal_uncertain', { enabled: progress.soundEnabled });
        }
      }
    },
    [awardStars, markLetterMastered, progress.soundEnabled]
  );

  // Initial capability detection + native event subscriptions + lifecycle cleanup
  useEffect(() => {
    mountedRef.current = true;
    void refreshCapability();

    const detachListeners = attachNativeSpeechListeners({
      onState: (ev) => {
        if (!mountedRef.current || ev.sessionId !== activeListeningSessionRef.current) return;
        if (ev.state === 'speech_started') {
          speechDetectedRef.current = true;
        } else if (ev.state === 'speech_ended') {
          clearStopTimer();
          setPhase('analyzing');
          setAudioBars(INITIAL_BARS);
        }
      },
      onRms: (ev) => {
        if (!mountedRef.current || ev.sessionId !== activeListeningSessionRef.current) return;
        if (phaseRef.current !== 'listening') return;
        rmsSamplesRef.current += 1;
        if (peakRmsDbRef.current === null || ev.rmsdB > peakRmsDbRef.current) {
          peakRmsDbRef.current = Number(ev.rmsdB.toFixed(2));
        }
        setAudioBars(mapRmsDbToBars(ev.rmsdB));
      },
      onResult: (ev) => {
        if (!mountedRef.current || ev.sessionId !== activeListeningSessionRef.current) return;
        clearStopTimer();
        activeListeningSessionRef.current = null;

        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const sessionDurationMs =
          sessionStartedAtRef.current !== null ? Math.max(0, Math.round(now - sessionStartedAtRef.current)) : 0;
        const evalStart = now;

        const targetLetter = activeLetterRef.current;
        const cap = capabilityRef.current;
        const outcome = evaluateCandidatesLocally(ev.transcripts || [], ev.confidences, targetLetter);

        const evalDurationMs = Math.max(
          0,
          Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - evalStart)
        );

        logAlifVocal({
          event: 'vocal_attempt_result',
          attemptSeq: ev.sessionId,
          expectedLetter: {
            id: targetLetter.id,
            letter: targetLetter.letter,
            arabicName: targetLetter.arabicName,
            nameFr: targetLetter.nameFr,
          },
          engine: 'android_on_device_speech_recognizer',
          androidVersion: cap?.androidVersion ?? null,
          androidApiLevel: cap?.apiLevel ?? null,
          onDeviceEngineAvailable: cap?.onDeviceEngineAvailable ?? true,
          recognitionProvider: cap?.recognitionProvider ?? null,
          locale: cap?.locale ?? 'ar-SA',
          capabilityStatus: cap?.status ?? 'ready',
          microphoneDisabledReason: 'none',
          referenceAudio: {
            source: 'static_mp3_kore_playback_only',
            usedForComparison: false,
          },
          session: {
            durationMs: sessionDurationMs,
            peakRmsDb: peakRmsDbRef.current,
            rmsSamples: rmsSamplesRef.current,
            speechDetected: speechDetectedRef.current || outcome.candidateCount > 0,
          },
          recognition: {
            candidateCount: outcome.candidateCount,
            topConfidence: outcome.topConfidence,
            matchedRank: outcome.matchedRank,
            matchedConfidence: outcome.matchedConfidence,
            ambiguous: outcome.ambiguous,
            androidErrorCode: null,
          },
          outcome: {
            status: outcome.status,
            rejectionReason: outcome.rejectionReason,
          },
          processingDurationMs: evalDurationMs,
          privacy: {
            strictlyOnDevice: true,
            externalNetworkDependency: false,
            geminiQuotaDependency: false,
          },
        });

        const result: PronunciationEvaluationResult =
          outcome.status === 'correct'
            ? {
                status: 'correct',
                heardSummary: `Bravo ! Tu as bien prononcé « ${targetLetter.nameFr} ».`,
                tipFr: 'Continue !',
                source: 'native-on-device',
              }
            : outcome.status === 'incorrect'
            ? {
                status: 'incorrect',
                heardSummary: 'Ce son ressemble à une autre lettre arabe.',
                tipFr: 'Écoute la lettre puis essaie à nouveau.',
                source: 'native-on-device',
              }
            : {
                status: 'uncertain',
                heardSummary: outcome.ambiguous
                  ? 'La prononciation était un peu hésitante.'
                  : 'Je n’ai pas bien reconnu la lettre.',
                tipFr: 'Rapproche-toi du micro et prononce clairement.',
                source: 'native-on-device',
              };

        applyEvaluationResult(result, targetLetter, ev.sessionId);
      },
      onError: (ev) => {
        if (!mountedRef.current || ev.sessionId !== activeListeningSessionRef.current) return;
        clearStopTimer();
        activeListeningSessionRef.current = null;
        setAudioBars(INITIAL_BARS);

        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const sessionDurationMs =
          sessionStartedAtRef.current !== null ? Math.max(0, Math.round(now - sessionStartedAtRef.current)) : 0;
        const targetLetter = activeLetterRef.current;
        const cap = capabilityRef.current;

        const mappedRejection = mapErrorToRejectionReason(ev.code);

        logAlifVocal({
          event:
            ev.code === 'no_speech' || ev.code === 'no_match'
              ? 'vocal_attempt_result'
              : 'vocal_technical_error',
          attemptSeq: ev.sessionId,
          expectedLetter: {
            id: targetLetter.id,
            letter: targetLetter.letter,
            arabicName: targetLetter.arabicName,
            nameFr: targetLetter.nameFr,
          },
          engine: 'android_on_device_speech_recognizer',
          androidVersion: cap?.androidVersion ?? null,
          androidApiLevel: cap?.apiLevel ?? null,
          onDeviceEngineAvailable: cap?.onDeviceEngineAvailable ?? true,
          recognitionProvider: cap?.recognitionProvider ?? null,
          locale: cap?.locale ?? 'ar-SA',
          capabilityStatus: cap?.status ?? 'unknown',
          microphoneDisabledReason:
            ev.code === 'permission_denied'
              ? 'permission_denied'
              : ev.code === 'language_unavailable'
              ? 'model_download_required'
              : ev.code === 'language_not_supported'
              ? 'language_unsupported'
              : cap
              ? getMicrophoneDisabledReason(cap)
              : 'unknown',
          referenceAudio: {
            source: 'static_mp3_kore_playback_only',
            usedForComparison: false,
          },
          session: {
            durationMs: sessionDurationMs,
            peakRmsDb: peakRmsDbRef.current,
            rmsSamples: rmsSamplesRef.current,
            speechDetected: speechDetectedRef.current,
          },
          recognition: {
            candidateCount: 0,
            topConfidence: null,
            matchedRank: null,
            matchedConfidence: null,
            ambiguous: false,
            androidErrorCode: typeof ev.androidErrorCode === 'number' ? ev.androidErrorCode : null,
          },
          outcome: {
            status: 'uncertain',
            rejectionReason: mappedRejection,
          },
          processingDurationMs: 0,
          privacy: {
            strictlyOnDevice: true,
            externalNetworkDependency: false,
            geminiQuotaDependency: false,
          },
        });

        // Distinct handling: technical/model/permission issues NEVER look like a wrong pronunciation
        if (ev.code === 'permission_denied') {
          setPhase('idle');
          setMicNotice('Autorisation du microphone refusée. Active le micro dans les réglages Android.');
          return;
        }

        if (ev.code === 'language_unavailable' || ev.code === 'language_not_supported') {
          setPhase('idle');
          const nextStatus: NativeSpeechCapabilityStatus =
            ev.code === 'language_unavailable'
              ? 'model_download_required'
              : 'language_unsupported';
          wasNotReadyRef.current = true;
          setJustBecameReady(false);
          setCapability((prev) =>
            prev
              ? {
                  ...prev,
                  status: nextStatus,
                  supported: false,
                  canDownloadModel:
                    nextStatus === 'model_download_required' && (prev.apiLevel ?? 0) >= 33,
                  canOpenSettings: true,
                }
              : prev
          );
          return;
        }

        if (ev.code === 'no_speech' || ev.code === 'timeout') {
          applyEvaluationResult(
            {
              status: 'uncertain',
              heardSummary: 'Aucun son clair détecté dans le micro.',
              tipFr: 'Rapproche-toi du micro et prononce bien fort.',
              source: 'system',
            },
            targetLetter,
            ev.sessionId
          );
          return;
        }

        if (ev.code === 'no_match') {
          applyEvaluationResult(
            {
              status: 'uncertain',
              heardSummary: 'Je n’ai pas réussi à reconnaître la lettre.',
              tipFr: 'Écoute la lettre puis prononce-la clairement.',
              source: 'native-on-device',
            },
            targetLetter,
            ev.sessionId
          );
          return;
        }

        setPhase('idle');
        setMicNotice(
          ev.code === 'recognizer_busy'
            ? 'Le moteur vocal est momentanément occupé. Patiente une seconde puis réessaie.'
            : 'Le moteur vocal local a rencontré une erreur technique. Aucune erreur n’est comptée.'
        );
      },
      onDownloadProgress: (ev) => {
        if (!mountedRef.current) return;
        if (typeof ev.percent === 'number' && ev.percent >= 0 && ev.percent <= 100) {
          setDownloadPercent(ev.percent);
          setCapability((prev) =>
            prev && prev.status !== 'ready' ? { ...prev, status: 'model_downloading' } : prev
          );
        }
      },
      onDownloadState: (ev) => {
        if (!mountedRef.current) return;
        if (ev.status === 'downloading') {
          setIsDownloadingModel(true);
          if (typeof ev.percent === 'number' && ev.percent >= 0 && ev.percent <= 100) {
            setDownloadPercent(ev.percent);
          }
          setCapability((prev) =>
            prev && prev.status !== 'ready' ? { ...prev, status: 'model_downloading' } : prev
          );
        } else if (ev.status === 'pending') {
          setIsDownloadingModel(false);
          setCapability((prev) =>
            prev && prev.status !== 'ready' ? { ...prev, status: 'model_download_pending' } : prev
          );
          startDownloadReadinessPolling();
        } else if (ev.status === 'completed') {
          setIsDownloadingModel(false);
          setDownloadPercent(100);
          void refreshCapability({ notifyIfReady: true });
        } else if (ev.status === 'failed') {
          setIsDownloadingModel(false);
          setCapability((prev) =>
            prev && prev.status !== 'ready' ? { ...prev, status: 'model_download_failed' } : prev
          );
        }
      },
    });

    const triggerReturnCheck = () => {
      const currentCap = capabilityRef.current;
      if (
        currentCap &&
        (currentCap.status === 'model_download_required' ||
          currentCap.status === 'model_downloading' ||
          currentCap.status === 'model_download_pending' ||
          currentCap.status === 'model_download_failed' ||
          currentCap.status === 'language_unsupported')
      ) {
        void refreshCapability({ notifyIfReady: true });
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (activeListeningSessionRef.current !== null) {
          invalidateActiveSession();
          if (mountedRef.current) {
            setPhase('idle');
          }
        }
      } else if (document.visibilityState === 'visible') {
        triggerReturnCheck();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', triggerReturnCheck);

    return () => {
      mountedRef.current = false;
      clearDownloadPollTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', triggerReturnCheck);
      detachListeners();
      invalidateActiveSession();
      stopSpeech();
    };
  }, [
    applyEvaluationResult,
    clearDownloadPollTimer,
    clearStopTimer,
    invalidateActiveSession,
    refreshCapability,
    startDownloadReadinessPolling,
  ]);

  const stopListening = useCallback(() => {
    const activeId = activeListeningSessionRef.current;
    if (activeId === null) return;
    clearStopTimer();
    setPhase('analyzing');
    setAudioBars(INITIAL_BARS);
    void stopNativeSpeechListening(activeId);
  }, [clearStopTimer]);

  const startListening = useCallback(async () => {
    if (phase === 'listening' || phase === 'analyzing') return;

    const currentCap = capabilityRef.current;
    if (!currentCap || !currentCap.supported || currentCap.status !== 'ready') {
      return;
    }

    stopSpeech();
    clearStopTimer();
    sessionSeqRef.current += 1;
    const sessionId = sessionSeqRef.current;

    setMicNotice(null);
    setJustBecameReady(false);
    setEvaluation(null);
    setAudioBars(INITIAL_BARS);
    peakRmsDbRef.current = null;
    rmsSamplesRef.current = 0;
    speechDetectedRef.current = false;
    sessionStartedAtRef.current =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    activeListeningSessionRef.current = sessionId;
    setPhase('listening');

    const startRes = await startNativeSpeechListening({
      sessionId,
      locale: currentCap.locale || 'ar-SA',
    });

    if (!mountedRef.current || activeListeningSessionRef.current !== sessionId) {
      return;
    }

    if (!startRes.started) {
      activeListeningSessionRef.current = null;
      setPhase('idle');
      setAudioBars(INITIAL_BARS);

      const errCode: NativeSpeechErrorCode = startRes.code || 'engine_error';
      const targetLetter = activeLetterRef.current;

      logAlifVocal({
        event: 'vocal_technical_error',
        attemptSeq: sessionId,
        expectedLetter: {
          id: targetLetter.id,
          letter: targetLetter.letter,
          arabicName: targetLetter.arabicName,
          nameFr: targetLetter.nameFr,
        },
        engine: 'android_on_device_speech_recognizer',
        androidVersion: currentCap.androidVersion,
        androidApiLevel: currentCap.apiLevel,
        onDeviceEngineAvailable: currentCap.onDeviceEngineAvailable,
        recognitionProvider: currentCap.recognitionProvider,
        locale: currentCap.locale,
        capabilityStatus: currentCap.status,
        microphoneDisabledReason: errCode === 'permission_denied' ? 'permission_denied' : getMicrophoneDisabledReason(currentCap),
        referenceAudio: {
          source: 'static_mp3_kore_playback_only',
          usedForComparison: false,
        },
        session: {
          durationMs: 0,
          peakRmsDb: null,
          rmsSamples: 0,
          speechDetected: false,
        },
        recognition: {
          candidateCount: 0,
          topConfidence: null,
          matchedRank: null,
          matchedConfidence: null,
          ambiguous: false,
          androidErrorCode: null,
        },
        outcome: {
          status: 'uncertain',
          rejectionReason: mapErrorToRejectionReason(errCode),
        },
        processingDurationMs: 0,
        privacy: {
          strictlyOnDevice: true,
          externalNetworkDependency: false,
          geminiQuotaDependency: false,
        },
      });

      if (errCode === 'permission_denied') {
        setMicNotice('Autorisation du microphone refusée. Active le micro dans les réglages Android.');
      } else if (errCode === 'engine_unavailable' || errCode === 'unsupported_android_version') {
        void refreshCapability();
      } else {
        setMicNotice('Impossible de démarrer le moteur vocal local pour le moment.');
      }
      return;
    }

    stopTimerRef.current = window.setTimeout(() => {
      if (activeListeningSessionRef.current === sessionId) {
        stopListening();
      }
    }, MAX_LISTENING_MS);
  }, [clearStopTimer, phase, refreshCapability, stopListening]);

  const logModelDownloadEvent = useCallback(
    (
      cap: NativeSpeechCapability | null,
      result: {
        triggered: boolean;
        status: string;
        locale: string | null;
        fallbackSettingsOpened: boolean;
        settingsTarget: string | null;
        androidErrorCode: number | null;
        detail: string | null;
      }
    ) => {
      const currentLetter = activeLetterRef.current;
      logAlifVocal({
        event: 'vocal_model_download',
        attemptSeq: sessionSeqRef.current,
        expectedLetter: {
          id: currentLetter.id,
          letter: currentLetter.letter,
          arabicName: currentLetter.arabicName,
          nameFr: currentLetter.nameFr,
        },
        engine: cap?.onDeviceEngineAvailable ? 'android_on_device_speech_recognizer' : 'none',
        androidVersion: cap?.androidVersion ?? null,
        androidApiLevel: cap?.apiLevel ?? null,
        onDeviceEngineAvailable: cap?.onDeviceEngineAvailable ?? false,
        recognitionProvider: cap?.recognitionProvider ?? null,
        locale: result.locale ?? cap?.locale ?? null,
        capabilityStatus: cap?.status ?? 'unknown',
        microphoneDisabledReason: cap ? getMicrophoneDisabledReason(cap) : 'unknown',
        languages: cap
          ? {
              installedLocal: cap.installedLocalLanguages,
              supportedLocal: cap.supportedLocalLanguages,
              downloadableLocal: cap.downloadableLocalLanguages,
              installedArabic: cap.installedArabicLocales,
              supportedArabic: cap.supportedArabicLocales,
              pendingArabic: cap.pendingArabicLocales,
              downloadableArabic: cap.downloadableArabicLocales,
            }
          : undefined,
        downloadResult: result,
        referenceAudio: {
          source: 'static_mp3_kore_playback_only',
          usedForComparison: false,
        },
        session: {
          durationMs: 0,
          peakRmsDb: null,
          rmsSamples: 0,
          speechDetected: false,
        },
        recognition: {
          candidateCount: 0,
          topConfidence: null,
          matchedRank: null,
          matchedConfidence: null,
          ambiguous: false,
          androidErrorCode: result.androidErrorCode,
        },
        outcome: {
          status: 'uncertain',
          rejectionReason:
            result.status === 'completed'
              ? 'none'
              : result.status === 'pending' || result.status === 'scheduled'
              ? 'model_download_pending'
              : result.status === 'downloading'
              ? 'model_download_required'
              : 'model_download_failed',
        },
        processingDurationMs: 0,
        privacy: {
          strictlyOnDevice: true,
          externalNetworkDependency: false,
          geminiQuotaDependency: false,
        },
      });
    },
    []
  );

  const handleOpenSpeechSettings = useCallback(async () => {
    const cap = capabilityRef.current;
    const settingsRes = await openNativeSpeechSettings();
    if (!mountedRef.current) return settingsRes;

    logModelDownloadEvent(cap, {
      triggered: false,
      status: settingsRes.opened ? 'settings_opened' : 'settings_unavailable',
      locale: cap?.locale ?? null,
      fallbackSettingsOpened: settingsRes.opened,
      settingsTarget: settingsRes.target,
      androidErrorCode: null,
      detail: 'manual_settings_open',
    });

    if (settingsRes.opened) {
      setDownloadNotice(
        'Installe la langue Arabe dans les réglages vocaux Android, puis reviens dans Alif.'
      );
    } else {
      setDownloadNotice(
        'Impossible d’ouvrir automatiquement les réglages vocaux. Ouvre les réglages Android puis Langues / Reconnaissance vocale hors ligne.'
      );
    }
    return settingsRes;
  }, [logModelDownloadEvent]);

  const handleDownloadModel = useCallback(async () => {
    if (isDownloadingModel) return;
    const currentCap = capabilityRef.current;
    const targetLocale =
      currentCap?.downloadableArabicLocales?.[0] ||
      currentCap?.supportedArabicLocales?.[0] ||
      currentCap?.locale ||
      'ar-SA';

    // If API 33+ direct download is not available on this device/provider, open official Android voice settings directly.
    const canTryDirectDownload = Boolean(
      currentCap &&
        currentCap.onDeviceEngineAvailable &&
        (currentCap.apiLevel ?? 0) >= 33 &&
        (currentCap.canDownloadModel ||
          currentCap.status === 'model_download_required' ||
          currentCap.status === 'model_download_failed')
    );

    if (!canTryDirectDownload) {
      await handleOpenSpeechSettings();
      return;
    }

    setIsDownloadingModel(true);
    setDownloadPercent(null);
    setDownloadNotice('Téléchargement en cours…');
    setCapability((prev) => (prev ? { ...prev, status: 'model_downloading' } : prev));

    const res = await downloadNativeArabicSpeechModel(targetLocale);
    if (!mountedRef.current) return;

    if (res.status === 'completed') {
      setIsDownloadingModel(false);
      setDownloadPercent(100);
      logModelDownloadEvent(currentCap, {
        triggered: true,
        status: 'completed',
        locale: res.locale ?? targetLocale,
        fallbackSettingsOpened: false,
        settingsTarget: null,
        androidErrorCode: null,
        detail: res.detail ?? null,
      });
      await refreshCapability({ notifyIfReady: true });
      return;
    }

    if (res.status === 'downloading') {
      setIsDownloadingModel(true);
      setDownloadNotice('Téléchargement en cours…');
      setCapability((prev) => (prev ? { ...prev, status: 'model_downloading' } : prev));
      logModelDownloadEvent(currentCap, {
        triggered: true,
        status: 'downloading',
        locale: res.locale ?? targetLocale,
        fallbackSettingsOpened: false,
        settingsTarget: null,
        androidErrorCode: res.androidErrorCode ?? null,
        detail: res.detail ?? null,
      });
      startDownloadReadinessPolling();
      return;
    }

    if (res.status === 'pending' || res.status === 'scheduled') {
      setIsDownloadingModel(false);
      setDownloadNotice(
        'Téléchargement en attente : Android installe le pack vocal arabe en arrière-plan. Le micro s’activera automatiquement dès qu’il sera prêt.'
      );
      setCapability((prev) => (prev ? { ...prev, status: 'model_download_pending' } : prev));
      logModelDownloadEvent(currentCap, {
        triggered: true,
        status: 'pending',
        locale: res.locale ?? targetLocale,
        fallbackSettingsOpened: false,
        settingsTarget: null,
        androidErrorCode: res.androidErrorCode ?? null,
        detail: res.detail ?? null,
      });
      startDownloadReadinessPolling();
      return;
    }

    // Direct download failed or unsupported by provider: automatically open official Android speech settings.
    setIsDownloadingModel(false);
    setCapability((prev) => (prev ? { ...prev, status: 'model_download_failed' } : prev));
    const settingsRes = await openNativeSpeechSettings();
    if (!mountedRef.current) return;

    logModelDownloadEvent(currentCap, {
      triggered: Boolean(res.triggered),
      status: res.status || 'error',
      locale: res.locale ?? targetLocale,
      fallbackSettingsOpened: settingsRes.opened,
      settingsTarget: settingsRes.target,
      androidErrorCode: typeof res.androidErrorCode === 'number' ? res.androidErrorCode : null,
      detail: res.detail ?? null,
    });

    if (settingsRes.opened) {
      setDownloadNotice(
        'Les réglages vocaux Android ont été ouverts pour installer le pack arabe hors ligne. Reviens ensuite dans Alif ou appuie sur « Vérifier à nouveau ».'
      );
    } else {
      setDownloadNotice(
        'Le téléchargement automatique n’a pas pu aboutir. Installe la langue Arabe dans les réglages vocaux Android puis appuie sur « Vérifier à nouveau ».'
      );
    }
  }, [
    handleOpenSpeechSettings,
    isDownloadingModel,
    logModelDownloadEvent,
    refreshCapability,
    startDownloadReadinessPolling,
  ]);

  const handleMicToggle = () => {
    if (phase === 'listening') {
      stopListening();
    } else if (phase !== 'analyzing') {
      void startListening();
    }
  };

  const handleListenModel = () => {
    speakArabicText(activeLetter.arabicName, {
      enabled: progress.soundEnabled,
      style: 'letter',
    });
  };

  const handleSelectLetter = (index: number, closeDrawer = false) => {
    if (phase === 'listening' || phase === 'analyzing' || activeListeningSessionRef.current !== null) {
      invalidateActiveSession();
    } else {
      sessionSeqRef.current += 1;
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
    invalidateActiveSession();
    setPhase('idle');
    setEvaluation(null);
    setMicNotice(null);
    playSoundEffect('pop', progress.soundEnabled);
  };

  const handleResetScore = () => {
    invalidateActiveSession();
    sessionSolvedIdsRef.current.clear();
    setCorrectCount(0);
    setAttemptsCount(0);
    setSessionSolvedIds([]);
    setEvaluation(null);
    setMicNotice(null);
    setPhase('idle');
    playSoundEffect('pop', progress.soundEnabled);
  };

  const isEngineReady = Boolean(capability?.supported && capability.status === 'ready');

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
                {isEngineReady && (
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

          {/* Ready Confirmation Banner after Download / Re-check */}
          {!isCheckingCapability && isEngineReady && justBecameReady && phase === 'idle' && (
            <div
              role="status"
              aria-live="polite"
              className="w-full bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 text-left text-xs sm:text-sm text-[#065F46]"
            >
              <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
              <span className="font-bold">Le Test Vocal est prêt !</span>
            </div>
          )}

          {/* Capability / Model Status Banners */}
          {!isCheckingCapability && capability && !isEngineReady && (
            <div
              role="status"
              aria-live="polite"
              className="w-full bg-[#F0F9FF] border border-[#BAE6FD] rounded-2xl p-3.5 flex flex-col gap-2.5 text-left text-xs sm:text-sm text-[#0C4A6E]"
            >
              <div className="flex items-start gap-2.5">
                <Info className="w-5 h-5 text-[#0284C7] shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1">
                  {capability.status === 'model_download_required' ? (
                    <>
                      <p className="font-bold text-[#075985]">
                        Télécharge la reconnaissance vocale arabe pour commencer.
                      </p>
                      <p>
                        La reconnaissance fonctionne 100 % hors ligne sur ton appareil, sans envoyer
                        ta voix sur Internet.
                      </p>
                    </>
                  ) : capability.status === 'model_downloading' ? (
                    <>
                      <p className="font-bold text-[#075985]">
                        Téléchargement en cours…
                        {downloadPercent !== null ? ` (${downloadPercent} %)` : ''}
                      </p>
                      {downloadPercent !== null && (
                        <div className="w-full h-2 rounded-full bg-[#BAE6FD]/60 overflow-hidden my-1">
                          <div
                            className="h-full bg-[#0284C7] transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.max(4, downloadPercent))}%` }}
                          />
                        </div>
                      )}
                      <p>
                        Le microphone s’activera automatiquement dès que le pack vocal arabe sera
                        prêt.
                      </p>
                    </>
                  ) : capability.status === 'model_download_pending' ? (
                    <>
                      <p className="font-bold text-[#075985]">Téléchargement en cours…</p>
                      <p>
                        {downloadNotice ||
                          'Téléchargement en attente sur Android. Le microphone s’activera automatiquement dès que le pack arabe sera installé.'}
                      </p>
                    </>
                  ) : capability.status === 'model_download_failed' ? (
                    <>
                      <p className="font-bold text-[#075985]">
                        Télécharge la reconnaissance vocale arabe pour commencer.
                      </p>
                      <p>
                        {downloadNotice ||
                          'Le téléchargement direct a échoué. Tu peux réessayer ou ouvrir directement les réglages vocaux Android.'}
                      </p>
                    </>
                  ) : capability.status === 'language_unsupported' ? (
                    <>
                      <p className="font-bold text-[#075985]">
                        La reconnaissance vocale arabe n&apos;est pas disponible sur cet appareil.
                      </p>
                      <p>
                        {capability.canOpenSettings
                          ? 'Tu peux installer le pack vocal arabe depuis les réglages vocaux Android ou t’entraîner librement avec le bouton « Écouter ».'
                          : 'Tu peux continuer à choisir chaque lettre, écouter la prononciation et t’entraîner à voix haute !'}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-[#075985]">
                        La reconnaissance vocale arabe n&apos;est pas disponible sur cet appareil.
                      </p>
                      <p>
                        La reconnaissance vocale strictement locale nécessite un appareil Android 12
                        ou supérieur équipé d’un moteur vocal sur appareil. Tu peux continuer à
                        choisir chaque lettre, écouter la prononciation et t’entraîner à voix haute !
                      </p>
                    </>
                  )}
                  {downloadNotice &&
                    capability.status !== 'model_download_pending' &&
                    capability.status !== 'model_download_failed' && (
                      <p className="text-[#0369A1] font-medium">{downloadNotice}</p>
                    )}
                </div>
              </div>

              {(capability.status === 'model_download_required' ||
                capability.status === 'model_downloading' ||
                capability.status === 'model_download_pending' ||
                capability.status === 'model_download_failed' ||
                (capability.status === 'language_unsupported' && capability.canOpenSettings)) && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {(capability.status === 'model_download_required' ||
                    capability.status === 'model_download_failed' ||
                    (capability.status === 'language_unsupported' && capability.canOpenSettings)) && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadModel()}
                      disabled={isDownloadingModel}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>
                        {isDownloadingModel
                          ? 'Téléchargement en cours…'
                          : 'Télécharger le pack vocal arabe'}
                      </span>
                    </button>
                  )}

                  {(capability.status === 'model_download_pending' ||
                    capability.status === 'model_download_failed') &&
                    capability.canOpenSettings && (
                      <button
                        type="button"
                        onClick={() => void handleOpenSpeechSettings()}
                        className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#7DD3FC] text-[#0369A1] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                      >
                        <Settings className="w-4 h-4 shrink-0" />
                        <span>Réglages vocaux</span>
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => void refreshCapability({ notifyIfReady: true })}
                    disabled={isCheckingCapability}
                    className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#7DD3FC] text-[#0369A1] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw
                      className={`w-4 h-4 shrink-0 ${isCheckingCapability ? 'animate-spin' : ''}`}
                    />
                    <span>Vérifier à nouveau</span>
                  </button>
                </div>
              )}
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
            disabled={isCheckingCapability || !isEngineReady || phase === 'analyzing'}
            aria-pressed={phase === 'listening'}
            className={`w-full sm:w-auto min-w-[260px] min-h-[60px] px-6 py-3 rounded-2xl font-bold text-base inline-flex items-center justify-center gap-3 transition-transform active:scale-[0.98] disabled:cursor-not-allowed ${
              !isEngineReady && !isCheckingCapability
                ? 'bg-[#CBD5E1] text-[#64748B]'
                : phase === 'listening'
                ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white ring-4 ring-[#FECACA]'
                : phase === 'analyzing'
                ? 'bg-[#64748B] text-white cursor-wait'
                : 'bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-sm'
            }`}
          >
            {isCheckingCapability ? (
              <>
                <Mic className="w-5 h-5 animate-pulse shrink-0" />
                <span>Vérification du micro…</span>
              </>
            ) : !isEngineReady ? (
              <>
                <MicOff className="w-5 h-5 shrink-0" />
                <span>Évaluation vocale indisponible</span>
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

          {/* Live Audio Level Indicator (driven by native SpeechRecognizer onRmsChanged) */}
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
                    onClick={() => void startListening()}
                    disabled={!isEngineReady}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#0284C7] disabled:opacity-50 text-xs font-bold text-white inline-flex items-center gap-1"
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

function mapCapabilityStatusToRejection(status: NativeSpeechCapabilityStatus): VocalRejectionReason {
  switch (status) {
    case 'ready':
      return 'none';
    case 'model_download_required':
    case 'model_downloading':
      return 'model_download_required';
    case 'model_download_pending':
      return 'model_download_pending';
    case 'model_download_failed':
      return 'model_download_failed';
    case 'language_unsupported':
      return 'language_unavailable';
    case 'unsupported_android_version':
      return 'unsupported_android_version';
    default:
      return 'engine_unavailable';
  }
}

function getMicrophoneDisabledReason(cap: NativeSpeechCapability): string {
  if (cap.supported && cap.status === 'ready') {
    return 'none';
  }
  return cap.status;
}

function mapErrorToRejectionReason(code: NativeSpeechErrorCode): VocalRejectionReason {
  switch (code) {
    case 'permission_denied':
      return 'permission_denied';
    case 'no_speech':
    case 'timeout':
      return 'no_speech_detected';
    case 'no_match':
      return 'no_match';
    case 'language_unavailable':
    case 'language_not_supported':
      return 'language_unavailable';
    case 'unsupported_android_version':
      return 'unsupported_android_version';
    case 'engine_unavailable':
      return 'engine_unavailable';
    default:
      return 'technical_error';
  }
}
