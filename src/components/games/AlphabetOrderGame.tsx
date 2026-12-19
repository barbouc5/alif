import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { PedagogicalFeedback, useSupervisorSpeech } from '../ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../../curriculum/progressionService';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lightbulb,
  RotateCcw,
  Shuffle,
  SlidersHorizontal,
  Star,
  Volume2,
} from 'lucide-react';
import { ArabicLetter } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import {
  resolveActiveDifficultyById,
  resolveAlphabetOrderConfig,
  resolveToolInstanceConfig,
  type ResolvedAlphabetOrderConfig,
} from '../../curriculum/activityConfig';
import type { ActivityInstanceId } from '../../curriculum/types';
import {
  playSoundEffect,
  speakArabicText,
  stopSpeech,
} from '../../utils/soundEngine';
import { ActivityStage } from '../ui/ActivityStage';
import { SlidingPanel } from '../ui/SlidingPanel';

type BoardState = 'ORDERED' | 'SHUFFLED' | 'SOLVED';

interface AlphabetOrderGameProps {
  activityId?: ActivityInstanceId;
  initialDifficultyId?: string;
  onBack: () => void;
}

function derangedShuffle(items: readonly ArabicLetter[]): ArabicLetter[] {
  if (items.length <= 1) return [...items];
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  const allOrdered = copy.every((item, idx) => item.id === items[idx].id);
  if (allOrdered && copy.length >= 2) {
    [copy[0], copy[copy.length - 1]] = [copy[copy.length - 1], copy[0]];
  }
  return copy;
}

