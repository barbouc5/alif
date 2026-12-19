import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { PedagogicalFeedback, useSupervisorSpeech } from '../ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../../curriculum/progressionService';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, HelpCircle, RotateCcw, Star, Volume2 } from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import {
  resolveCurriculumStaticWordEntries,
  resolveMemoryConfig,
  resolveToolInstanceConfig,
  type ResolvedMemoryConfig,
} from '../../curriculum/activityConfig';
import type { CurriculumResourceBundle } from '../../curriculum/curriculumResourceLoader';
import type { ActivityInstanceId } from '../../curriculum/types';
import { AudioManifest, normalizeAudioText } from '../../utils/audioInventory';
import { buildLexicalId } from '../../utils/lexicalCatalog';
import { AudioMode, useAudioConfig } from '../../utils/audioModeConfig';
import { AlifWordEntry } from '../../utils/alifWordBank';
import {
  hydrateAllDynamicWords,
  subscribeDynamicCache,
} from '../../utils/dynamicCacheService';
import {
  buildSessionWordDeck,
  playPedagogicalWord,
} from '../../utils/pedagogicalContentService';
import {
  playSoundEffect,
  stopSpeech,
} from '../../utils/soundEngine';
import { StoryIllustration } from '../StoryIllustration';
import { WordVisual } from '../WordVisual';
import { StandaloneActivityAction, ActivityStage } from '../ui/ActivityStage';
import { SlidingPanel } from '../ui/SlidingPanel';

type GamePhase = 'PLAYING' | 'ROUND_SUMMARY';

interface MemoryCard {
  uid: string;
  pairId: string;
  kind: 'arabic' | 'french';
  entry: AlifWordEntry;
}

