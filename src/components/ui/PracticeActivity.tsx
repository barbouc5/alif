import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { useProgress } from '../../context/ProgressContext';
import { resolveActiveDifficultyById, resolveToolInstanceConfig } from '../../curriculum/activityConfig';
import type { PracticeDifficulty, ResolvedPracticeConfig } from '../../curriculum/practiceConfig';
import type { PedagogicalEvent } from '../../curriculum/progressionService';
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
      title={activity?.labelFr ?? 'Exercice'}
      onBack={onBack}
      actions={config && difficulty && config.difficulties.length > 1 && activePathContext?.activityId !== activityId && (
        <select aria-label="Difficulté" className={practiceButton} value={difficulty.id}
          onChange={(event) => setDifficultyId(event.target.value)}>
          {config.difficulties.map((preset) => <option key={preset.id} value={preset.id}>{preset.labelFr}</option>)}
        </select>
      )}
    >
      {!config?.enabled || !difficulty || waitsForAudio ? (
        <p role="status" className="p-4">
          {waitsForAudio && !resourcesReady ? 'Chargement des audios…' : 'Cet exercice est indisponible.'}
        </p>
      ) : (
        <div key={difficulty.id + ':' + difficulty.items.slice(0, difficulty.questionsPerSession).map((item) => item.id).join(',')} className="min-h-0 flex-1 overflow-y-auto">
          {children(config, difficulty)}
        </div>
      )}
    </ActivityStage>
  );
}

export function PracticeText({ item, subdued = false }: { item: PedagogicalResource; subdued?: boolean }) {
  const { activeLanguage } = useCurriculum();
  const size = item.contentType === 'sentence' ? 'text-4xl sm:text-5xl' :
    item.contentType === 'word' ? 'text-5xl sm:text-7xl' : 'text-7xl sm:text-8xl';
  return (
    <div lang={activeLanguage.bcp47} dir={activeLanguage.writingDirection}
      className={`${activeLanguage.typography.fontClass} ${size} ${subdued ? 'text-slate-500/70' : 'text-slate-900'} leading-[1.6] text-center break-words`}>
      {item.text}
    </div>
  );
}

export function usePracticeSession(
  toolId: PracticeTool, config: ResolvedPracticeConfig, difficulty: PracticeDifficulty
) {
  const { recordPedagogicalEvent, awardStars } = useProgress();
  const [index, setIndex] = useState(0);
  const completed = useRef(new Set<string>());
  const started = useRef(false);
  const rewarded = useRef(new Set<string>());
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
    if (!item) return;
    if (reward && !rewarded.current.has(item.id)) {
      rewarded.current.add(item.id);
      if (difficulty.rewardStars > 0) awardStars(difficulty.rewardStars, 'Exercice terminé');
    }
    if (completed.current.has(item.id)) return;
    completed.current.add(item.id);
    record({ type: 'exercise_completed', measurable });
    if (completed.current.size === items.length) {
      recordPedagogicalEvent({ ...eventContext, type: 'session_completed', measurable: false });
    }
  }

  return {
    item, index, total: items.length, record, complete,
    next: () => setIndex((current) => current === index ? current + 1 : current),
  };
}
