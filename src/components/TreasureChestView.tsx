import { useUiLocale } from '../curriculum/UiLocaleContext';
import { PedagogicalFeedback } from './ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../curriculum/progressionService';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gem,
  GripVertical,
  HelpCircle,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  Star,
  Volume2,
} from 'lucide-react';
import { useCurriculum } from '../curriculum/CurriculumContext';
import {
  buildCurriculumEnrichmentContext,
  resolveActiveDifficultyById,
  resolveCurriculumStaticWordEntries,
  resolveToolInstanceConfig,
  resolveTreasureChestConfig,
  type ResolvedTreasureChestConfig,
} from '../curriculum/activityConfig';
import type { ActivityInstanceId } from '../curriculum/types';
import { useProgress } from '../context/ProgressContext';
import { AudioManifest, normalizeAudioText } from '../utils/audioInventory';
import { buildLexicalId } from '../utils/lexicalCatalog';
import { useAudioConfig } from '../utils/audioModeConfig';
import { playPedagogicalWord } from '../utils/pedagogicalContentService';
import {
  playSoundEffect,
  stopSpeech,
} from '../utils/soundEngine';
import {
  buildStaticTreasureDeck,
  buildTreasureDeck,
  createTreasureRound,
  evaluateTreasureDrop,
  TreasureRoundState,
  TreasureSlot,
} from '../utils/treasureGameEngine';
import { SafeImage } from './SafeImage';
import { WordVisual } from './WordVisual';
import { ActivityStage } from './ui/ActivityStage';
import { SlidingPanel } from './ui/SlidingPanel';

interface TreasureChestViewProps {
  activityId?: ActivityInstanceId;
  initialDifficultyId?: string;
  onBack?: () => void;
}

interface ActiveDragState {
  slotId: string;
  arabicWord: string;
  pointerId: number;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  isDragging: boolean;
}

const DRAG_THRESHOLD_PX = 8;

const ClosedChestBadge: React.FC = () => (
  <span
    aria-label="Récompense cachée"
    className="inline-flex items-center gap-1 text-xs font-extrabold text-[#B45309] tabular-nums"
  >
    <Lock className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
    <span>?</span>
  </span>
);

