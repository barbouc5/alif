import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { PedagogicalFeedback, useSupervisorSpeech } from '../ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../../curriculum/progressionService';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eraser,
  Eye,
  EyeOff,
  Grid2x2,
  Loader2,
  PenTool,
  Play,
  RefreshCw,
  Shuffle,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ArabicLetter } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import {
  buildCurriculumEnrichmentContext,
  getCurriculumCompleteSlateItemsForLetter,
  resolveDrawMissingLetterConfig,
  resolveToolInstanceConfig,
  type ResolvedDrawMissingLetterConfig,
} from '../../curriculum/activityConfig';
import type { ActivityInstanceId } from '../../curriculum/types';
import { normalizeAudioText } from '../../utils/audioInventory';
import { buildLexicalId } from '../../utils/lexicalCatalog';
import { AudioMode, useAudioConfig } from '../../utils/audioModeConfig';
import {
  AlifWordEntry,
  entryHasAudio,
} from '../../utils/alifWordBank';
import { requestLetterEnrichment } from '../../utils/dynamicEnrichmentService';
import {
  fetchNextPedagogicalWord,
  pickInitialLocalWordForLetter,
  playPedagogicalWord,
  resetLiveServiceCooldown,
} from '../../utils/pedagogicalContentService';
import {
  createManagedTimerGroup,
  hasActiveCanvasBackingStore,
  type ManagedTimerGroup,
} from '../../utils/canvasLifecycle';
import {
  playSoundEffect,
  speakArabicText,
  stopSpeech,
} from '../../utils/soundEngine';
import { WordVisual } from '../WordVisual';
import { DrawingSurface } from '../ui/DrawingSurface';
import { useGuidedTrace } from '../ui/useGuidedTrace';
import { drawStrokeOnContext, getCanvasCoordinates } from '../ui/drawingInk';
import { ActivityStage } from '../ui/ActivityStage';
import { SlidingPanel } from '../ui/SlidingPanel';
import { DrawingFrame } from '../ui/DrawingFrame';
import { DrawingOptions } from '../ui/DrawingOptions';
import { LetterPickerGrid } from '../ui/LetterPickerGrid';

type DrawerTab = 'mission' | 'letters';

interface DrawMissingLetterGameProps {
  activityId?: ActivityInstanceId;
  onBack: () => void;
}

const INK_COLORS = [
  { id: 'cobalt', label: 'Bleu Cobalt', hex: '#0284C7' },
  { id: 'amber', label: 'Or Solaire', hex: '#D97706' },
  { id: 'emerald', label: 'Émeraude', hex: '#059669' },
];

