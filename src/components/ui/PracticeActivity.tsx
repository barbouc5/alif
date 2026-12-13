import { useUiLocale } from '../../curriculum/UiLocaleContext';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { useProgress } from '../../context/ProgressContext';
import { resolveActiveDifficultyById, resolveToolInstanceConfig } from '../../curriculum/activityConfig';
import type { PracticeDifficulty, ResolvedPracticeConfig } from '../../curriculum/practiceConfig';
import { createPedagogicalSessionId, type PedagogicalEvent } from '../../curriculum/progressionService';
import type { PedagogicalResource } from '../../curriculum/pedagogicalResources';
import { stopSpeech } from '../../utils/soundEngine';
import { ActivityStage } from './ActivityStage';

export const practiceButton = 'min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold disabled:opacity-50';

type PracticeTool = 'writing-slate' | 'pronunciation-studio';

export function PracticeActivity({ activityId, toolId, initialDifficultyId, onBack, children }: {
  activityId: string;
  toolId: PracticeTool;
  initialDifficultyId?: string;
  onBack?: () => void;
  children: (config: ResolvedPracticeConfig, difficulty: PracticeDifficulty) => React.ReactNode;
}) {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { activeCurriculum, activeResources, resourcesReady } = useCurriculum();
  const { activePathContext } = useProgress();
  const activity = activeCurriculum.activities.find((item) => item.id === activityId);
  const resolution = useMemo(() => resolveToolInstanceConfig(activeCurriculum, activityId, {
    resources: activeResources, expectedToolId: toolId, expectedMode: 'practice',
  }), [activeCurriculum, activeResources, activityId, toolId]);
  const config = resolution.ok ? resolution.config as ResolvedPracticeConfig : null;
  const [difficultyId, setDifficultyId] = useState(initialDifficultyId);
  const difficulty = config && resolveActiveDifficultyById(
    config.difficulties, difficultyId ?? config.defaultDifficultyId, config.defaultDifficultyId
  ).difficulty;
  const waitsForAudio = config?.exerciseType === 'dictation' && !activeResources.hasBaseAudioManifest;
  return (
    <ActivityStage
      title={activity?.labelFr ?? uiTranslate("screens.practiceActivity.text001")}
      onBack={onBack}
      actions={config && difficulty && config.difficulties.length > 1 && activePathContext?.activityId !== activityId && (
        <select aria-label={uiTranslate("screens.practiceActivity.text002")} className={practiceButton} value={difficulty.id}
          onChange={(event) => setDifficultyId(event.target.value)}>
          {config.difficulties.map((preset) => <option key={preset.id} value={preset.id}>{uiLegacy(preset.labelFr)}</option>)}
        </select>
      )}
    >
      {!config?.enabled || !difficulty || waitsForAudio ? (
        <p role="status" className="p-4">
          {waitsForAudio && !resourcesReady ? uiTranslate("screens.practiceActivity.text003") : uiTranslate("screens.practiceActivity.text004")}
        </p>
      ) : (
        <div key={difficulty.id + ':' + difficulty.items.slice(0, difficulty.questionsPerSession).map((item) => item.id).join(',')}
          className={toolId === 'writing-slate' ? 'flex min-h-0 flex-1 flex-col' : 'min-h-0 flex-1 overflow-y-auto'}>
          {children(config, difficulty)}
        </div>
      )}
    </ActivityStage>
  );
}

export function PracticeText({ item, compact = false, onSlate = false }: {
  item: PedagogicalResource;
  compact?: boolean;
  onSlate?: boolean;
}) {
  const { activeLanguage } = useCurriculum();
  const size = onSlate ? 'text-[clamp(1rem,10cqw,3rem)]' :
    item.contentType === 'sentence' ? (compact ? 'text-2xl sm:text-4xl' : 'text-4xl sm:text-5xl') :
    item.contentType === 'word' ? (compact ? 'text-3xl sm:text-5xl' : 'text-5xl sm:text-7xl') :
    compact ? 'text-4xl sm:text-7xl' : 'text-7xl sm:text-8xl';
  return (
    <div lang={activeLanguage.bcp47} dir={activeLanguage.writingDirection}
      className={`${activeLanguage.typography.fontClass} ${size} ${onSlate ? 'text-slate-500/70' : 'text-slate-900'} ${compact || onSlate ? 'leading-normal' : 'leading-[1.6]'} text-center [overflow-wrap:anywhere]`}>
      {item.text}
    </div>
  );
}

export function usePracticeSession(
  toolId: PracticeTool, config: ResolvedPracticeConfig, difficulty: PracticeDifficulty
) {
  const { recordPedagogicalEvent } = useProgress();
  const [sessionId] = useState(createPedagogicalSessionId);
  const [index, setIndex] = useState(0);
  const completed = useRef(new Set<string>());
  const started = useRef(false);
  const items = useMemo(() => difficulty.items.slice(0, difficulty.questionsPerSession), [difficulty]);
  const item = items[index];
  const eventContext = { activityId: config.activityId, toolId, mode: 'practice', difficultyId: difficulty.id };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    recordPedagogicalEvent({ ...eventContext, type: 'activity_started', measurable: false });
  }, [recordPedagogicalEvent, config.activityId, difficulty.id, toolId]);

  useEffect(() => () => stopSpeech(), [item?.id]);

  function record(event: Pick<PedagogicalEvent, 'type' | 'measurable' | 'firstTry'>) {
    if (!item) return;
    recordPedagogicalEvent({ ...eventContext, resourceId: item.id, contentType: item.contentType, ...event });
  }

  function complete(measurable: boolean, reward: boolean) {
    if (!item || completed.current.has(item.id)) return;
    completed.current.add(item.id);
    recordPedagogicalEvent({
      ...eventContext, resourceId: item.id, contentType: item.contentType,
      type: 'exercise_completed', measurable, dedupeKey: `${sessionId}:practice:${item.id}`,
    }, undefined, {
      reward: reward ? { stars: difficulty.rewardStars, reason: 'Exercice terminé' } : undefined,
    });
    if (completed.current.size === items.length) {
      recordPedagogicalEvent({ ...eventContext, type: 'session_completed', measurable: false });
    }
  }

  return {
    item, index, total: items.length, record, complete,
    next: () => setIndex((current) => current === index ? current + 1 : current),
  };
}