export const AlphabetOrderGame: React.FC<AlphabetOrderGameProps> = ({
  activityId,
  initialDifficultyId,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { speakFrenchAudio } = useSupervisorSpeech();
  const { progress, recordPedagogicalEvent } = useProgress();
  const [progressSessionId] = useState(createPedagogicalSessionId);
  const { activeCurriculum, activeLanguage, activeResources } = useCurriculum();

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveToolInstanceConfig(activeCurriculum, activityId, {
            resources: activeResources,
            expectedToolId: 'sequence-ordering',
            expectedMode: 'default',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedAlphabetOrderConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedAlphabetOrderConfig;
    }
    return resolveAlphabetOrderConfig(activeCurriculum, undefined, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);

  const resolvedInitialGroupId = useMemo(
    () =>
      resolveActiveDifficultyById(
        config.difficulties,
        initialDifficultyId ?? config.defaultDifficultyId,
        config.defaultDifficultyId
      ).difficulty.id,
    [config.difficulties, config.defaultDifficultyId, initialDifficultyId]
  );

  const [selectedGroupId, setSelectedGroupId] = useState<string>(resolvedInitialGroupId);
  const activeGroup = useMemo(
    () =>
      resolveActiveDifficultyById(
        config.difficulties,
        selectedGroupId,
        config.defaultDifficultyId
      ).difficulty,
    [config.difficulties, selectedGroupId, config.defaultDifficultyId]
  );

  const [boardState, setBoardState] = useState<BoardState>('ORDERED');
  const [tiles, setTiles] = useState<ArabicLetter[]>(() => [...activeGroup.letters]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [moves, setMoves] = useState(0);
  const [showNames, setShowNames] = useState(true);
  const [earnedStars, setEarnedStars] = useState(0);
  const [isOptionsOpen, setIsOptionsOpen] = useState(false);

  const prevConfigSignatureRef = useRef<string>(config.configSignature);
  const aoRunIdRef = useRef(1);
  const lastModel = useRef<Promise<void> | undefined>(undefined);

  useEffect(() => {
    if (!isInstanceUnavailable) {
      recordPedagogicalEvent({
        type: 'activity_started',
        activityId: config.activityId,
        toolId: 'sequence-ordering',
        mode: 'default',
        difficultyId: activeGroup.id,
        measurable: true,
      });
    }
    return () => stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Clean reset whenever active curriculum configuration changes
  useEffect(() => {
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    stopSpeech();
    const defaultGroup = resolveActiveDifficultyById(
      config.difficulties,
      resolvedInitialGroupId,
      config.defaultDifficultyId
    ).difficulty;
    setSelectedGroupId(defaultGroup.id);
    setTiles([...defaultGroup.letters]);
    setBoardState('ORDERED');
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves(0);
    setEarnedStars(0);
  }, [config.configSignature, config.defaultDifficultyId, config.difficulties, resolvedInitialGroupId]);

  useEffect(() => {
    if (!initialDifficultyId) return;
    const nextGroup = resolveActiveDifficultyById(
      config.difficulties,
      initialDifficultyId,
      config.defaultDifficultyId
    ).difficulty;
    setSelectedGroupId(nextGroup.id);
    setTiles([...nextGroup.letters]);
    setBoardState('ORDERED');
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves(0);
    setEarnedStars(0);
  }, [config.defaultDifficultyId, config.difficulties, initialDifficultyId]);

  const expectedOrder = activeGroup.letters;

  const correctCount = useMemo(() => {
    return tiles.reduce(
      (acc, tile, idx) => (tile.id === expectedOrder[idx]?.id ? acc + 1 : acc),
      0
    );
  }, [tiles, expectedOrder]);

  const handleRangeChange = (nextGroupId: string) => {
    const nextGroup = resolveActiveDifficultyById(
      config.difficulties,
      nextGroupId,
      config.defaultDifficultyId
    ).difficulty;
    setSelectedGroupId(nextGroup.id);
    setTiles([...nextGroup.letters]);
    setBoardState('ORDERED');
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves(0);
    setEarnedStars(0);
    setIsOptionsOpen(false);
    playSoundEffect('pop', progress.soundEnabled);
  };

  const handleShuffle = () => {
    aoRunIdRef.current += 1;
    setTiles(derangedShuffle(expectedOrder));
    setBoardState('SHUFFLED');
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves(0);
    setEarnedStars(0);
    playSoundEffect('pop', progress.soundEnabled);
    if (!isInstanceUnavailable) {
      recordPedagogicalEvent({
        type: 'activity_started',
        activityId: config.activityId,
        toolId: 'sequence-ordering',
        mode: 'default',
        difficultyId: activeGroup.id,
        measurable: true,
      });
    }
  };

  const handleResetOrdered = () => {
    setTiles([...expectedOrder]);
    setBoardState('ORDERED');
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves(0);
    setEarnedStars(0);
    setIsOptionsOpen(false);
    playSoundEffect('pop', progress.soundEnabled);
  };

  const applySwap = (idxA: number, idxB: number) => {
    if (idxA === idxB || boardState !== 'SHUFFLED') return;

    const next = [...tiles];
    [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
    setTiles(next);
    setSelectedIdx(null);
    setDragIdx(null);
    setMoves((m) => m + 1);

    const isAllSolved = next.every((tile, i) => tile.id === expectedOrder[i].id);
    if (isAllSolved) {
      const reward = activeGroup.rewardStars;
      setBoardState('SOLVED');
      setEarnedStars(reward);
      playSoundEffect('fanfare', progress.soundEnabled);
      recordPedagogicalEvent({
        type: 'answer_correct',
        activityId: config.activityId,
        toolId: 'sequence-ordering',
        mode: 'default',
        difficultyId: activeGroup.id,
        firstTry: moves === 0,
        measurable: true,
      });
      recordPedagogicalEvent({
        type: 'exercise_completed',
        activityId: config.activityId,
        toolId: 'sequence-ordering',
        mode: 'default',
        difficultyId: activeGroup.id,
        measurable: true,
        dedupeKey: `${progressSessionId}:ao_ex_${config.activityId}_${activeGroup.id}_${aoRunIdRef.current}`,
      });
      recordPedagogicalEvent({
        type: 'session_completed',
        activityId: config.activityId,
        toolId: 'sequence-ordering',
        mode: 'default',
        difficultyId: activeGroup.id,
        score: expectedOrder.length,
        total: expectedOrder.length,
        measurable: true,
        dedupeKey: `${progressSessionId}:ao_sess_${config.activityId}_${activeGroup.id}_${aoRunIdRef.current}`,
      }, config.schoolLevelId, { reward: { stars: reward, reason: activeGroup.id === 'all' ? 'Tout l’alphabet arabe remis dans le bon ordre !' : 'Tableau d’alphabet remis en ordre !', countGame: true } });
      return;
    }

    const placedACorrectly = next[idxA].id === expectedOrder[idxA].id;
    const placedBCorrectly = next[idxB].id === expectedOrder[idxB].id;
    if (placedACorrectly || placedBCorrectly) {
      playSoundEffect('success', progress.soundEnabled);
      recordPedagogicalEvent({
        type: 'answer_correct',
        activityId: config.activityId,
        toolId: 'sequence-ordering',
        mode: 'default',
        difficultyId: activeGroup.id,
        resourceId: placedACorrectly ? next[idxA].id : next[idxB].id,
        contentType: 'letter',
        measurable: true,
      });
    } else {
      playSoundEffect('pop', progress.soundEnabled);
      recordPedagogicalEvent({
        type: 'answer_incorrect',
        activityId: config.activityId,
        toolId: 'sequence-ordering',
        mode: 'default',
        difficultyId: activeGroup.id,
        measurable: true,
      });
    }
  };

  const handleTileClick = (idx: number) => {
    const clickedTile = tiles[idx];
    if (!clickedTile) return;

    lastModel.current = new Promise(resolve => speakArabicText(clickedTile.arabicName, {
      enabled: progress.soundEnabled, style: 'letter', onEnd: resolve, onError: () => resolve(),
    }));

    if (boardState !== 'SHUFFLED') return;

    if (selectedIdx === null) {
      setSelectedIdx(idx);
    } else if (selectedIdx === idx) {
      setSelectedIdx(null);
    } else {
      applySwap(selectedIdx, idx);
    }
  };

  const handleHint = () => {
    if (boardState !== 'SHUFFLED') return;
    const wrongSlotIdx = tiles.findIndex((tile, idx) => tile.id !== expectedOrder[idx].id);
    if (wrongSlotIdx === -1) return;

    const neededLetterId = expectedOrder[wrongSlotIdx].id;
    const currentPosOfNeeded = tiles.findIndex((tile) => tile.id === neededLetterId);
    if (currentPosOfNeeded !== -1) {
      recordPedagogicalEvent({
        type: 'hint_used',
        activityId: config.activityId,
        toolId: 'sequence-ordering',
        mode: 'default',
        difficultyId: activeGroup.id,
        resourceId: neededLetterId,
        contentType: 'letter',
        measurable: true,
      });
      lastModel.current = new Promise(resolve => speakArabicText(expectedOrder[wrongSlotIdx].arabicName, {
        enabled: progress.soundEnabled, style: 'letter', onEnd: resolve, onError: () => resolve(),
      }));
      applySwap(wrongSlotIdx, currentPosOfNeeded);
    }
  };

  const progressPercent = Math.round((correctCount / Math.max(1, expectedOrder.length)) * 100);
  const currentRangeLabel = activeGroup.labelFr;
  const isFullAlphabet = expectedOrder.length > 7;

  useReportPedagogicalExercise({
    difficultyId: activeGroup.id, contentType: 'letter', interaction: 'order', outcome: boardState === 'SOLVED' ? 'correct' : undefined,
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
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.alphabetOrderGame.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const baseSubtitle = `${currentRangeLabel} · ${correctCount}/${expectedOrder.length}`;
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
            onClick={handleShuffle}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold rounded-xl transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <Shuffle className="w-4 h-4 shrink-0" />
            <span>{uiTranslate("screens.alphabetOrderGame.text002")}</span>
          </button>

          {boardState === 'SHUFFLED' && (
            <button
              type="button"
              onClick={handleHint}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-bold rounded-xl transition-colors whitespace-nowrap active:scale-[0.98]"
            >
              <Lightbulb className="w-4 h-4 text-[#D97706] shrink-0" />
              <span className="hidden sm:inline">{uiTranslate("actions.hint")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsOptionsOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={isOptionsOpen}
            className="min-h-[44px] px-3 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] hover:bg-[#BAE6FD]/60 text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>{uiTranslate("screens.alphabetOrderGame.text003")}</span>
          </button>
        </>
      }
    >
      <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-3xl p-2.5 sm:p-4 flex flex-col gap-2.5">
        {/* Compact Status / Progress Strip */}
        {boardState === 'SOLVED' ? (
          <div className="shrink-0 px-3.5 py-2 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
              <span className="text-xs sm:text-sm font-bold text-[#065F46] truncate">
                <PedagogicalFeedback kind="success" afterModel={lastModel.current} spokenKey={earnedStars ? 'enc_game_complete' : 'bravo'}
                  text={`Bravo ! Alphabet rangé en ${moves} échanges !`} />
              </span>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#A7F3D0] text-xs font-bold text-[#D97706] tabular-nums shrink-0">
              <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D97706]" />
              +{earnedStars}
            </span>
          </div>
        ) : (
          <div className="shrink-0 flex items-center gap-3 px-1">
            <div className="flex-1 h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#059669] transition-transform duration-200 origin-left"
                style={{
                  transform: `scaleX(${boardState === 'ORDERED' ? 1 : progressPercent / 100})`,
                }}
              />
            </div>
            <span className="text-xs font-bold text-[#475569] tabular-nums whitespace-nowrap">
              {boardState === 'ORDERED'
                ? uiTranslate("screens.alphabetOrderGame.text006")
                : selectedIdx !== null
                ? uiTranslate("screens.alphabetOrderGame.text007", { p0: tiles[selectedIdx]?.nameFr })
                : uiTranslate("screens.alphabetOrderGame.text008", { p0: progressPercent, p1: moves })}
            </span>
          </div>
        )}

        {/* RTL Alphabet Grid sized to never overflow Fire 7 */}
        <div
          dir={activeLanguage.readingDirection}
          className={`grid gap-1.5 sm:gap-2 ${
            isFullAlphabet
              ? 'flex-1 min-h-0 grid-cols-4 md:grid-cols-7 grid-rows-7 md:grid-rows-4'
              : 'grid-cols-4 md:grid-cols-7 auto-rows-[88px] sm:auto-rows-[108px] my-auto'
          }`}
        >
          {tiles.map((tile, idx) => {
            const expectedLetter = expectedOrder[idx];
            const isInRightPlace = tile.id === expectedLetter?.id;
            const isSelected = selectedIdx === idx;
            const isDragging = dragIdx === idx;
            const showCorrectHighlight =
              (boardState === 'SHUFFLED' || boardState === 'SOLVED') && isInRightPlace;

            return (
              <button
                key={`${idx}_${tile.id}`}
                type="button"
                draggable={boardState === 'SHUFFLED'}
                onDragStart={() => {
                  if (boardState !== 'SHUFFLED') return;
                  setDragIdx(idx);
                }}
                onDragOver={(e) => {
                  if (boardState === 'SHUFFLED') e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== idx) {
                    applySwap(dragIdx, idx);
                  }
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
                onClick={() => handleTileClick(idx)}
                className={`relative min-h-0 rounded-xl sm:rounded-2xl border-2 px-1 py-1 sm:p-1.5 flex flex-col items-center justify-between transition-transform duration-150 active:scale-95 ${
                  isSelected
                    ? 'bg-[#E0F2FE] border-[#0284C7] ring-2 ring-[#0284C7]/30 text-[#0369A1]'
                    : showCorrectHighlight
                    ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                    : isDragging
                    ? 'opacity-50 bg-[#F8FAFC] border-[#0284C7]'
                    : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
                }`}
              >
                <div className="w-full flex items-center justify-between text-[10px] font-bold tabular-nums leading-none">
                  <span className={isSelected ? 'text-[#0284C7]' : 'text-[#64748B]'}>
                    {expectedLetter?.order}
                  </span>
                  {showCorrectHighlight && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" aria-label={uiTranslate("screens.alphabetOrderGame.text009")} />
                  )}
                </div>

                <span className={`${activeLanguage.typography.fontClass} text-2xl sm:text-3xl leading-none`}>
                  {tile.letter}
                </span>

                <span
                  className="text-[10px] sm:text-[11px] font-semibold truncate max-w-full text-[#475569] leading-none"
                  dir="ltr"
                >
                  {showNames ? uiLegacy(tile.nameFr) : isSelected ? uiTranslate("screens.alphabetOrderGame.text010") : '···'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <SlidingPanel
        isOpen={isOptionsOpen}
        onClose={() => setIsOptionsOpen(false)}
        title={uiTranslate("screens.alphabetOrderGame.text011")}
        subtitle={uiTranslate("screens.alphabetOrderGame.text012", { p0: activeGroup.startOrder, p1: activeGroup.endOrder })}
        placement="bottom-md-right"
        widthClass="md:w-[360px]"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#64748B] uppercase tracking-wide">{uiTranslate("screens.alphabetOrderGame.text004")}</p>
            <div className="grid grid-cols-1 gap-2">
              {config.difficulties.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleRangeChange(opt.id)}
                  className={`min-h-[46px] px-4 py-2 rounded-xl border-2 text-left text-sm font-bold transition-colors ${
                    activeGroup.id === opt.id
                      ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A] hover:bg-[#EEF2F6]'
                  }`}
                >
                  {uiLegacy(opt.labelFr)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setShowNames((s) => !s)}
              className="w-full min-h-[46px] px-4 py-2 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-sm font-bold text-[#0F172A] flex items-center justify-between"
            >
              <span>{showNames ? uiTranslate("screens.alphabetOrderGame.text013") : uiTranslate("screens.alphabetOrderGame.text014")}</span>
              {showNames ? (
                <EyeOff className="w-4 h-4 text-[#64748B]" />
              ) : (
                <Eye className="w-4 h-4 text-[#0284C7]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleResetOrdered}
              className="w-full min-h-[46px] px-4 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-sm font-bold text-[#0F172A] flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{uiTranslate("screens.alphabetOrderGame.text005")}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                speakFrenchAudio('inst_alphabet_order', { enabled: progress.soundEnabled })
              }
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-xs font-bold text-[#0369A1] flex items-center justify-center gap-2"
            >
              <Volume2 className="w-4 h-4" />
              <span>{uiTranslate("screens.drawAnimalsView.text011")}</span>
            </button>
          </div>
        </div>
      </SlidingPanel>
    </ActivityStage>
  );
};