export const TreasureChestView: React.FC<TreasureChestViewProps> = ({
  activityId,
  initialDifficultyId,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const lastModel = useRef<Promise<void> | undefined>(undefined);
  const {
    activeCurriculum,
    activeLanguage,
    activeResources,
    mergedManifest,
    contextEpoch,
  } = useCurriculum();
  const fontClass = activeLanguage.typography.fontClass;
  const readingDir = activeLanguage.readingDirection;
  const { progress, recordPedagogicalEvent } = useProgress();
  const [progressSessionId] = useState(createPedagogicalSessionId);
  const audioConfig = useAudioConfig();

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveToolInstanceConfig(activeCurriculum, activityId, {
            resources: activeResources,
            expectedToolId: 'pair-matching',
            expectedMode: 'drag-and-drop',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedTreasureChestConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedTreasureChestConfig;
    }
    return resolveTreasureChestConfig(activeCurriculum, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);

  const resolvedInitialDiffId = useMemo(
    () =>
      resolveActiveDifficultyById(
        config.difficulties,
        initialDifficultyId ?? config.defaultDifficultyId,
        config.defaultDifficultyId
      ).difficulty.id,
    [config.difficulties, config.defaultDifficultyId, initialDifficultyId]
  );

  const rewardRange = useMemo(
    () => ({ min: config.rewardStarsMin, max: config.rewardStarsMax }),
    [config.rewardStarsMin, config.rewardStarsMax]
  );

  const [difficultyId, setDifficultyId] = useState<string>(resolvedInitialDiffId);
  const [isPreparingRound, setIsPreparingRound] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const activeDifficulty = useMemo(
    () =>
      resolveActiveDifficultyById(config.difficulties, difficultyId, config.defaultDifficultyId)
        .difficulty,
    [config.difficulties, difficultyId, config.defaultDifficultyId]
  );

  const enrichmentContext = useMemo(
    () =>
      buildCurriculumEnrichmentContext(activeCurriculum, {
        activityId: config.activityId,
        difficultyId: activeDifficulty.id,
      }),
    [activeCurriculum, activeDifficulty.id, config.activityId]
  );

  const resolveAllowedEntries = useCallback(() => {
    return resolveCurriculumStaticWordEntries(activeResources, config.allowedLexicalIds);
  }, [activeResources, config.allowedLexicalIds]);

  const roundSeqRef = useRef(1);
  const [round, setRound] = useState<TreasureRoundState>(() => {
    const initialDiff = resolveActiveDifficultyById(
      config.difficulties,
      resolvedInitialDiffId,
      config.defaultDifficultyId
    ).difficulty;
    const initialAllowed = resolveCurriculumStaticWordEntries(
      activeResources,
      config.allowedLexicalIds
    );
    return createTreasureRound({
      roundId: 1,
      difficulty: initialDiff.id,
      count: initialDiff.pairsCount,
      rewardRange: { min: config.rewardStarsMin, max: config.rewardStarsMax },
      candidates: buildStaticTreasureDeck({
        scope: `${config.schoolLevelId}:${config.activityId}`,
        difficulty: initialDiff.id,
        count: initialDiff.pairsCount,
        manifest: mergedManifest,
        allowedEntries: initialAllowed,
      }),
    });
  });

  const [selectedWordId, setSelectedWordId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);
  const [hoveredTargetId, setHoveredTargetId] = useState<string | null>(null);
  const [wrongTargetId, setWrongTargetId] = useState<string | null>(null);
  const [recentlyOpenedId, setRecentlyOpenedId] = useState<string | null>(null);

  // Strict single-award guards to guarantee points can never be counted twice
  const awardedSlotIdsRef = useRef<Set<string>>(new Set());
  const roundCompletedRef = useRef(false);
  const tcWrongSlotIdsRef = useRef<Set<string>>(new Set());
  const dropZoneRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const roundAbortRef = useRef<AbortController | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const victoryTimerRef = useRef<number | null>(null);
  const dragRef = useRef<ActiveDragState | null>(null);
  const roundRef = useRef<TreasureRoundState>(round);
  const contextEpochRef = useRef(contextEpoch);
  contextEpochRef.current = contextEpoch;
  const prevConfigSignatureRef = useRef<string>(config.configSignature);
  const hydratedManifestRef = useRef<AudioManifest | null>(null);

  useEffect(() => {
    dragRef.current = dragState;
  }, [dragState]);

  useEffect(() => {
    roundRef.current = round;
  }, [round]);

  const startNewRound = useCallback(
    async (nextDiffId: string, activeManifest: AudioManifest | null) => {
      if (isInstanceUnavailable) return;
      roundAbortRef.current?.abort();
      const controller = new AbortController();
      roundAbortRef.current = controller;
      const epochAtRequest = contextEpochRef.current;

      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = null;
      }
      if (victoryTimerRef.current) {
        window.clearTimeout(victoryTimerRef.current);
        victoryTimerRef.current = null;
      }

      stopSpeech();
      setSelectedWordId(null);
      setDragState(null);
      setHoveredTargetId(null);
      setWrongTargetId(null);
      setRecentlyOpenedId(null);

      const resolvedDiff = resolveActiveDifficultyById(
        config.difficulties,
        nextDiffId,
        config.defaultDifficultyId
      ).difficulty;
      const allowedEntries = resolveAllowedEntries();

      const nextRoundId = roundSeqRef.current + 1;
      roundSeqRef.current = nextRoundId;

      // Local mode uses the static deck. Live can reuse complete cached pairs offline.
      if (audioConfig.mode === 'mp3') {
        awardedSlotIdsRef.current = new Set();
        tcWrongSlotIdsRef.current = new Set();
        roundCompletedRef.current = false;
        const staticDeck = buildStaticTreasureDeck({
          scope: `${config.schoolLevelId}:${config.activityId}`,
          difficulty: resolvedDiff.id,
          count: resolvedDiff.pairsCount,
          manifest: activeManifest,
          allowedEntries,
        });
        setRound(
          createTreasureRound({
            roundId: nextRoundId,
            difficulty: resolvedDiff.id,
            count: resolvedDiff.pairsCount,
            rewardRange,
            candidates: staticDeck,
          })
        );
        recordPedagogicalEvent({
          type: 'activity_started',
          activityId: config.activityId,
          toolId: 'pair-matching',
          mode: 'drag-and-drop',
          difficultyId: resolvedDiff.id,
          measurable: true,
        });
        setIsPreparingRound(false);
        return;
      }

      // Online Gemini Live mode: build validated mixed deck before starting the round
      setIsPreparingRound(true);
      try {
        const deck = await buildTreasureDeck({
          scope: `${config.schoolLevelId}:${config.activityId}`,
          difficulty: resolvedDiff.id,
          count: resolvedDiff.pairsCount,
          manifest: activeManifest,
          mode: audioConfig.mode,
          signal: controller.signal,
          allowedEntries,
          enableEnrichment: config.usesDynamicEnrichment,
          consumeDynamicCache: config.consumesDynamicCache,
          curriculumContext: enrichmentContext,
        });
        if (controller.signal.aborted || contextEpochRef.current !== epochAtRequest) return;

        awardedSlotIdsRef.current = new Set();
        tcWrongSlotIdsRef.current = new Set();
        roundCompletedRef.current = false;
        setRound(
          createTreasureRound({
            roundId: nextRoundId,
            difficulty: resolvedDiff.id,
            count: resolvedDiff.pairsCount,
            rewardRange,
            candidates: deck,
          })
        );
        recordPedagogicalEvent({
          type: 'activity_started',
          activityId: config.activityId,
          toolId: 'pair-matching',
          mode: 'drag-and-drop',
          difficultyId: resolvedDiff.id,
          measurable: true,
        });
      } catch {
        if (controller.signal.aborted || contextEpochRef.current !== epochAtRequest) return;
        awardedSlotIdsRef.current = new Set();
        tcWrongSlotIdsRef.current = new Set();
        roundCompletedRef.current = false;
        const fallbackDeck = buildStaticTreasureDeck({
          scope: `${config.schoolLevelId}:${config.activityId}`,
          difficulty: resolvedDiff.id,
          count: resolvedDiff.pairsCount,
          manifest: activeManifest,
          allowedEntries,
        });
        setRound(
          createTreasureRound({
            roundId: nextRoundId,
            difficulty: resolvedDiff.id,
            count: resolvedDiff.pairsCount,
            rewardRange,
            candidates: fallbackDeck,
          })
        );
        recordPedagogicalEvent({
          type: 'activity_started',
          activityId: config.activityId,
          toolId: 'pair-matching',
          mode: 'drag-and-drop',
          difficultyId: resolvedDiff.id,
          measurable: true,
        });
      } finally {
        if (!controller.signal.aborted && contextEpochRef.current === epochAtRequest) {
          setIsPreparingRound(false);
        }
      }
    },
    [
      audioConfig.mode,
      config.activityId,
      config.consumesDynamicCache,
      config.defaultDifficultyId,
      config.difficulties,
      config.usesDynamicEnrichment,
      enrichmentContext,
      isInstanceUnavailable,
      recordPedagogicalEvent,
      resolveAllowedEntries,
      rewardRange,
    ]
  );

  // Clean reset whenever active curriculum config changes
  useEffect(() => {
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    setDifficultyId(resolvedInitialDiffId);
    if (!isInstanceUnavailable) {
      void startNewRound(resolvedInitialDiffId, mergedManifest);
    }
  }, [
    config.configSignature,
    isInstanceUnavailable,
    mergedManifest,
    resolvedInitialDiffId,
    startNewRound,
  ]);

  // Synchronize difficulty if initialDifficultyId prop updates
  useEffect(() => {
    if (!initialDifficultyId || isInstanceUnavailable) return;
    setDifficultyId(resolvedInitialDiffId);
    void startNewRound(resolvedInitialDiffId, mergedManifest);
  }, [initialDifficultyId, isInstanceUnavailable, mergedManifest, resolvedInitialDiffId, startNewRound]);

  // Once merged audio manifest finishes loading, synchronize the initial round with verified entries
  useEffect(() => {
    if (isInstanceUnavailable || !mergedManifest || hydratedManifestRef.current === mergedManifest) {
      return;
    }
    hydratedManifestRef.current = mergedManifest;
    if (audioConfig.mode === 'gemini-live') {
      void startNewRound(activeDifficulty.id, mergedManifest);
    } else if (awardedSlotIdsRef.current.size === 0 && !roundCompletedRef.current) {
      awardedSlotIdsRef.current = new Set();
      roundCompletedRef.current = false;
      const nextRoundId = roundSeqRef.current + 1;
      roundSeqRef.current = nextRoundId;
      setRound(
        createTreasureRound({
          roundId: nextRoundId,
          difficulty: activeDifficulty.id,
          count: activeDifficulty.pairsCount,
          rewardRange,
          candidates: buildStaticTreasureDeck({
            scope: `${config.schoolLevelId}:${config.activityId}`,
            difficulty: activeDifficulty.id,
            count: activeDifficulty.pairsCount,
            manifest: mergedManifest,
            allowedEntries: resolveAllowedEntries(),
          }),
        })
      );
    }
  }, [
    activeDifficulty.id,
    activeDifficulty.pairsCount,
    audioConfig.mode,
    isInstanceUnavailable,
    mergedManifest,
    resolveAllowedEntries,
    rewardRange,
    startNewRound,
  ]);

  useEffect(() => {
    if (!isInstanceUnavailable) {
      recordPedagogicalEvent({
        type: 'activity_started',
        activityId: config.activityId,
        toolId: 'pair-matching',
        mode: 'drag-and-drop',
        difficultyId: activeDifficulty.id,
        measurable: true,
      });
    }
    return () => {
      roundAbortRef.current?.abort();
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      if (victoryTimerRef.current) window.clearTimeout(victoryTimerRef.current);
      stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const speakSlotWord = useCallback(
    (slot: TreasureSlot, onEnd?: () => void) => {
      playPedagogicalWord(slot.entry, {
        onEnd,
        enabled: progress.soundEnabled,
        fallbackPool: [...activeResources.completeStaticWords],
      });
    },
    [activeResources.completeStaticWords, progress.soundEnabled]
  );

  const handleAttemptMatch = useCallback(
    (draggedSlotId: string, targetSlotId: string) => {
      const currentRound = roundRef.current;
      const result = evaluateTreasureDrop(currentRound, draggedSlotId, targetSlotId);
      if (result.outcome === 'ignored') {
        return;
      }

      if (result.outcome === 'wrong') {
        const draggedSlot = currentRound.slots.find((s) => s.id === draggedSlotId);
        tcWrongSlotIdsRef.current.add(draggedSlotId);
        recordPedagogicalEvent({
          type: 'answer_incorrect',
          activityId: config.activityId,
          toolId: 'pair-matching',
          mode: 'drag-and-drop',
          difficultyId: currentRound.difficulty,
          resourceId: draggedSlot
            ? buildLexicalId(normalizeAudioText(draggedSlot.entry.arabicWord))
            : undefined,
          contentType: 'word',
          measurable: true,
        });
        playSoundEffect('tryAgain', progress.soundEnabled);
        setWrongTargetId(targetSlotId);
        setSelectedWordId(null);
        if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = window.setTimeout(() => {
          setWrongTargetId(null);
        }, 750);
        return;
      }

      // Valid match! Update round state immediately and fire side effects cleanly once
      roundRef.current = result.nextState;
      setRound(result.nextState);

      const matched = result.matchedSlot!;
      const resourceId = buildLexicalId(normalizeAudioText(matched.entry.arabicWord));
      const firstTry = !tcWrongSlotIdsRef.current.has(matched.id);
      setSelectedWordId(null);
      setWrongTargetId(null);
      setRecentlyOpenedId(matched.id);

      const alreadyAwarded = awardedSlotIdsRef.current.has(matched.id);
      awardedSlotIdsRef.current.add(matched.id);

      recordPedagogicalEvent({
        type: 'answer_correct',
        activityId: config.activityId,
        toolId: 'pair-matching',
        mode: 'drag-and-drop',
        difficultyId: currentRound.difficulty,
        resourceId,
        contentType: 'word',
        firstTry,
        measurable: true,
      });
      recordPedagogicalEvent({
        type: 'exercise_completed',
        activityId: config.activityId,
        toolId: 'pair-matching',
        mode: 'drag-and-drop',
        difficultyId: currentRound.difficulty,
        resourceId,
        contentType: 'word',
        measurable: true,
        dedupeKey: `${progressSessionId}:tc_ex_${config.activityId}_${currentRound.roundId}_${matched.id}`,
      }, config.schoolLevelId, { reward: { stars: alreadyAwarded ? 0 : result.awardedStars, reason: `Trésor ouvert : ${matched.entry.arabicWord} !` } });

      playSoundEffect('unlock', progress.soundEnabled);
      lastModel.current = new Promise(resolve => speakSlotWord(matched, resolve));

      if (result.nextState.completed && !roundCompletedRef.current) {
        roundCompletedRef.current = true;
        recordPedagogicalEvent({
          type: 'session_completed',
          activityId: config.activityId,
          toolId: 'pair-matching',
          mode: 'drag-and-drop',
          difficultyId: currentRound.difficulty,
          score: result.nextState.totalCount,
          total: result.nextState.totalCount,
          measurable: true,
          dedupeKey: `${progressSessionId}:tc_sess_${config.activityId}_${currentRound.roundId}`,
        }, config.schoolLevelId, { reward: { countGame: true } });
        if (victoryTimerRef.current) window.clearTimeout(victoryTimerRef.current);
        victoryTimerRef.current = window.setTimeout(() => {
          playSoundEffect('fanfare', progress.soundEnabled);
        }, 650);
      }
    },
    [
      config.activityId,
      progress.soundEnabled,
      recordPedagogicalEvent,
      speakSlotWord,
    ]
  );

  const findDropTargetAtPoint = useCallback((clientX: number, clientY: number): string | null => {
    for (const [slotId, el] of dropZoneRefs.current.entries()) {
      const rect = el.getBoundingClientRect();
      // Slight 8px hit-test margin for forgiving child touch accuracy on 7-inch screen
      if (
        clientX >= rect.left - 8 &&
        clientX <= rect.right + 8 &&
        clientY >= rect.top - 8 &&
        clientY <= rect.bottom + 8
      ) {
        return slotId;
      }
    }
    return null;
  }, []);

  // Global Pointer Events listeners for smooth mouse + touch drag-and-drop (WebView 114 compatible)
  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current || e.pointerId !== current.pointerId) return;

      const dx = e.clientX - current.startX;
      const dy = e.clientY - current.startY;
      const movedEnough = current.isDragging || Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX;

      if (movedEnough) {
        e.preventDefault();
        const targetId = findDropTargetAtPoint(e.clientX, e.clientY);
        setHoveredTargetId(targetId);
      }

      setDragState((prev) =>
        prev && prev.pointerId === e.pointerId
          ? {
              ...prev,
              currentX: e.clientX,
              currentY: e.clientY,
              isDragging: movedEnough,
            }
          : prev
      );
    };

    const handlePointerEnd = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current || e.pointerId !== current.pointerId) return;

      if (current.isDragging) {
        const dropTargetId = findDropTargetAtPoint(e.clientX, e.clientY);
        if (dropTargetId) {
          handleAttemptMatch(current.slotId, dropTargetId);
        } else {
          playSoundEffect('pop', progress.soundEnabled);
        }
      } else {
        // Short tap -> select/deselect word for tap-to-place mode
        const tappedSlot = round.slots.find((s) => s.id === current.slotId);
        setSelectedWordId((prev) => {
          const next = prev === current.slotId ? null : current.slotId;
          if (next && tappedSlot) {
            speakSlotWord(tappedSlot);
          }
          return next;
        });
      }

      setDragState(null);
      setHoveredTargetId(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [dragState !== null, findDropTargetAtPoint, handleAttemptMatch, progress.soundEnabled, round.slots, speakSlotWord]);

  const handleWordPointerDown = (e: React.PointerEvent, slot: TreasureSlot) => {
    if (slot.solved || isPreparingRound) return;
    // Ignore secondary mouse buttons
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    setDragState({
      slotId: slot.id,
      arabicWord: slot.entry.arabicWord,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      isDragging: false,
    });
  };

  const handleTreasureCardTap = (slot: TreasureSlot) => {
    if (slot.solved) {
      speakSlotWord(slot);
      return;
    }
    if (selectedWordId) {
      handleAttemptMatch(selectedWordId, slot.id);
    } else {
      playSoundEffect('pop', progress.soundEnabled);
    }
  };

  const handleSelectDifficulty = (nextDiffId: string) => {
    if (nextDiffId === activeDifficulty.id && !round.completed) return;
    setDifficultyId(nextDiffId);
    playSoundEffect('pop', progress.soundEnabled);
    void startNewRound(nextDiffId, mergedManifest);
  };

  const remainingWordSlots = round.wordOrder
    .map((id) => round.slots.find((s) => s.id === id))
    .filter((s): s is TreasureSlot => Boolean(s && !s.solved));

  const gridColsClass =
    round.totalCount <= 4
      ? 'grid-cols-2'
      : round.totalCount <= 6
      ? 'grid-cols-2 sm:grid-cols-3'
      : 'grid-cols-2 sm:grid-cols-4';

  useReportPedagogicalExercise({
    difficultyId, interaction: 'match',
    resourceId: dragState ? buildLexicalId(normalizeAudioText(dragState.arabicWord)) : undefined,
    contentType: 'word', outcome: round.completed ? 'correct' : undefined,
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
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.treasureChestView.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const baseSubtitle = `Score : ${round.score} ★ · ${round.solvedCount} / ${round.totalCount} trésors`;
  const stageSubtitle = config.descriptionFr
    ? `${config.descriptionFr} · ${baseSubtitle}`
    : baseSubtitle;

  return (
    <ActivityStage
      title={uiLegacy(config.labelFr)}
      subtitle={stageSubtitle}
      onBack={onBack}
      actions={
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Difficulty segmented buttons */}
          <div
            role="group"
            aria-label={uiTranslate("screens.wordBuilderGame.text020")}
            className="inline-flex items-center p-0.5 rounded-xl bg-[#EEF2F6] border border-[#E2E8F0]"
          >
            {config.difficulties.map((cfg) => {
              const isActive = activeDifficulty.id === cfg.id;
              return (
                <button
                  key={cfg.id}
                  type="button"
                  onClick={() => handleSelectDifficulty(cfg.id)}
                  disabled={isPreparingRound}
                  className={`min-h-[38px] px-2 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-white text-[#B45309] shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <span className="hidden sm:inline">{uiLegacy(cfg.shortLabel)}</span>
                  <span className="sm:hidden">{cfg.pairsCount}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', progress.soundEnabled);
              void startNewRound(activeDifficulty.id, mergedManifest);
            }}
            disabled={isPreparingRound}
            aria-label={uiTranslate("screens.treasureChestView.text006")}
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.97]"
          >
            <RotateCcw className={`w-4 h-4 shrink-0 ${isPreparingRound ? 'animate-spin' : ''}`} />
            <span className="hidden lg:inline">{uiTranslate("actions.playAgain")}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsHelpOpen(true)}
            aria-label={uiTranslate("screens.treasureChestView.text019")}
            className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#475569] flex items-center justify-center"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      }
    >
      {/* Compact Score & Progress Strip (Unboxed clean metrics) */}
      <div className="shrink-0 bg-white border border-[#E2E8F0] rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <SafeImage
            src="/src/assets/images/reward_treasure_chest_1796453063653.jpg"
            alt={uiTranslate("screens.treasureChestView.text020")}
            className="w-8 h-8 rounded-lg object-cover shrink-0 bg-[#FFFBEB]"
            fallbackLabel={uiTranslate("screens.treasureChestView.text021")}
          />
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold tabular-nums">
            <span className="inline-flex items-center gap-1 text-[#D97706]">
              <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706] shrink-0" />{uiTranslate("screens.homeView.text001", { p0: round.score })}</span>
            <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#0369A1]">
              <Gem className="w-4 h-4 text-[#0284C7] shrink-0" />{uiTranslate("screens.treasureChestView.text002", { p0: round.solvedCount, p1: round.totalCount })}</span>
          </div>
        </div>

        <p className="text-[11px] sm:text-xs font-medium text-[#64748B] truncate">
          {isPreparingRound
            ? uiTranslate("screens.treasureChestView.text022")
            : selectedWordId
            ? uiTranslate("screens.treasureChestView.text023")
            : uiTranslate("screens.treasureChestView.text024")}
        </p>
      </div>

      {/* Main Game Workspace or Victory Celebration */}
      {isPreparingRound ? (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-3 bg-white border border-[#E2E8F0] rounded-3xl p-6 text-center">
          <Loader2 className="w-8 h-8 text-[#D97706] animate-spin" />
          <p className="text-sm font-bold text-[#0F172A]">{uiTranslate("screens.treasureChestView.text003")}</p>
        </div>
      ) : round.completed ? (
        <div className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center">
          <div className="w-full max-w-xl bg-white border border-[#FDE68A] rounded-3xl p-5 sm:p-7 text-center space-y-4 animate-treasure-pop">
            <SafeImage
              src="/src/assets/images/reward_treasure_chest_1796453063653.jpg"
              alt={uiTranslate("screens.treasureChestView.text025")}
              className="w-24 h-24 sm:w-28 sm:h-28 mx-auto rounded-2xl object-cover bg-[#FFFBEB] border border-[#FDE68A]"
              fallbackLabel={uiTranslate("screens.treasureChestView.text026")}
            />
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#059669]">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{uiTranslate("screens.treasureChestView.text004")}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
                <PedagogicalFeedback kind="success" afterModel={lastModel.current} spokenKey="bravo"
                  text={`Bravo ! +${round.score} étoiles`} />
              </h2>
              <p className="text-xs sm:text-sm text-[#475569]">{uiTranslate("screens.treasureChestView.text005", { p0: round.totalCount })}</p>
            </div>

            {/* Mini recap of opened treasures */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {round.slots.map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => speakSlotWord(slot)}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F0F9FF] p-2 flex flex-col items-center gap-1 transition-colors"
                >
                  <WordVisual
                    visual={slot.entry.visual}
                    customOutline={slot.entry.customOutline}
                    className="w-9 h-9"
                  />
                  <span
                    className={`${fontClass} text-base font-bold text-[#0F172A]`}
                    dir={readingDir}
                  >
                    {slot.entry.arabicWord}
                  </span>
                  <span className="text-[11px] font-bold text-[#D97706] tabular-nums">
                    +{slot.rewardStars} ★
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('pop', progress.soundEnabled);
                  void startNewRound(activeDifficulty.id, mergedManifest);
                }}
                className="min-h-[50px] px-6 py-2.5 rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>{uiTranslate("screens.treasureChestView.text006")}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3.5 overflow-hidden">
          {/* Bloc 1 — Les trésors à découvrir */}
          <section
            aria-label={uiTranslate("screens.treasureChestView.text027")}
            className="md:col-span-8 min-h-0 flex flex-col bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-2.5 sm:p-3.5 overflow-y-auto"
          >
            <div className="shrink-0 flex items-center justify-between gap-2 mb-2 px-0.5">
              <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A]">{uiTranslate("screens.treasureChestView.text007")}</h2>
              <span className="text-[11px] text-[#64748B] tabular-nums">
                {round.totalCount - round.solvedCount}{" " + uiTranslate("screens.treasureChestView.text008")}{round.totalCount - round.solvedCount > 1 ? uiTranslate("screens.treasureChestView.text028") : ''}
              </span>
            </div>

            <div className={`grid ${gridColsClass} gap-2 sm:gap-3 flex-1 content-start`}>
              {round.slots.map((slot) => {
                const isHovered = hoveredTargetId === slot.id && !slot.solved;
                const isWrong = wrongTargetId === slot.id;
                const isRecentlyOpened = recentlyOpenedId === slot.id && slot.solved;
                const isTapCandidate = Boolean(selectedWordId) && !slot.solved;

                return (
                  <div
                    key={slot.id}
                    ref={(el) => {
                      if (el) dropZoneRefs.current.set(slot.id, el);
                      else dropZoneRefs.current.delete(slot.id);
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={
                      slot.solved
                        ? uiTranslate("screens.treasureChestView.text029", { p0: slot.entry.arabicWord, p1: slot.rewardStars })
                        : uiTranslate("screens.treasureChestView.text030")
                    }
                    onClick={() => handleTreasureCardTap(slot)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleTreasureCardTap(slot);
                      }
                    }}
                    className={`rounded-2xl border-2 p-2.5 sm:p-3 flex flex-col items-center justify-between gap-2 transition-colors select-none cursor-pointer ${
                      slot.solved
                        ? `bg-[#ECFDF5] border-[#10B981] ${isRecentlyOpened ? 'animate-treasure-pop' : ''}`
                        : isWrong
                        ? 'bg-[#FEF2F2] border-[#EF4444] animate-treasure-wiggle'
                        : isHovered
                        ? 'bg-[#FFFBEB] border-[#D97706] ring-2 ring-[#F59E0B]/35'
                        : isTapCandidate
                        ? 'bg-[#FFFBEB]/45 border-dashed border-[#D97706] hover:bg-[#FFFBEB]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#CBD5E1]'
                    }`}
                  >
                    {/* Top status row: hidden reward (?) OR revealed stars (+X ★) + checkmark */}
                    <div className="w-full flex items-center justify-between gap-1">
                      {slot.solved ? (
                        <>
                          <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#D97706] tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D97706] shrink-0" />
                            +{slot.rewardStars}
                          </span>
                          <CheckCircle2
                            className="w-4 h-4 text-[#059669] shrink-0"
                            aria-hidden="true"
                          />
                        </>
                      ) : (
                        <>
                          <ClosedChestBadge />
                          {isWrong && <PedagogicalFeedback kind="failure" text="Essaie encore" eventKey={slot.id} />}
                        </>
                      )}
                    </div>

                    {/* Large clear SVG illustration (NO French name, NO Arabic word before solve) */}
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-white border border-[#E2E8F0]/80 flex items-center justify-center p-1.5">
                      <WordVisual
                        visual={slot.entry.visual}
                        customOutline={slot.entry.customOutline}
                        className="w-full h-full"
                      />
                    </div>

                    {/* Drop slot / Locked Arabic word */}
                    {slot.solved ? (
                      <div className="w-full min-h-[38px] px-2 py-1 rounded-xl bg-white border border-[#A7F3D0] flex items-center justify-center gap-1.5">
                        <span
                          className={`${fontClass} text-xl sm:text-2xl font-bold text-[#065F46] leading-tight`}
                          dir={readingDir}
                        >
                          {slot.entry.arabicWord}
                        </span>
                        <Volume2 className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                      </div>
                    ) : (
                      <div
                        className={`w-full min-h-[38px] px-2 py-1 rounded-xl border border-dashed flex items-center justify-center text-[11px] font-bold transition-colors ${
                          isHovered
                            ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                            : isTapCandidate
                            ? 'border-[#D97706] bg-white text-[#B45309]'
                            : 'border-[#CBD5E1] bg-white/80 text-[#64748B]'
                        }`}
                      >
                        {isHovered
                          ? uiTranslate("screens.treasureChestView.text031")
                          : isTapCandidate
                          ? uiTranslate("screens.treasureChestView.text032")
                          : uiTranslate("screens.treasureChestView.text033")}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Bloc 2 — Les mots arabes */}
          <section
            aria-label={uiTranslate("screens.treasureChestView.text034")}
            className="md:col-span-4 min-h-0 flex flex-col bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-2.5 sm:p-3.5 overflow-y-auto"
          >
            <div className="shrink-0 flex items-center justify-between gap-2 mb-2 px-0.5">
              <h2 className="text-xs sm:text-sm font-extrabold text-[#0F172A]">{uiTranslate("screens.treasureChestView.text009")}</h2>
              <span className="text-[11px] text-[#64748B] tabular-nums">{uiTranslate("screens.treasureChestView.text010", { p0: remainingWordSlots.length })}{remainingWordSlots.length > 1 ? uiTranslate("screens.treasureChestView.text028") : ''}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-1 gap-2 content-start">
              {remainingWordSlots.map((slot) => {
                const isSelected = selectedWordId === slot.id;
                const isBeingDragged = dragState?.isDragging && dragState.slotId === slot.id;

                return (
                  <div
                    key={slot.id}
                    onPointerDown={(e) => handleWordPointerDown(e, slot)}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={uiTranslate("screens.treasureChestView.text035", { p0: slot.entry.arabicWord })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedWordId((prev) => {
                          const next = prev === slot.id ? null : slot.id;
                          if (next) speakSlotWord(slot);
                          return next;
                        });
                      }
                    }}
                    className={`min-h-[54px] sm:min-h-[58px] pl-2 pr-2.5 py-1.5 rounded-2xl border-2 flex items-center justify-between gap-2 touch-none select-none cursor-grab active:cursor-grabbing transition-colors ${
                      isBeingDragged
                        ? 'opacity-35 border-dashed border-[#94A3B8] bg-[#F1F5F9]'
                        : isSelected
                        ? 'bg-[#FFFBEB] border-[#D97706] ring-2 ring-[#F59E0B]/30'
                        : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-[#F0F9FF]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        speakSlotWord(slot);
                      }}
                      aria-label={uiTranslate("screens.alphabetExplorer.text015", { p0: slot.entry.arabicWord })}
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-[#E2E8F0] hover:border-[#0284C7] text-[#0284C7] flex items-center justify-center shrink-0 active:scale-[0.95]"
                    >
                      <Volume2 className="w-5 h-5" />
                    </button>

                    <span
                      className={`flex-1 text-center ${fontClass} text-2xl sm:text-[28px] font-bold text-[#0F172A] leading-tight`}
                      dir={readingDir}
                    >
                      {slot.entry.arabicWord}
                    </span>

                    <GripVertical
                      className="w-4 h-4 text-[#94A3B8] shrink-0 hidden sm:block"
                      aria-hidden="true"
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Lightweight GPU-composited Floating Drag Ghost */}
      {dragState?.isDragging && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 z-50 pointer-events-none will-change-transform"
          style={{
            transform: `translate3d(${dragState.currentX - 72}px, ${dragState.currentY - 28}px, 0)`,
          }}
        >
          <div className="min-w-[144px] px-4 py-2.5 rounded-2xl bg-[#FFFBEB] border-2 border-[#D97706] shadow-lg text-center">
            <span
              className={`${fontClass} text-2xl sm:text-3xl font-bold text-[#0F172A]`}
              dir={readingDir}
            >
              {dragState.arabicWord}
            </span>
          </div>
        </div>
      )}

      <SlidingPanel
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        title={uiTranslate("screens.treasureChestView.text036", { p0: config.labelFr })}
      >
        <div className="space-y-3 text-sm text-[#334155]">
          <p>{uiTranslate("screens.treasureChestView.text011")}{' '}
            <strong>{uiTranslate("screens.treasureChestView.text012", { p0: config.rewardStarsMin, p1: config.rewardStarsMax })}</strong>{' '}
            !
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>{uiTranslate("screens.treasureChestView.text013")}</li>
            <li>
              <strong>{uiTranslate("screens.treasureChestView.text015")}</strong>{" " + uiTranslate("screens.treasureChestView.text014")}{' '}
              <strong>{uiTranslate("screens.treasureChestView.text016")}</strong>).
            </li>
            <li>{uiTranslate("screens.treasureChestView.text017")}</li>
            <li>{uiTranslate("screens.treasureChestView.text018")}{' '}
              {config.difficulties.map((d, idx) => (
                <React.Fragment key={d.id}>
                  {idx > 0 && (idx === config.difficulties.length - 1 ? uiTranslate("screens.treasureChestView.text037") : ', ')}
                  <strong>
                    {uiLegacy(d.shortLabel)} ({d.pairsCount})
                  </strong>
                </React.Fragment>
              ))}
              .
            </li>
          </ul>
        </div>
      </SlidingPanel>
    </ActivityStage>
  );
};