export const DrawMissingLetterGame: React.FC<DrawMissingLetterGameProps> = ({
  activityId,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy, word } = useUiLocale();
  const { speakFrenchAudio } = useSupervisorSpeech();
  const {
    progress,
    recordPedagogicalEvent,
  } = useProgress();
  const [progressSessionId] = useState(createPedagogicalSessionId);
  const {
    activeCurriculum,
    activeLanguage,
    linguisticAdapter,
    activeResources,
    mergedManifest,
    contextEpoch,
  } = useCurriculum();
  const fontClass = activeLanguage.typography.fontClass;
  const writingDir = activeLanguage.writingDirection;
  const { normalizeSearchKey, buildMissingUnitGap } = linguisticAdapter;
  const audioConfig = useAudioConfig();

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveToolInstanceConfig(activeCurriculum, activityId, {
            resources: activeResources,
            expectedToolId: 'writing-slate',
            expectedMode: 'word-gap-trace',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedDrawMissingLetterConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedDrawMissingLetterConfig;
    }
    return resolveDrawMissingLetterConfig(activeCurriculum, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);

  const enrichmentContext = useMemo(
    () =>
      buildCurriculumEnrichmentContext(activeCurriculum, {
        activityId: config.activityId,
      }),
    [activeCurriculum, config.activityId]
  );
  const scopePrefix = `${config.schoolLevelId}:${config.activityId}`;
  const letters = config.letters;
  const effectiveAudioMode: AudioMode =
    config.usesDynamicEnrichment || config.consumesDynamicCache
      ? audioConfig.mode
      : 'mp3';

  const [selectedLetter, setSelectedLetter] = useState<ArabicLetter>(letters[0]);

  const resolveCurriculumSlateBaseline = useCallback(
    (letter: ArabicLetter): AlifWordEntry[] | undefined => {
      const items = getCurriculumCompleteSlateItemsForLetter(
        activeResources,
        letter.id,
        config.allowedSlateIds
      );
      if (items.length > 0) {
        return items.map((item) => ({
          id: item.id,
          arabicWord: item.arabicWord,
          french: item.french,
          translit: item.translit,
          visual: item.visual,
          source: 'mp3' as const,
        }));
      }
      if (activeResources.hasDeclaredPacks) {
        const packWords = activeResources.getCompleteStaticWordsForLetter(letter);
        if (packWords.length > 0) return packWords;
      }
      return undefined;
    },
    [activeResources, config.allowedSlateIds]
  );

  const pickCurriculumSlateWord = useCallback(
    (letter: ArabicLetter, excludeArabic?: string): AlifWordEntry => {
      const baseline = resolveCurriculumSlateBaseline(letter);
      if (baseline && baseline.length > 0) {
        const filtered = excludeArabic
          ? baseline.filter((e) => e.arabicWord !== excludeArabic)
          : baseline;
        const pool = filtered.length > 0 ? filtered : baseline;
        return pool[Math.floor(Math.random() * pool.length)];
      }
      return pickInitialLocalWordForLetter({
        scope: `${scopePrefix}:${letter.id}`,
        letter,
        manifest: mergedManifest,
        purpose: 'slate',
        staticPoolOverride: activeResources.getCompleteStaticWordsForLetter(letter),
      });
    },
    [activeResources, mergedManifest, resolveCurriculumSlateBaseline, scopePrefix]
  );

  const [currentWord, setCurrentWord] = useState<AlifWordEntry>(() =>
    pickCurriculumSlateWord(letters[0])
  );
  const [isRefreshingWord, setIsRefreshingWord] = useState(false);

  const [showGuide, setShowGuide] = useState(true);
  const [inkHex, setInkHex] = useState(INK_COLORS[0].hex);
  const [strokeLength, setStrokeLength] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [isAnimatingDemo, setIsAnimatingDemo] = useState(false);
  const [wordsSolvedCount, setWordsSolvedCount] = useState(0);
  const [feedbackHint, setFeedbackHint] = useState<string | null>(null);

  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('letters');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const demoTimersRef = useRef<ManagedTimerGroup | null>(null);
  const completedRef = useRef(false);
  const lastModel = useRef<Promise<void> | undefined>(undefined);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const selectionSeqRef = useRef(0);
  const contextEpochRef = useRef(contextEpoch);
  contextEpochRef.current = contextEpoch;
  const prevConfigSignatureRef = useRef<string>(config.configSignature);
  const prevResourcesPackReadyRef = useRef<boolean>(
    Boolean(mergedManifest) && activeResources.hasDeclaredPacks
  );
  const dmlNonceRef = useRef(1);

  const activeLetter = useMemo(
    () => letters.find((l) => l.id === selectedLetter.id) || letters[0],
    [letters, selectedLetter.id]
  );
  const selectedIndex = Math.max(
    0,
    letters.findIndex((l) => l.id === activeLetter.id)
  );
  const activeLetterIdRef = useRef<string>(activeLetter.id);
  activeLetterIdRef.current = activeLetter.id;

  const curatedSlateItems = useMemo(
    () =>
      getCurriculumCompleteSlateItemsForLetter(
        activeResources,
        activeLetter.id,
        config.allowedSlateIds
      ),
    [activeResources, activeLetter.id, config.allowedSlateIds]
  );

  const localWordsForLetter = useMemo(() => {
    if (curatedSlateItems.length > 0) {
      return curatedSlateItems.map((item) => ({
        id: item.id,
        arabicWord: item.arabicWord,
        french: item.french,
        translit: item.translit,
        visual: item.visual,
        source: 'mp3' as const,
      }));
    }
    return activeResources.getCompleteStaticWordsForLetter(activeLetter);
  }, [activeResources, activeLetter, curatedSlateItems]);

  const missingGap = useMemo(() => {
    const norm = normalizeSearchKey(currentWord.arabicWord);
    const curated = curatedSlateItems.find(
      (item) => normalizeSearchKey(item.arabicWord) === norm
    );
    if (curated && curated.beforeGap !== undefined && curated.afterGap !== undefined) {
      return { beforeGap: curated.beforeGap, afterGap: curated.afterGap };
    }
    return (
      buildMissingUnitGap(currentWord.arabicWord, activeLetter.letter) || {
        beforeGap: '',
        afterGap: '',
      }
    );
  }, [
    activeLetter.letter,
    buildMissingUnitGap,
    curatedSlateItems,
    currentWord.arabicWord,
    normalizeSearchKey,
  ]);

  const trace = useGuidedTrace(activeLetter.tracePoints, activeLetter.traceDots, 15);
  const { hitWaypoints, reset: resetTrace } = trace;
  const allTargets = useMemo(
    () => [...activeLetter.tracePoints, ...(activeLetter.traceDots || [])],
    [activeLetter]
  );

  const openPanel = (tab: DrawerTab) => {
    setDrawerTab(tab);
    setIsDrawerOpen(true);
  };

  const clearSlate = useCallback(() => {
    dmlNonceRef.current += 1;
    const canvas = canvasRef.current;
    if (canvas && hasActiveCanvasBackingStore(canvas)) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    resetTrace();
    demoTimersRef.current?.clearAll();
    setIsAnimatingDemo(false);
    setStrokeLength(0);
    setCompleted(false);
    completedRef.current = false;
    setFeedbackHint(null);
    isDrawingRef.current = false;
    lastPointRef.current = null;
  }, [resetTrace]);

  useLayoutEffect(() => {
    clearSlate();
  }, [activeLetter.id, currentWord.id, clearSlate]);

  useEffect(() => {
    if (isInstanceUnavailable) return;
    recordPedagogicalEvent({
      type: 'activity_started',
      activityId: config.activityId,
      toolId: 'writing-slate',
      mode: 'word-gap-trace',
      measurable: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.configSignature, isInstanceUnavailable]);

  useEffect(() => {
    const timers = createManagedTimerGroup();
    demoTimersRef.current = timers;
    return () => {
      refreshAbortRef.current?.abort();
      timers.dispose();
      if (demoTimersRef.current === timers) {
        demoTimersRef.current = null;
      }
      stopSpeech();
    };
  }, []);

  // Cleanly revert Live words when user switches back to MP3 mode
  useEffect(() => {
    if (audioConfig.mode === 'gemini-live') {
      resetLiveServiceCooldown();
      return;
    }
    selectionSeqRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    setIsRefreshingWord(false);
    setCurrentWord((prev) => {
      if (prev.source !== 'gemini-live') return prev;
      stopSpeech();
      return localWordsForLetter[0] || prev;
    });
  }, [audioConfig.mode, localWordsForLetter]);

  // Refresh an untouched initial slate once declared curriculum packs & manifest finish loading
  useEffect(() => {
    const isNowReady = Boolean(mergedManifest) && activeResources.hasDeclaredPacks;
    if (isNowReady && !prevResourcesPackReadyRef.current) {
      prevResourcesPackReadyRef.current = true;
      if (strokeLength === 0 && !completed && wordsSolvedCount === 0) {
        setCurrentWord(pickCurriculumSlateWord(activeLetter));
      }
    } else if (!isNowReady) {
      prevResourcesPackReadyRef.current = false;
    }
  }, [
    activeLetter,
    activeResources.hasDeclaredPacks,
    completed,
    mergedManifest,
    pickCurriculumSlateWord,
    strokeLength,
    wordsSolvedCount,
  ]);

  // Clean reset whenever active curriculum configuration changes
  useEffect(() => {
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    selectionSeqRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    demoTimersRef.current?.clearAll();
    setIsAnimatingDemo(false);
    setIsRefreshingWord(false);
    stopSpeech();
    setSelectedLetter(letters[0]);
    setCurrentWord(pickCurriculumSlateWord(letters[0]));
    clearSlate();
  }, [config.configSignature, letters, pickCurriculumSlateWord, clearSlate]);

  // Trigger non-blocking background enrichment for ONLY the active letter when online.
  // Background arrivals enrich the cache ONLY without mutating displayed content or slate strokes.
  useEffect(() => {
    if (
      !isInstanceUnavailable &&
      effectiveAudioMode === 'gemini-live' &&
      config.usesDynamicEnrichment
    ) {
      requestLetterEnrichment(activeLetter, mergedManifest, {
        curriculumContext: enrichmentContext,
      });
    }
  }, [
    isInstanceUnavailable,
    effectiveAudioMode,
    config.usesDynamicEnrichment,
    activeLetter,
    mergedManifest,
    enrichmentContext,
  ]);

  const playCurrentWordAudio = useCallback(
    (entry: AlifWordEntry, onEnd?: () => void) => {
      if (!entryHasAudio(entry)) {
        onEnd?.();
        return;
      }
      playPedagogicalWord(entry, {
        enabled: progress.soundEnabled,
        fallbackPool: localWordsForLetter,
        onEnd,
      });
    },
    [progress.soundEnabled, localWordsForLetter]
  );

  const triggerCompletion = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setCompleted(true);
    setFeedbackHint(null);
    setWordsSolvedCount((c) => c + 1);
    playSoundEffect('success', progress.soundEnabled);
    lastModel.current = new Promise(resolve => playCurrentWordAudio(currentWord, resolve));
    recordPedagogicalEvent({
      type: 'exercise_completed',
      activityId: config.activityId,
      toolId: 'writing-slate',
      mode: 'word-gap-trace',
      resourceId: buildLexicalId(normalizeAudioText(currentWord.arabicWord)),
      contentType: 'word',
      measurable: false,
      dedupeKey: `${progressSessionId}:dml_ex_${config.activityId}_${currentWord.arabicWord}_${dmlNonceRef.current}`,
    }, config.schoolLevelId, { reward: { stars: config.rewardStars, reason: `Mot « ${currentWord.french} » complété à la main !`, masteredLetterId: activeLetter.id, countGame: true } });
  }, [
    activeLetter.id,
    config.activityId,
    config.rewardStars,
    config.schoolLevelId,
    currentWord,
    playCurrentWordAudio,
    progress.soundEnabled,
    recordPedagogicalEvent,
  ]);


  const handleChooseLetter = (letter: ArabicLetter) => {
    selectionSeqRef.current += 1;
    activeLetterIdRef.current = letter.id;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    setIsRefreshingWord(false);
    stopSpeech();

    const chosenWord = pickCurriculumSlateWord(letter);

    setSelectedLetter(letter);
    setCurrentWord(chosenWord);
    setIsDrawerOpen(false);

    speakArabicText(letter.arabicName, {
      enabled: progress.soundEnabled,
      style: 'letter',
      onEnd: () => {
        if (chosenWord && entryHasAudio(chosenWord)) {
          playPedagogicalWord(chosenWord, {
            enabled: progress.soundEnabled,
            fallbackPool: activeResources.getCompleteStaticWordsForLetter(letter),
          });
        }
      },
    });
  };

  const handleRandomLetter = () => {
    const others = letters.filter((l) => l.id !== activeLetter.id);
    const random = others[Math.floor(Math.random() * others.length)] || letters[0];
    handleChooseLetter(random);
  };

  const handleGenerateNewWord = useCallback(async () => {
    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    const requestSeq = selectionSeqRef.current + 1;
    selectionSeqRef.current = requestSeq;
    const letterIdAtRequest = activeLetter.id;
    const epochAtRequest = contextEpochRef.current;
    setIsRefreshingWord(true);

    try {
      const { word } = await fetchNextPedagogicalWord({
        scope: `${scopePrefix}:${activeLetter.id}`,
        letter: activeLetter,
        manifest: mergedManifest,
        currentArabicWord: currentWord.arabicWord,
        purpose: 'slate',
        staticPoolOverride: resolveCurriculumSlateBaseline(activeLetter),
        allowedLetterIds: config.allowedLetterIds,
        consumeDynamicCache: config.consumesDynamicCache,
        enableEnrichment: config.usesDynamicEnrichment,
        curriculumContext: enrichmentContext,
        mode: effectiveAudioMode,
        signal: controller.signal,
      });

      if (
        controller.signal.aborted ||
        selectionSeqRef.current !== requestSeq ||
        activeLetterIdRef.current !== letterIdAtRequest ||
        contextEpochRef.current !== epochAtRequest
      ) {
        return;
      }

      if (word) {
        stopSpeech();
        setCurrentWord(word);
        clearSlate();
        if (entryHasAudio(word)) {
          playPedagogicalWord(word, {
            enabled: progress.soundEnabled,
            fallbackPool: localWordsForLetter,
          });
        }
      } else {
        playCurrentWordAudio(currentWord);
      }
    } finally {
      if (refreshAbortRef.current === controller) {
        refreshAbortRef.current = null;
      }
      if (selectionSeqRef.current === requestSeq) {
        setIsRefreshingWord(false);
      }
    }
  }, [
    activeLetter,
    config.allowedLetterIds,
    config.consumesDynamicCache,
    config.usesDynamicEnrichment,
    enrichmentContext,
    mergedManifest,
    currentWord,
    effectiveAudioMode,
    resolveCurriculumSlateBaseline,
    clearSlate,
    progress.soundEnabled,
    localWordsForLetter,
    playCurrentWordAudio,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isAnimatingDemo) return;
    const coords = getCanvasCoordinates(e);
    if (completedRef.current) return;
    if (!coords) return;
    isDrawingRef.current = true;
    lastPointRef.current = { x: coords.px, y: coords.py };
    setFeedbackHint(null);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      drawStrokeOnContext(ctx, { mode: 'pen', color: inkHex, width: 20, points: [{ x: coords.px, y: coords.py }] });
    }
    setStrokeLength((len) => len + 12);
    trace.begin(coords.normX, coords.normY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || isAnimatingDemo) return;
    const coords = getCanvasCoordinates(e);
    if (!coords) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && lastPointRef.current) {
      const segLen = Math.hypot(
        coords.px - lastPointRef.current.x,
        coords.py - lastPointRef.current.y
      );
      drawStrokeOnContext(ctx, {
        mode: 'pen', color: inkHex, width: 20, points: [lastPointRef.current, { x: coords.px, y: coords.py }],
      });
      setStrokeLength((len) => len + segLen);
    }

    lastPointRef.current = { x: coords.px, y: coords.py };
    trace.move(coords.normX, coords.normY);
  };

  const finishPointer = (cancelled: boolean) => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
    if (trace.finish(cancelled)) triggerCompletion();
  };

  const handleManualValidate = () => {
    if (completedRef.current) return;
    if (!trace.complete()) {
      playSoundEffect('tryAgain', progress.soundEnabled);
      speakFrenchAudio('retry_draw_first', { enabled: progress.soundEnabled });
      setFeedbackHint(activeLetter.traceDots?.length
        ? 'Compare la forme avec le modèle et vérifie les points de la lettre.'
        : 'Compare la forme avec le modèle et complète le tracé.');
      return;
    }
    triggerCompletion();
  };

  const playDemoStroke = () => {
    if (isAnimatingDemo) return;
    clearSlate();
    setIsAnimatingDemo(true);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const timers = demoTimersRef.current;
    if (!canvas || !ctx || !hasActiveCanvasBackingStore(canvas) || !timers || timers.isDisposed()) {
      setIsAnimatingDemo(false);
      return;
    }

    const pts = activeLetter.tracePoints;
    let step = 0;

    let intervalId: number | null = null;
    intervalId = timers.setInterval(() => {
      if (!hasActiveCanvasBackingStore(canvas)) {
        timers.clearAll();
        setIsAnimatingDemo(false);
        return;
      }
      if (step >= pts.length - 1) {
        if (activeLetter.traceDots) {
          activeLetter.traceDots.forEach((d) => {
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.arc((d.x / 100) * canvas.width, (d.y / 100) * canvas.height, 10, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        timers.clearInterval(intervalId);
        timers.setTimeout(() => {
          setIsAnimatingDemo(false);
        }, 700);
        return;
      }

      const p1 = pts[step];
      const p2 = pts[step + 1];
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo((p1.x / 100) * canvas.width, (p1.y / 100) * canvas.height);
      ctx.lineTo((p2.x / 100) * canvas.width, (p2.y / 100) * canvas.height);
      ctx.stroke();
      step += 1;
    }, 240);
  };

  const hitCount = hitWaypoints.filter(Boolean).length;
  const percentDone =
    allTargets.length > 0 ? Math.min(trace.complete() ? 100 : 99, Math.round((hitCount / allTargets.length) * 100)) : 0;

  useReportPedagogicalExercise({
    resourceId: buildLexicalId(normalizeAudioText(currentWord.arabicWord)), contentType: 'word',
    interaction: 'word-gap-trace', outcome: completed ? 'practiced' : undefined,
  });

  if (isInstanceUnavailable) {
    const errorMessage =
      instanceResolution && !instanceResolution.ok
        ? instanceResolution.message
        : `L'instance « ${activityId} » est désactivée ou indisponible dans ce programme.`;
    return (
      <ActivityStage
        title={uiTranslate("screens.alphabetExplorer.text009")}
        subtitle={uiLegacy(errorMessage)}
        onBack={onBack}
      >
        <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-6 flex flex-col items-center justify-center text-center gap-3">
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.drawMissingLetterGame.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const baseSubtitle = `${activeLetter.nameFr} (${selectedIndex + 1}/${letters.length}) · Réussis : ${wordsSolvedCount}${showGuide ? ` · ${percentDone}%` : ''}`;
  const stageSubtitle = config.descriptionFr
    ? `${config.descriptionFr} · ${baseSubtitle}`
    : baseSubtitle;

  return (
    <ActivityStage
      title={uiLegacy(config.labelFr)}
      subtitle={stageSubtitle}
      onBack={onBack}
      actions={
        <>
          <button
            type="button"
            onClick={handleRandomLetter}
            aria-label={uiTranslate("screens.drawMissingLetterGame.text011")}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <Shuffle className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span className="hidden sm:inline">{uiTranslate("screens.drawMissingLetterGame.text002")}</span>
          </button>

          <button
            type="button"
            onClick={() => openPanel('letters')}
            className="min-h-[44px] px-3 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] hover:bg-[#BAE6FD]/60 text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <Grid2x2 className="w-4 h-4 shrink-0" />
            <span>{uiTranslate("screens.alphabetExplorer.text002", { p0: letters.length })}</span>
          </button>
        </>
      }
      footer={
        <>
          <DrawingOptions>
            {INK_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setInkHex(c.hex)}
                title={uiLegacy(c.label)}
                aria-label={uiLegacy(c.label)}
                aria-pressed={inkHex === c.hex}
                className={`h-11 w-11 rounded-xl border-2 ${
                  inkHex === c.hex ? 'border-[#0F172A]' : 'border-white'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </DrawingOptions>
          <button
            type="button"
            onClick={() => setShowGuide((g) => !g)}
            aria-label={showGuide ? uiTranslate("screens.drawMissingLetterGame.text012") : uiTranslate("screens.drawMissingLetterGame.text013")}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A] text-xs font-bold transition-colors whitespace-nowrap"
          >
            {showGuide ? (
              <EyeOff className="w-4 h-4 text-[#475569]" />
            ) : (
              <Eye className="w-4 h-4 text-[#0284C7]" />
            )}
            <span className="hidden sm:inline">{uiTranslate("screens.drawMissingLetterGame.text003")}</span>
          </button>

          <button
            type="button"
            onClick={playDemoStroke}
            aria-label={uiTranslate("screens.drawMissingLetterGame.text014")}
            disabled={isAnimatingDemo}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 px-2 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4 text-[#D97706]" />
            <span className="hidden sm:inline">{uiTranslate("screens.drawMissingLetterGame.text004")}</span>
          </button>

          <button
            type="button"
            onClick={clearSlate}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Eraser className="w-4 h-4" />
            <span>{uiTranslate("actions.clear")}</span>
          </button>

          {!completed && (
            <button
              type="button"
              onClick={handleManualValidate}
              className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{uiTranslate("actions.check")}</span>
            </button>
          )}
        </>
      }
    >
      <div className="flex-1 grid grid-cols-1 grid-rows-[auto_minmax(min-content,1fr)] items-stretch gap-2 md:grid-cols-12 md:grid-rows-[minmax(min-content,1fr)]">
        {/* Word Prompt + Missing Letter Card (Right on md+, Top compact on portrait) */}
        <div className="md:col-span-5 md:order-2 bg-white border border-[#E2E8F0] rounded-3xl p-2 sm:p-4 flex flex-col justify-between gap-1.5 sm:gap-2.5 min-h-0">
          {/* Word + Audio + Swap Word */}
          <div className="flex items-center justify-between gap-1.5 rounded-2xl">
            <div className="flex items-center gap-2.5 min-w-0">
              <WordVisual
                visual={currentWord.visual}
                customOutline={currentWord.customOutline}
                className="h-10 w-10 shrink-0 sm:h-13 sm:w-13"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#64748B] truncate">
                  {currentWord.translit ||
                    (currentWord.source === 'gemini-live'
                      ? entryHasAudio(currentWord)
                        ? uiTranslate("screens.drawMissingLetterGame.text015")
                        : uiTranslate("screens.drawMissingLetterGame.text016")
                      : uiLegacy(activeLetter.nameFr))}
                </p>
                <p className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
                  {word(currentWord.arabicWord, currentWord.french)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => playCurrentWordAudio(currentWord)}
                disabled={!entryHasAudio(currentWord)}
                aria-label={
                  entryHasAudio(currentWord)
                    ? uiTranslate("screens.drawMissingLetterGame.text017")
                    : uiTranslate("screens.alphabetExplorer.text016")
                }
                title={
                  entryHasAudio(currentWord)
                    ? uiTranslate("screens.drawMissingLetterGame.text017")
                    : uiTranslate("screens.alphabetExplorer.text016")
                }
                className="min-h-[44px] px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-[#94A3B8] disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {entryHasAudio(currentWord) ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
                <span>{entryHasAudio(currentWord) ? uiTranslate("actions.listen") : uiTranslate("screens.drawAnimalsView.text018")}</span>
              </button>
              {(effectiveAudioMode === 'gemini-live' || localWordsForLetter.length > 1) && (
                <button
                  type="button"
                  onClick={() => void handleGenerateNewWord()}
                  disabled={isRefreshingWord}
                  aria-label={uiTranslate("screens.alphabetExplorer.text018")}
                  title={uiTranslate("screens.drawMissingLetterGame.text018")}
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#EEF2F6] disabled:opacity-50 text-[#0F172A] inline-flex items-center justify-center"
                >
                  {isRefreshingWord ? (
                    <Loader2 className="w-4 h-4 text-[#0284C7] animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4 text-[#0284C7]" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Target-Language Writing-Direction Missing-Letter Word Display */}
          <div
            dir={writingDir}
            className={`rounded-2xl border-2 px-2 py-0.5 sm:py-3 flex items-center justify-center gap-2 flex-wrap transition-colors ${
              completed ? 'bg-[#ECFDF5] border-[#059669]' : 'bg-[#F8FAFC] border-[#CBD5E1]'
            }`}
          >
            {missingGap.beforeGap && (
              <span className={`${fontClass} text-2xl sm:text-4xl font-bold text-[#0F172A] leading-normal`}>
                {missingGap.beforeGap}
              </span>
            )}

            <span
              className={`min-w-[44px] h-10 sm:h-14 px-2.5 rounded-xl border-2 flex items-center justify-center ${fontClass} text-3xl sm:text-4xl font-bold transition-colors ${
                completed
                  ? 'bg-white border-[#059669] text-[#059669]'
                  : 'bg-[#E0F2FE]/70 border-dashed border-[#0284C7] text-[#0284C7]'
              }`}
              aria-label={
                completed
                  ? uiTranslate("screens.drawMissingLetterGame.text019", { p0: activeLetter.nameFr })
                  : uiTranslate("screens.drawMissingLetterGame.text020", { p0: activeLetter.nameFr })
              }
            >
              {completed ? activeLetter.letter : <PenTool className="w-5 h-5" />}
            </span>

            {missingGap.afterGap && (
              <span className={`${fontClass} text-2xl sm:text-4xl font-bold text-[#0F172A] leading-normal`}>
                {missingGap.afterGap}
              </span>
            )}
          </div>

          {/* Status / Completion / Feedback */}
          {completed ? (
            <>
              <PedagogicalFeedback kind="success" afterModel={lastModel.current} spokenKey="bravo"
                text={`Bravo ! ${currentWord.arabicWord} (+${config.rewardStars} étoiles)`} />
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 aria-label={uiTranslate("screens.calligraphyTraceGame.text009")} className="w-5 h-5 text-[#059669] shrink-0" />
                {(effectiveAudioMode === 'gemini-live' || localWordsForLetter.length > 1) && (
                  <button
                    type="button"
                    onClick={() => void handleGenerateNewWord()}
                    disabled={isRefreshingWord}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    {isRefreshingWord && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{uiTranslate("screens.drawMissingLetterGame.text005")}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRandomLetter}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#A7F3D0] text-[#065F46] text-xs font-bold hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
                >{uiTranslate("screens.drawMissingLetterGame.text006")}</button>
              </div>
            </>
          ) : feedbackHint ? (
            <p className="text-xs font-bold text-[#D97706] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2 text-center">
              <PedagogicalFeedback kind="hint" text={feedbackHint} essential />
            </p>
          ) : showGuide && (
            <div role="progressbar" aria-label={uiTranslate("screens.calligraphyTraceGame.text010")} aria-valuenow={percentDone}
              className="h-1 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
              <div className="h-full origin-left bg-[#059669] transition-transform duration-150"
                style={{ transform: `scaleX(${percentDone / 100})` }} />
            </div>
          )}
        </div>

        {/* Interactive Handwriting Slate */}
        <div className="md:col-span-7 md:order-1 bg-white border border-[#E2E8F0] rounded-3xl p-2.5 sm:p-4 flex flex-col justify-between min-h-0">
          <DrawingFrame className="rounded-2xl border-2 border-[#CBD5E1] bg-[#F8FAFC]">
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#CBD5E1] pointer-events-none" />
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-[#E2E8F0] pointer-events-none" />

            {showGuide && (
              <>
                <div
                  className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
                  aria-hidden="true"
                >
                  <span
                    dir={writingDir}
                    className={`${fontClass} text-[56cqw] leading-none text-[#CBD5E1]/55`}
                  >
                    {activeLetter.letter}
                  </span>
                </div>

                <svg
                  viewBox="0 0 100 100"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  {activeLetter.tracePoints.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#94A3B8"
                      strokeWidth="1.2"
                      strokeDasharray="2 2"
                      points={activeLetter.tracePoints.map((p) => `${p.x},${p.y}`).join(' ')}
                    />
                  )}
                  {allTargets.map((pt, i) => {
                    const isHit = hitWaypoints[i];
                    const isStart = i === 0;
                    return (
                      <circle
                        key={i}
                        cx={pt.x}
                        cy={pt.y}
                        r={isStart ? 3.5 : 2.5}
                        fill={isHit ? '#059669' : isStart ? '#D97706' : '#CBD5E1'}
                        stroke="#FFFFFF"
                        strokeWidth="0.9"
                      />
                    );
                  })}
                </svg>
              </>
            )}

            <DrawingSurface
              ref={canvasRef}
              aria-label={uiTranslate("screens.drawMissingLetterGame.text021", { p0: activeLetter.nameFr })}
              width={600}
              height={600}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerEnd={() => finishPointer(false)}
              onPointerAbort={() => finishPointer(true)}
              className="absolute inset-0 h-full w-full cursor-crosshair"
            />
          </DrawingFrame>
        </div>
      </div>

      <SlidingPanel
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={drawerTab === 'letters' ? uiTranslate("screens.drawAnimalsView.text015") : uiTranslate("screens.drawMissingLetterGame.text022")}
        subtitle={uiTranslate("screens.calligraphyTraceGame.text004", { p0: activeLetter.nameFr, p1: activeLetter.phonetic })}
        placement="bottom-md-right"
        widthClass="md:w-[420px]"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F1F5F9] rounded-xl">
            <button
              type="button"
              onClick={() => setDrawerTab('letters')}
              className={`min-h-[42px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                drawerTab === 'letters'
                  ? 'bg-white text-[#0369A1] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >{uiTranslate("screens.drawMissingLetterGame.text007", { p0: letters.length })}{selectedIndex + 1}/{letters.length})
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('mission')}
              className={`min-h-[42px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                drawerTab === 'mission'
                  ? 'bg-white text-[#0369A1] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >{uiTranslate("screens.drawMissingLetterGame.text008")}</button>
          </div>

          {drawerTab === 'letters' ? (
            <LetterPickerGrid
              selectedId={activeLetter.id}
              completedIds={progress.masteredLetterIds}
              showFilterTabs
              letters={letters}
              onSelect={(letter) => handleChooseLetter(letter)}
            />
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold text-[#0F172A]">
                    {uiLegacy(activeLetter.nameFr)} ({activeLetter.letter})
                  </h3>
                  <p className="text-xs text-[#64748B]">{uiTranslate("screens.drawAnimalsView.text006", { p0: activeLetter.phonetic })}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    speakArabicText(activeLetter.arabicName, {
                      enabled: progress.soundEnabled,
                      style: 'letter',
                    })
                  }
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0284C7] text-white text-xs font-bold"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{uiTranslate("screens.drawMissingLetterGame.text009")}</span>
                </button>
              </div>

              <p className="text-sm text-[#475569] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3.5">
                {uiLegacy(activeLetter.tipFr)}
              </p>

              <button
                type="button"
                onClick={() =>
                  speakFrenchAudio('inst_draw_word', { enabled: progress.soundEnabled })
                }
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F8FAFC] hover:bg-[#EEF2F6] border border-[#E2E8F0] text-xs font-semibold text-[#334155] flex items-center justify-between gap-2 transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>{uiTranslate("screens.drawMissingLetterGame.text010", { p0: activeLetter.nameFr, p1: config.rewardStars })}</span>
                </span>
                <Volume2 className="w-4 h-4 text-[#0284C7] shrink-0" />
              </button>
            </div>
          )}
        </div>
      </SlidingPanel>
    </ActivityStage>
  );
};