interface MemoryPairsGameProps {
  activityId?: ActivityInstanceId;
  onBack: () => void;
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function resolveStaticMemoryBaseline(
  resources: CurriculumResourceBundle,
  config: ResolvedMemoryConfig
): AlifWordEntry[] | undefined {
  const eligible = resolveCurriculumStaticWordEntries(resources, config.allowedLexicalIds);
  return eligible && eligible.length >= 2 ? eligible : undefined;
}

function createDeck(
  manifest: AudioManifest | null,
  resources: CurriculumResourceBundle,
  mode: AudioMode,
  config: ResolvedMemoryConfig,
  requireDiacritics: boolean,
  dynamicEntries?: readonly AlifWordEntry[]
): MemoryCard[] {
  const chosen = buildSessionWordDeck({
    scope: `${config.schoolLevelId}:${config.activityId}`,
    count: config.pairsCount,
    manifest,
    mode,
    uniqueVisuals: true,
    staticPoolOverride: resolveStaticMemoryBaseline(resources, config),
    requireDiacritics,
    consumeDynamicCache: config.consumesDynamicCache,
    dynamicEntries,
  });

  const cards: MemoryCard[] = [];
  chosen.forEach((entry, idx) => {
    const pairId = `${entry.id}_${idx}`;
    cards.push({
      uid: `${pairId}_ar`,
      pairId,
      kind: 'arabic',
      entry,
    });
    cards.push({
      uid: `${pairId}_fr`,
      pairId,
      kind: 'french',
      entry,
    });
  });
  return shuffle(cards);
}

export const MemoryPairsGame: React.FC<MemoryPairsGameProps> = ({
  activityId,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy, word } = useUiLocale();
  const { speakFrenchAudio } = useSupervisorSpeech();
  const lastModel = useRef<Promise<void> | undefined>(undefined);
  const { progress, recordPedagogicalEvent } = useProgress();
  const [progressSessionId] = useState(createPedagogicalSessionId);
  const { activeCurriculum, activeLanguage, activeResources, mergedManifest } = useCurriculum();
  const fontClass = activeLanguage.typography.fontClass;
  const readingDir = activeLanguage.readingDirection;
  const audioConfig = useAudioConfig();

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveToolInstanceConfig(activeCurriculum, activityId, {
            resources: activeResources,
            expectedToolId: 'pair-matching',
            expectedMode: 'memory-flip',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedMemoryConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedMemoryConfig;
    }
    return resolveMemoryConfig(activeCurriculum, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);
  const requireDiacritics = activeCurriculum.enrichmentPolicy?.requireDiacritics === true;
  const effectiveAudioMode: AudioMode = config.consumesDynamicCache
    ? audioConfig.mode
    : 'mp3';

  const cachedDynamicRef = useRef<AlifWordEntry[]>([]);
  const [phase, setPhase] = useState<GamePhase>('PLAYING');
  const [cards, setCards] = useState<MemoryCard[]>(() =>
    createDeck(mergedManifest, activeResources, effectiveAudioMode, config, requireDiacritics)
  );
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [earnedStars, setEarnedStars] = useState(0);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const lockRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);
  const sessionSeqRef = useRef(0);
  const prevConfigSignatureRef = useRef<string>(config.configSignature);
  const prevResourcesPackReadyRef = useRef<boolean>(
    Boolean(mergedManifest) && activeResources.hasDeclaredPacks
  );
  const memRunIdRef = useRef(1);
  const memWrongPairIdsRef = useRef<Set<string>>(new Set());

  const totalPairs = Math.max(1, Math.floor(cards.length / 2) || config.pairsCount);

  useEffect(() => {
    if (!isInstanceUnavailable) {
      recordPedagogicalEvent({
        type: 'activity_started',
        activityId: config.activityId,
        toolId: 'pair-matching',
        mode: 'memory-flip',
        measurable: true,
      });
    }
    return () => {
      sessionSeqRef.current += 1;
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      stopSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hydrate strictly complete entries from the shared persistent dynamic cache ONLY in Online mode
  // (MemoryPairs never triggers new AI generation calls: usesDynamicEnrichment=false).
  useEffect(() => {
    if (effectiveAudioMode !== 'gemini-live' || !config.consumesDynamicCache) {
      cachedDynamicRef.current = [];
      return;
    }
    let active = true;
    const refreshCacheSnapshot = () => {
      void hydrateAllDynamicWords(mergedManifest)
        .then((items) => {
          if (!active) return;
          cachedDynamicRef.current = items.filter((i) => i.isComplete).map((i) => i.entry);
        })
        .catch(() => {});
    };
    refreshCacheSnapshot();
    const unsub = subscribeDynamicCache(refreshCacheSnapshot);
    return () => {
      active = false;
      unsub();
    };
  }, [effectiveAudioMode, config.consumesDynamicCache, mergedManifest]);

  // Refresh an untouched initial board once declared curriculum packs & manifest finish loading
  useEffect(() => {
    const isNowReady = Boolean(mergedManifest) && activeResources.hasDeclaredPacks;
    if (isNowReady && !prevResourcesPackReadyRef.current) {
      prevResourcesPackReadyRef.current = true;
      if (moves === 0 && matchedPairIds.length === 0 && flippedUids.length === 0) {
        setCards(
          createDeck(
            mergedManifest,
            activeResources,
            effectiveAudioMode,
            config,
            requireDiacritics,
            effectiveAudioMode === 'gemini-live' ? cachedDynamicRef.current : undefined
          )
        );
      }
    } else if (!isNowReady) {
      prevResourcesPackReadyRef.current = false;
    }
  }, [
    activeResources,
    config,
    effectiveAudioMode,
    flippedUids.length,
    matchedPairIds.length,
    mergedManifest,
    moves,
    requireDiacritics,
  ]);

  // Clean reset whenever active curriculum configuration changes
  useEffect(() => {
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    sessionSeqRef.current += 1;
    memRunIdRef.current += 1;
    memWrongPairIdsRef.current.clear();
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    stopSpeech();
    lockRef.current = false;
    setCards(
      createDeck(
        mergedManifest,
        activeResources,
        effectiveAudioMode,
        config,
        requireDiacritics,
        effectiveAudioMode === 'gemini-live' ? cachedDynamicRef.current : undefined
      )
    );
    setFlippedUids([]);
    setMatchedPairIds([]);
    setMoves(0);
    setEarnedStars(0);
    setPhase('PLAYING');
    if (!isInstanceUnavailable) {
      recordPedagogicalEvent({
        type: 'activity_started',
        activityId: config.activityId,
        toolId: 'pair-matching',
        mode: 'memory-flip',
        measurable: true,
      });
    }
  }, [
    activeResources,
    config,
    effectiveAudioMode,
    isInstanceUnavailable,
    mergedManifest,
    recordPedagogicalEvent,
    requireDiacritics,
  ]);

  const startGame = () => {
    sessionSeqRef.current += 1;
    memRunIdRef.current += 1;
    memWrongPairIdsRef.current.clear();
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    stopSpeech();
    lockRef.current = false;
    setCards(
      createDeck(
        mergedManifest,
        activeResources,
        effectiveAudioMode,
        config,
        requireDiacritics,
        effectiveAudioMode === 'gemini-live' ? cachedDynamicRef.current : undefined
      )
    );
    setFlippedUids([]);
    setMatchedPairIds([]);
    setMoves(0);
    setEarnedStars(0);
    setPhase('PLAYING');
    playSoundEffect('pop', progress.soundEnabled);
    if (!isInstanceUnavailable) {
      recordPedagogicalEvent({
        type: 'activity_started',
        activityId: config.activityId,
        toolId: 'pair-matching',
        mode: 'memory-flip',
        measurable: true,
      });
    }
  };

  const handleCardClick = (card: MemoryCard) => {
    if (lockRef.current) return;
    if (flippedUids.includes(card.uid) || matchedPairIds.includes(card.pairId)) return;

    if (card.kind === 'arabic') {
      lastModel.current = new Promise(resolve => playPedagogicalWord(card.entry, {
        enabled: progress.soundEnabled, onEnd: resolve,
        fallbackPool: [...activeResources.completeStaticWords],
      }));
    } else {
      playSoundEffect('pop', progress.soundEnabled);
    }

    const nextFlipped = [...flippedUids, card.uid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length === 2) {
      lockRef.current = true;
      const nextMoves = moves + 1;
      setMoves(nextMoves);

      const first = cards.find((c) => c.uid === nextFlipped[0]);
      const second = cards.find((c) => c.uid === nextFlipped[1]);
      const scheduledSeq = sessionSeqRef.current;

      if (first && second && first.pairId === second.pairId) {
        const nextMatched = [...matchedPairIds, first.pairId];
        setMatchedPairIds(nextMatched);
        setFlippedUids([]);
        lockRef.current = false;
        playSoundEffect('success', progress.soundEnabled);

        const resourceId = buildLexicalId(normalizeAudioText(first.entry.arabicWord));
        recordPedagogicalEvent({
          type: 'answer_correct',
          activityId: config.activityId,
          toolId: 'pair-matching',
          mode: 'memory-flip',
          resourceId,
          contentType: 'word',
          firstTry: !memWrongPairIdsRef.current.has(first.pairId),
          measurable: true,
        });
        recordPedagogicalEvent({
          type: 'exercise_completed',
          activityId: config.activityId,
          toolId: 'pair-matching',
          mode: 'memory-flip',
          resourceId,
          contentType: 'word',
          measurable: true,
          dedupeKey: `${progressSessionId}:mem_ex_${config.activityId}_${memRunIdRef.current}_${first.pairId}`,
        });

        if (nextMatched.length === totalPairs) {
          const stars =
            nextMoves <= config.fastMovesThreshold
              ? config.fastRewardStars
              : config.standardRewardStars;
          setEarnedStars(stars);
          recordPedagogicalEvent({
            type: 'session_completed',
            activityId: config.activityId,
            toolId: 'pair-matching',
            mode: 'memory-flip',
            score: totalPairs,
            total: totalPairs,
            measurable: true,
            dedupeKey: `${progressSessionId}:mem_sess_${config.activityId}_${memRunIdRef.current}`,
          }, config.schoolLevelId, { reward: { stars, reason: `Mémo réussi en ${nextMoves} coups !`, countGame: true } });
          timeoutRef.current = window.setTimeout(() => {
            if (sessionSeqRef.current !== scheduledSeq) return;
            playSoundEffect('fanfare', progress.soundEnabled);
            setPhase('ROUND_SUMMARY');
          }, 650);
        }
      } else {
        if (first) memWrongPairIdsRef.current.add(first.pairId);
        if (second) memWrongPairIdsRef.current.add(second.pairId);
        recordPedagogicalEvent({
          type: 'answer_incorrect',
          activityId: config.activityId,
          toolId: 'pair-matching',
          mode: 'memory-flip',
          resourceId: first ? buildLexicalId(normalizeAudioText(first.entry.arabicWord)) : undefined,
          contentType: 'word',
          measurable: true,
        });
        timeoutRef.current = window.setTimeout(() => {
          if (sessionSeqRef.current !== scheduledSeq) return;
          setFlippedUids([]);
          lockRef.current = false;
        }, 850);
      }
    }
  };

  const boardGridClass =
    totalPairs === 6
      ? 'grid-cols-3 md:grid-cols-4 grid-rows-4 md:grid-rows-3'
      : totalPairs <= 4
      ? 'grid-cols-2 md:grid-cols-4'
      : 'grid-cols-3 md:grid-cols-5';

  const visibleCard = cards.find((card) => card.uid === flippedUids.at(-1));
  useReportPedagogicalExercise({
    resourceId: visibleCard && buildLexicalId(normalizeAudioText(visibleCard.entry.arabicWord)), contentType: 'word',
    interaction: 'match', outcome: phase === 'ROUND_SUMMARY' ? 'correct' : undefined,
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
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.memoryPairsGame.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const baseSubtitle = `Paires : ${matchedPairIds.length}/${totalPairs} · Essais : ${moves}`;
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
            onClick={() => setIsHelpOpen(true)}
            aria-label={uiTranslate("screens.memoryPairsGame.text007")}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <HelpCircle className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span className="hidden sm:inline">{uiTranslate("actions.help")}</span>
          </button>

          <button
            type="button"
            onClick={startGame}
            className="min-h-[44px] px-3 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] hover:bg-[#BAE6FD]/60 text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>{uiTranslate("screens.alphabetOrderGame.text002")}</span>
          </button>
        </>
      }
    >
      {phase === 'ROUND_SUMMARY' ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-7 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#ECFDF5] flex items-center justify-center">
              <StoryIllustration id="crown" className="w-12 h-12" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#059669] mb-1">{uiTranslate("screens.memoryPairsGame.text002")}</p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                <PedagogicalFeedback kind="success" afterModel={lastModel.current} text="Quelle mémoire incroyable !" />
              </h2>
              <p className="text-sm text-[#475569] mt-1">{uiTranslate("screens.memoryPairsGame.text003", { p0: totalPairs, p1: moves })}</p>
            </div>

            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3.5 max-w-xs mx-auto">
              <div className="text-xs text-[#92400E]">{uiTranslate("screens.memoryPairsGame.text004")}</div>
              <div className="text-2xl font-bold text-[#D97706] tabular-nums flex items-center justify-center gap-1.5">
                <Star className="w-5 h-5 fill-[#F59E0B] text-[#D97706]" />
                +{earnedStars}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={startGame}
                className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />{uiTranslate("actions.playAgain")}</button>
              <StandaloneActivityAction>
                <button
                  type="button"
                  onClick={onBack}
                  className="min-h-[48px] px-5 py-2.5 bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
                >{uiTranslate("screens.letterHuntGame.text006")}</button>
              </StandaloneActivityAction>
            </div>
          </div>
        </div>
      ) : (
        <div className={`flex-1 min-h-0 grid ${boardGridClass} gap-2.5 sm:gap-3.5 w-full max-w-4xl mx-auto`}>
          {cards.map((card) => {
            const isMatched = matchedPairIds.includes(card.pairId);
            const isRevealed = isMatched || flippedUids.includes(card.uid);

            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleCardClick(card)}
                disabled={isRevealed}
                className={`rounded-2xl border-2 p-2 flex flex-col items-center justify-center transition-transform duration-150 min-h-0 ${
                  isMatched
                    ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                    : isRevealed
                    ? 'bg-white border-[#0284C7] text-[#0F172A]'
                    : 'bg-[#0284C7] border-[#0369A1] hover:bg-[#0369A1] text-white active:scale-[0.97]'
                }`}
              >
                {!isRevealed ? (
                  <span
                    className={`${fontClass} text-3xl sm:text-4xl opacity-90`}
                    aria-label={uiTranslate("screens.memoryPairsGame.text008")}
                  >
                    ؟
                  </span>
                ) : card.kind === 'arabic' ? (
                  <div className="flex flex-col items-center gap-0.5">
                    <span
                      className={`${fontClass} text-2xl sm:text-3xl font-bold leading-tight`}
                      dir={readingDir}
                    >
                      {card.entry.arabicWord}
                    </span>
                    {card.entry.translit && (
                      <span className="text-[11px] sm:text-xs font-medium text-[#64748B]">
                        {card.entry.translit}
                      </span>
                    )}
                    {isMatched && <CheckCircle2 className="w-4 h-4 text-[#059669]" />}
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1">
                    <WordVisual
                      visual={card.entry.visual}
                      customOutline={card.entry.customOutline}
                      className="w-10 h-10 sm:w-12 sm:h-12"
                    />
                    <span className="text-xs sm:text-sm font-bold leading-tight text-center">
                      {word(card.entry.arabicWord, card.entry.french)}
                    </span>
                    {isMatched && <CheckCircle2 className="w-4 h-4 text-[#059669]" />}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      <SlidingPanel
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        title={uiTranslate("screens.memoryPairsGame.text009")}
        subtitle={uiTranslate("screens.memoryPairsGame.text010", { p0: totalPairs })}
        placement="bottom-md-right"
        widthClass="md:w-[340px]"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4">
            <div
              dir={readingDir}
              className={`h-22 rounded-xl bg-white border border-[#CBD5E1] flex items-center justify-center ${fontClass} text-2xl font-bold text-[#0284C7]`}
            >
              قَمَر
            </div>
            <div className="h-22 rounded-xl bg-white border border-[#CBD5E1] flex flex-col items-center justify-center p-2">
              <StoryIllustration id="moon" className="w-10 h-10" />
              <span className="text-xs font-bold text-[#0F172A] mt-1">{uiTranslate("screens.memoryPairsGame.text005")}</span>
            </div>
          </div>
          <p className="text-sm text-[#475569] leading-relaxed">{uiTranslate("screens.memoryPairsGame.text006")}</p>
          <button
            type="button"
            onClick={() =>
              speakFrenchAudio('inst_memory', { enabled: progress.soundEnabled })
            }
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>{uiTranslate("screens.drawAnimalsView.text011")}</span>
          </button>
        </div>
      </SlidingPanel>
    </ActivityStage>
  );
};
