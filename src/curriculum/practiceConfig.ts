import { VOCAL_CRITERIA, type VocalContentType, type VocalCriterion } from './languages/linguisticAdapter';
import { MAX_VOCAL_RECORDING_MS } from './vocalDuration';
import type { CurriculumResourceBundle } from './curriculumResourceLoader';
import { resolveStaticResourceAudio, type PedagogicalResource, type ResolvedResourceSet } from './pedagogicalResources';
import type { ActivityConfig, ActivityDifficultyConfig, PedagogicalExerciseType } from './types';

export interface PracticeDifficulty {
  readonly id: string;
  readonly labelFr: string;
  readonly items: readonly PedagogicalResource[];
  readonly questionsPerSession: number;
  readonly rewardStars: number;
  readonly showModel: boolean;
  readonly showGuide: boolean;
  readonly audioEnabled: boolean;
  readonly instructionFr?: string;
  readonly evaluationCriterion?: VocalCriterion;
  readonly maxRecordingMs: number;
}

export interface ResolvedPracticeConfig {
  readonly activityId: string;
  readonly enabled: boolean;
  readonly labelFr: string;
  readonly descriptionFr?: string;
  readonly exerciseType: PedagogicalExerciseType;
  readonly defaultDifficultyId: string;
  readonly difficulties: readonly PracticeDifficulty[];
}

export function resolvePracticeDifficulty(
  activity: ActivityConfig,
  difficulty: ActivityDifficultyConfig,
  set: ResolvedResourceSet | null,
  resources: CurriculumResourceBundle
): PracticeDifficulty {
  const params = { ...activity.params, ...difficulty.params };
  const min = Number(params.minLetters ?? 1);
  const max = Number(params.maxLetters ?? 120);
  const audioEnabled = params.audioEnabled !== false;
  const items = (set?.items ?? []).filter((item) => {
    const length = item.baseLetterCount ?? 0;
    if (length < min || length > max) return false;
    if (activity.exerciseType === 'complete') {
      return item.slateItemIds?.some((id) => resources.completeSlateById.has(id));
    }
    if (activity.exerciseType === 'dictation') {
      if (item.contentType === 'letter' && item.id !== item.letterIds[0]) return false;
      return !resources.hasBaseAudioManifest || Boolean(resolveStaticResourceAudio(item.audioKeys, resources));
    }
    return true;
  });

  return {
    id: difficulty.id,
    labelFr: difficulty.labelFr,
    items,
    questionsPerSession: Number(params.questionsPerSession ?? activity.questionsPerSession ?? 5),
    rewardStars: Number(params.rewardStars ?? activity.rewardStars ?? 0),
    showModel: params.showModel !== false,
    showGuide: params.showGuide !== false,
    audioEnabled,
    instructionFr: typeof params.instructionFr === 'string' ? params.instructionFr.trim() : undefined,
    evaluationCriterion: (params.evaluationCriterion ?? VOCAL_CRITERIA[set?.definition.contentType as VocalContentType]) as VocalCriterion | undefined,
    maxRecordingMs: Number(params.maxRecordingMs ?? MAX_VOCAL_RECORDING_MS),
  };
}

export function resolvePracticeConfig(
  activity: ActivityConfig,
  set: ResolvedResourceSet | null,
  resources: CurriculumResourceBundle
): ResolvedPracticeConfig {
  return {
    activityId: activity.id,
    enabled: activity.enabled,
    labelFr: activity.labelFr,
    exerciseType: activity.exerciseType!,
    defaultDifficultyId: activity.defaultDifficultyId ?? activity.difficulties[0].id,
    difficulties: activity.difficulties.map((difficulty) =>
      resolvePracticeDifficulty(activity, difficulty, set, resources)
    ),
  };
}
