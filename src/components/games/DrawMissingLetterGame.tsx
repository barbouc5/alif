import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  playSoundEffect,
  speakArabicText,
  speakFrenchAudio,
  speakFrenchBravo,
  stopSpeech,
} from '../../utils/soundEngine';
import { WordVisual } from '../WordVisual';
import { ActivityStage } from '../ui/ActivityStage';
import { SlidingPanel } from '../ui/SlidingPanel';
import { EdgePullHandle } from '../ui/EdgePullHandle';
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
  const {
    progress,
    awardStars,
    markLetterMastered,
    incrementGamesPlayed,
    recordPedagogicalEvent,
  } = useProgress();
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
  const scopePrefix =
    config.activityId === 'draw-missing-letter' ? 'slate' : `${config.activityId}:slate`;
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
  const [hitWaypoints, setHitWaypoints] = useState<boolean[]>([]);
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
  const demoTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);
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
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    setHitWaypoints(new Array(allTargets.length).fill(false));
    setStrokeLength(0);
    setCompleted(false);
    completedRef.current = false;
    setFeedbackHint(null);
    isDrawingRef.current = false;
    lastPointRef.current = null;
  }, [allTargets.length]);

  useEffect(() => {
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
    return () => {
      refreshAbortRef.current?.abort();
      if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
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
    if (demoTimerRef.current) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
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
    playCurrentWordAudio(currentWord, () => {
      speakFrenchBravo({ enabled: progress.soundEnabled });
    });
    awardStars(config.rewardStars, `Mot « ${currentWord.french} » complété à la main !`);
    markLetterMastered(activeLetter.id);
    incrementGamesPlayed();
    recordPedagogicalEvent({
      type: 'exercise_completed',
      activityId: config.activityId,
      toolId: 'writing-slate',
      mode: 'word-gap-trace',
      resourceId: buildLexicalId(normalizeAudioText(currentWord.arabicWord)),
      contentType: 'word',
      measurable: false,
      dedupeKey: `dml_ex_${config.activityId}_${currentWord.arabicWord}_${dmlNonceRef.current}`,
    });
  }, [
    activeLetter.id,
    awardStars,
    config.activityId,
    config.rewardStars,
    currentWord,
    incrementGamesPlayed,
    markLetterMastered,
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

  const getRelativeCoords = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { px: number; py: number; normX: number; normY: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;
    const normX = ((e.clientX - rect.left) / rect.width) * 100;
    const normY = ((e.clientY - rect.top) / rect.height) * 100;
    return { px, py, normX, normY };
  };

  const checkWaypoints = (normX: number, normY: number) => {
    if (completedRef.current) return;
    setHitWaypoints((prev) => {
      let changed = false;
      const next = prev.map((alreadyHit, i) => {
        if (alreadyHit) return true;
        const pt = allTargets[i];
        if (!pt) return false;
        const dist = Math.hypot(normX - pt.x, normY - pt.y);
        if (dist <= 15) {
          changed = true;
          return true;
        }
        return false;
      });

      if (changed) {
        const hitCount = next.filter(Boolean).length;
        const threshold = Math.max(1, Math.ceil(allTargets.length * 0.72));
        if (hitCount >= threshold) {
          triggerCompletion();
        }
      }
      return changed ? next : prev;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isAnimatingDemo) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const coords = getRelativeCoords(e);
    if (!coords) return;
    isDrawingRef.current = true;
    lastPointRef.current = { x: coords.px, y: coords.py };
    setFeedbackHint(null);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkHex;
      ctx.beginPath();
      ctx.arc(coords.px, coords.py, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    setStrokeLength((len) => len + 12);
    checkWaypoints(coords.normX, coords.normY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || isAnimatingDemo) return;
    const coords = getRelativeCoords(e);
    if (!coords) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && lastPointRef.current) {
      const segLen = Math.hypot(
        coords.px - lastPointRef.current.x,
        coords.py - lastPointRef.current.y
      );
      ctx.strokeStyle = inkHex;
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(coords.px, coords.py);
      ctx.stroke();
      setStrokeLength((len) => len + segLen);
    }

    lastPointRef.current = { x: coords.px, y: coords.py };
    checkWaypoints(coords.normX, coords.normY);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleManualValidate = () => {
    if (completedRef.current) return;
    if (strokeLength < 90) {
      playSoundEffect('tryAgain', progress.soundEnabled);
      speakFrenchAudio('retry_draw_first', { enabled: progress.soundEnabled });
      setFeedbackHint('Dessine la lettre sur l’ardoise avant de valider.');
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
    if (!canvas || !ctx) {
      setIsAnimatingDemo(false);
      return;
    }

    const pts = activeLetter.tracePoints;
    let step = 0;

    demoTimerRef.current = window.setInterval(() => {
      if (step >= pts.length - 1) {
        if (activeLetter.traceDots) {
          activeLetter.traceDots.forEach((d) => {
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.arc((d.x / 100) * canvas.width, (d.y / 100) * canvas.height, 10, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
        window.setTimeout(() => {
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
    allTargets.length > 0 ? Math.min(100, Math.round((hitCount / allTargets.length) * 100)) : 0;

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
        backLabel="Jeux"
      >
        <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-6 flex flex-col items-center justify-center text-center gap-3">
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">
            Cette ardoise à compléter n’est pas disponible actuellement.
          </p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{errorMessage}</p>
        </div>
      </ActivityStage>
    );
  }

  const baseSubtitle = `${activeLetter.nameFr} (${selectedIndex + 1}/${letters.length}) · Réussis : ${wordsSolvedCount}`;
  const stageSubtitle = config.descriptionFr
    ? `${config.descriptionFr} · ${baseSubtitle}`
    : baseSubtitle;

  return (
    <ActivityStage
      title={config.labelFr}
      subtitle={stageSubtitle}
      onBack={onBack}
      backLabel="Jeux"
      actions={
        <>
          <button
            type="button"
            onClick={handleRandomLetter}
            aria-label="Lettre au hasard"
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <Shuffle className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span className="hidden sm:inline">Hasard</span>
          </button>

          <button
            type="button"
            onClick={() => openPanel('letters')}
            className="min-h-[44px] px-3 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] hover:bg-[#BAE6FD]/60 text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <Grid2x2 className="w-4 h-4 shrink-0" />
            <span>{letters.length} lettres</span>
          </button>
        </>
      }
    >
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
        {/* Word Prompt + Missing Letter Card (Right on md+, Top compact on portrait) */}
        <div className="md:col-span-5 md:order-2 bg-white border border-[#E2E8F0] rounded-3xl p-3 sm:p-4 flex flex-col justify-between gap-2.5 min-h-0">
          {/* Word + Audio + Swap Word */}
          <div className="flex items-center justify-between gap-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <WordVisual
                visual={currentWord.visual}
                customOutline={currentWord.customOutline}
                className="w-11 h-11 sm:w-13 sm:h-13 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#64748B] truncate">
                  {currentWord.translit ||
                    (currentWord.source === 'gemini-live'
                      ? entryHasAudio(currentWord)
                        ? 'Voix Kore en ligne'
                        : 'Nouveau mot · audio en attente'
                      : activeLetter.nameFr)}
                </p>
                <p className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
                  {currentWord.french}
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
                    ? 'Écouter le mot'
                    : 'Prononciation en attente de génération'
                }
                title={
                  entryHasAudio(currentWord)
                    ? 'Écouter le mot'
                    : 'Prononciation en attente de génération'
                }
                className="min-h-[44px] px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-[#94A3B8] disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {entryHasAudio(currentWord) ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
                <span>{entryHasAudio(currentWord) ? 'Écouter' : 'Audio…'}</span>
              </button>
              {(effectiveAudioMode === 'gemini-live' || localWordsForLetter.length > 1) && (
                <button
                  type="button"
                  onClick={() => void handleGenerateNewWord()}
                  disabled={isRefreshingWord}
                  aria-label="Autre mot"
                  title="Proposer un autre mot avec cette lettre"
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
            className={`rounded-2xl border-2 px-3 py-3 sm:py-4 flex items-center justify-center gap-2 flex-wrap transition-colors ${
              completed ? 'bg-[#ECFDF5] border-[#059669]' : 'bg-[#F8FAFC] border-[#CBD5E1]'
            }`}
          >
            {missingGap.beforeGap && (
              <span className={`${fontClass} text-3xl sm:text-4xl font-bold text-[#0F172A] leading-normal`}>
                {missingGap.beforeGap}
              </span>
            )}

            <span
              className={`min-w-[52px] h-12 sm:h-14 px-2.5 rounded-xl border-2 flex items-center justify-center ${fontClass} text-3xl sm:text-4xl font-bold transition-colors ${
                completed
                  ? 'bg-white border-[#059669] text-[#059669]'
                  : 'bg-[#E0F2FE]/70 border-dashed border-[#0284C7] text-[#0284C7]'
              }`}
              aria-label={
                completed
                  ? `Lettre ${activeLetter.nameFr} complétée`
                  : `Dessiner la lettre manquante ${activeLetter.nameFr}`
              }
            >
              {completed ? activeLetter.letter : <PenTool className="w-5 h-5" />}
            </span>

            {missingGap.afterGap && (
              <span className={`${fontClass} text-3xl sm:text-4xl font-bold text-[#0F172A] leading-normal`}>
                {missingGap.afterGap}
              </span>
            )}
          </div>

          {/* Status / Completion / Feedback */}
          {completed ? (
            <div className="p-3 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] space-y-2">
              <div className="flex items-center gap-2 text-[#065F46] font-bold text-xs sm:text-sm">
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                <span className="truncate">
                  Bravo ! {currentWord.arabicWord} (+{config.rewardStars} étoiles)
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {(effectiveAudioMode === 'gemini-live' || localWordsForLetter.length > 1) && (
                  <button
                    type="button"
                    onClick={() => void handleGenerateNewWord()}
                    disabled={isRefreshingWord}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    {isRefreshingWord && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Nouveau mot</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRandomLetter}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-[#A7F3D0] text-[#065F46] text-xs font-bold hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
                >
                  Autre lettre
                </button>
              </div>
            </div>
          ) : feedbackHint ? (
            <p className="text-xs font-bold text-[#D97706] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2 text-center">
              {feedbackHint}
            </p>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#334155] tabular-nums">
                <span>Lettre à dessiner : {activeLetter.nameFr}</span>
                {showGuide && <span>{percentDone}%</span>}
              </div>
              {showGuide && (
                <div className="w-full h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#059669] transition-transform duration-150 origin-left"
                    style={{ transform: `scaleX(${percentDone / 100})` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Interactive Handwriting Slate */}
        <div className="md:col-span-7 md:order-1 bg-white border border-[#E2E8F0] rounded-3xl p-2.5 sm:p-4 flex flex-col justify-between min-h-0">
          <div className="flex-1 min-h-0 flex items-center justify-center">
            <div className="relative aspect-square w-[min(100%,calc(100dvh-390px))] md:w-[min(100%,calc(100dvh-215px))] max-w-[380px] min-w-[200px] rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] overflow-hidden select-none touch-none">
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
                      className={`${fontClass} text-[160px] sm:text-[210px] leading-none text-[#CBD5E1]/55`}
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

              <canvas
                ref={canvasRef}
                width={600}
                height={600}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="relative z-10 w-full h-full cursor-crosshair touch-none"
              />
            </div>
          </div>

          {/* Slate Toolbar */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-2 border-t border-[#E2E8F0]">
            <div className="flex items-center gap-1.5">
              {INK_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setInkHex(c.hex)}
                  title={c.label}
                  aria-label={c.label}
                  className={`w-10 h-10 rounded-xl border-2 transition-transform ${
                    inkHex === c.hex ? 'border-[#0F172A] scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowGuide((g) => !g)}
                aria-label={showGuide ? 'Masquer le modèle' : 'Afficher le modèle'}
                className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-[#0F172A] text-xs font-bold transition-colors whitespace-nowrap"
              >
                {showGuide ? (
                  <EyeOff className="w-4 h-4 text-[#475569]" />
                ) : (
                  <Eye className="w-4 h-4 text-[#0284C7]" />
                )}
                <span className="hidden sm:inline">Guide</span>
              </button>

              <button
                type="button"
                onClick={playDemoStroke}
                disabled={isAnimatingDemo}
                className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-[#D97706]" />
                <span className="hidden sm:inline">Tracé</span>
              </button>

              <button
                type="button"
                onClick={clearSlate}
                className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Eraser className="w-4 h-4" />
                <span>Effacer</span>
              </button>

              {!completed && (
                <button
                  type="button"
                  onClick={handleManualValidate}
                  className="min-h-[44px] inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Valider</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <EdgePullHandle
        isVisible={!isDrawerOpen}
        onOpen={() => openPanel('letters')}
        label="Aide & Lettres"
        badgeGlyph={activeLetter.letter}
        side="right"
      />

      <SlidingPanel
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={drawerTab === 'letters' ? 'Choisir une lettre' : 'Indice du tracé'}
        subtitle={`${activeLetter.nameFr} · Son [${activeLetter.phonetic}]`}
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
            >
              {letters.length} lettres ({selectedIndex + 1}/{letters.length})
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('mission')}
              className={`min-h-[42px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                drawerTab === 'mission'
                  ? 'bg-white text-[#0369A1] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Indice & Son
            </button>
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
                    {activeLetter.nameFr} ({activeLetter.letter})
                  </h3>
                  <p className="text-xs text-[#64748B]">Son [{activeLetter.phonetic}]</p>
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
                  <span>Son lettre</span>
                </button>
              </div>

              <p className="text-sm text-[#475569] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3.5">
                {activeLetter.tipFr}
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
                  <span>Dessine « {activeLetter.nameFr} » pour gagner +{config.rewardStars} étoiles.</span>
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
