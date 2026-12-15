/**
 * Read-Only Offline Pedagogical Snapshot Service (ALIF-TOOLS-05 / ALIF-TUTOR Foundation).
 *
 * Purely deterministic and 100% offline:
 * - Reads active curriculum JSON, resolved common resource library, and persisted `LevelProgress`.
 * - Zero Gemini / LLM / network calls.
 * - Never invents mastery thresholds or penalizes technical failures.
 */

import type { LevelProgress } from '../context/progressStorage';
import { FRENCH_PHRASE_MAP, type FrenchAudioPhrase } from '../data/frenchAudioPhrases';
import { annualTasks } from './annualPlan';
import type { CurriculumResourceBundle } from './curriculumResourceLoader';
import { resolveCurriculumLearningPaths, type ResolvedLearningPath } from './learningPaths';
import {
  buildCommonPedagogicalLibrary,
  resolveActivityResourceSetId,
  type PedagogicalResource,
} from './pedagogicalResources';
import {
  computeCompetencyProgressReport,
  createEmptyLevelPedagogicalProgress,
  getStatusLabelFr,
  type ActivityPedagogicalStats,
  type CompetencyProgressReport,
  type ResourcePedagogicalStats,
} from './progressionService';
import type {
  ActivityInstanceId,
  PedagogicalContentType,
  SchoolLevelId,
  ValidatedCurriculum,
} from './types';
import { normalizeActivityToolBinding, type ToolId } from './toolRegistry';
import companion from './resources/instructions/fr/companion.json';

/** Current exercise facts kept in memory by the activity, independent of the historical snapshot. */
export interface ActivePedagogicalExercise {
  readonly difficultyId?: string;
  readonly resourceId?: string;
  readonly contentType?: PedagogicalContentType;
  readonly interaction?: string;
  readonly instructionFr?: string;
  readonly instructionAudioBlocked?: boolean;
  readonly microphoneActive?: boolean;
  readonly outcome?: 'correct' | 'incorrect' | 'practiced' | 'uncertain' | 'not-evaluated' | 'technical';
}

export interface ActivePedagogicalContext extends ActivePedagogicalExercise {
  readonly schoolLevelId: SchoolLevelId;
  readonly languageId: string;
  readonly disciplineId?: string;
  readonly activityId: ActivityInstanceId;
  readonly toolId: ToolId;
  readonly mode: string;
  readonly resourceSetId?: string;
  readonly exerciseType?: string;
  readonly competencyIds: readonly string[];
  readonly objectiveIds: readonly string[];
  readonly path?: { readonly pathId: string; readonly stepId: string; readonly difficultyId?: string };
}

export function buildActivePedagogicalContext(
  curriculum: ValidatedCurriculum,
  activityId: ActivityInstanceId | null,
  exercise: ActivePedagogicalExercise,
  path?: { readonly pathId: string; readonly stepId: string; readonly activityId: string; readonly difficultyId?: string } | null,
): ActivePedagogicalContext | null {
  const activity = curriculum.activities.find((item) => item.id === activityId && item.enabled);
  if (!activity) return null;
  const binding = normalizeActivityToolBinding(activity);
  if (!binding.valid) return null;
  const competencies = (curriculum.competencies ?? []).filter((item) =>
    item.implemented && item.activityIds.includes(activity.id));
  const discipline = curriculum.disciplines?.find((item) => item.id === activity.disciplineId);
  return {
    ...exercise,
    schoolLevelId: curriculum.metadata.id,
    languageId: discipline?.languageId ?? curriculum.metadata.languageId ?? 'ar',
    disciplineId: discipline?.id ?? curriculum.metadata.defaultDisciplineId,
    activityId: activity.id,
    toolId: binding.toolId,
    mode: binding.mode,
    exerciseType: activity.exerciseType,
    resourceSetId: resolveActivityResourceSetId(activity),
    competencyIds: competencies.map((item) => item.id),
    objectiveIds: [...new Set(competencies.flatMap((item) => item.objectiveId ? [item.objectiveId] : []))],
    ...(path?.activityId === activity.id ? {
      path: { pathId: path.pathId, stepId: path.stepId, difficultyId: path.difficultyId },
    } : {}),
  };
}

interface CompanionProfile {
  readonly instructionFr?: string;
  readonly instructionAudio?: string;
  readonly hintFr: string;
}

const companionProfiles: Partial<Record<string, CompanionProfile>> = companion.profiles;
const frenchPhrases: Partial<Record<string, FrenchAudioPhrase>> = FRENCH_PHRASE_MAP;

/** Read-only presentation of the current exercise from bundled text and audio references. */
export function resolvePedagogicalCompanion(context: ActivePedagogicalContext) {
  const variant = `${context.toolId}/${context.mode}`;
  const scenario = context.interaction ?? context.exerciseType;
  const profile: CompanionProfile = (scenario && companionProfiles[`${variant}/${scenario}`]) ||
    companionProfiles[variant] || companionProfiles[context.toolId] || companion.fallback;
  const audioPhrase = profile.instructionAudio ? frenchPhrases[profile.instructionAudio] : undefined;
  const instructionFr = context.instructionFr || profile.instructionFr || audioPhrase?.text || companion.fallback.instructionFr;
  const instructionAudio = !context.instructionAudioBlocked &&
    audioPhrase?.category === 'instruction' && audioPhrase.text === instructionFr
    ? audioPhrase.id : undefined;
  const encouragementFr = context.outcome === 'correct' ? FRENCH_PHRASE_MAP.enc_bravo_1.text
    : context.outcome === 'incorrect' ? FRENCH_PHRASE_MAP.retry_1.text
    : context.outcome ? companion.neutralEncouragementFr : undefined;

  return { instructionFr, instructionAudio, hintFr: profile.hintFr, encouragementFr };
}

export interface TutorActivitySummary {
  readonly activityId: ActivityInstanceId;
  readonly labelFr: string;
  readonly toolId: string;
  readonly mode: string;
  readonly enabled: boolean;
  readonly resourceSetId?: string;
  readonly stats: ActivityPedagogicalStats | null;
}

export interface TutorResourceObservation {
  readonly resourceId: string;
  readonly contentType?: PedagogicalContentType;
  readonly labelFr: string;
  readonly text?: string;
  readonly stats: ResourcePedagogicalStats;
  readonly firstTryRate: number | null;
}

export interface TutorLearningPathSummary {
  readonly pathId: string;
  readonly titleFr: string;
  readonly descriptionFr?: string;
  readonly completedRequiredCount: number;
  readonly totalRequiredCount: number;
  readonly completionRatio: number;
  readonly isStarted: boolean;
  readonly isCompleted: boolean;
  readonly nextStepId?: string;
  readonly nextStepLabelFr?: string;
}

export interface TutorSharedLibrarySummary {
  readonly totalResources: number;
  readonly countsByContentType: Readonly<Record<PedagogicalContentType, number>>;
  readonly resourceSetIds: readonly string[];
}

export interface TutorStrengthsAndNeeds {
  readonly masteredResources: readonly TutorResourceObservation[];
  readonly resourcesToConsolidate: readonly TutorResourceObservation[];
  readonly activitiesToConsolidate: readonly TutorActivitySummary[];
  readonly masteredCompetenciesCount: number;
  readonly toConsolidateCompetenciesCount: number;
  readonly notEvaluatedCompetenciesCount: number;
}

export interface TutorPedagogicalSnapshot {
  readonly generatedAt: string;
  readonly schoolLevelId: SchoolLevelId;
  readonly curriculumCode: string;
  readonly curriculumLabelFr: string;
  readonly languageId: string;
  readonly globalSummary: {
    readonly masteredLettersCount: number;
    readonly gamesPlayed: number;
    readonly totalSessionsStarted: number;
    readonly totalSessionsCompleted: number;
    readonly totalAttemptsCount: number;
    readonly totalErrorsCount: number;
    readonly totalEventsRecorded: number;
    readonly lastEventAt?: string;
  };
  readonly competencies: readonly CompetencyProgressReport[];
  readonly activities: readonly TutorActivitySummary[];
  readonly learningPaths: readonly TutorLearningPathSummary[];
  readonly strengthsAndNeeds: TutorStrengthsAndNeeds;
  readonly sharedLibrarySummary: TutorSharedLibrarySummary;
}

function summarizeResource(
  stats: ResourcePedagogicalStats,
  byId: ReadonlyMap<string, PedagogicalResource>
): TutorResourceObservation {
  const res = byId.get(stats.resourceId);
  const firstTryRate =
    stats.attemptsCount > 0 ? stats.firstTrySuccessCount / stats.attemptsCount : null;
  const labelFr =
    res?.translationFr ??
    (res?.contentType === 'number' && typeof res.numberValue === 'number'
      ? `Nombre ${res.numberValue}`
      : res?.text ?? stats.resourceId);
  return {
    resourceId: stats.resourceId,
    ...(stats.contentType ? { contentType: stats.contentType } : {}),
    labelFr,
    ...(res?.text ? { text: res.text } : {}),
    stats,
    firstTryRate,
  };
}

export function buildTutorPedagogicalSnapshot(
  curriculum: ValidatedCurriculum,
  resources: CurriculumResourceBundle,
  levelProgress: LevelProgress | null | undefined,
  options?: { readonly now?: string; readonly gamesPlayed?: number }
): TutorPedagogicalSnapshot {
  const generatedAt = options?.now ?? new Date().toISOString();
  const ped = levelProgress?.pedagogical ?? createEmptyLevelPedagogicalProgress();
  const library = buildCommonPedagogicalLibrary(
    resources,
    curriculum.metadata.languageId ?? 'ar'
  );
  const competencies = computeCompetencyProgressReport(curriculum, ped);
  const resolvedPaths: readonly ResolvedLearningPath[] = resolveCurriculumLearningPaths(
    curriculum,
    ped
  );

  const activities: TutorActivitySummary[] = curriculum.activities.flatMap((act) => {
    const binding = normalizeActivityToolBinding(act);
    if (!binding.valid) return [];
    return [{
      activityId: act.id,
      labelFr: act.labelFr,
      toolId: binding.toolId,
      mode: binding.mode,
      enabled: act.enabled,
      resourceSetId: resolveActivityResourceSetId(act),
      stats: ped.byActivity[act.id] ?? null,
    }];
  });

  const learningPaths: TutorLearningPathSummary[] = resolvedPaths.map((rp) => ({
    pathId: rp.config.id,
    titleFr: rp.config.labelFr,
    ...(rp.config.descriptionFr ? { descriptionFr: rp.config.descriptionFr } : {}),
    completedRequiredCount: rp.completedRequiredCount,
    totalRequiredCount: rp.totalRequiredCount,
    completionRatio: rp.completionRatio,
    isStarted: rp.isStarted,
    isCompleted: rp.isCompleted,
    ...(rp.nextStep ? { nextStepId: rp.nextStep.step.id, nextStepLabelFr: rp.nextStep.labelFr } : {}),
  }));

  const allResourceStats = Object.values(ped.byResource);
  const masteredResources = allResourceStats
    .filter((r) => r.attemptsCount >= 2 && r.firstTrySuccessCount === r.attemptsCount && r.errorsCount === 0)
    .sort((a, b) => b.firstTrySuccessCount - a.firstTrySuccessCount)
    .slice(0, 12)
    .map((r) => summarizeResource(r, library.byId));

  const resourcesToConsolidate = allResourceStats
    .filter(
      (r) =>
        r.errorsCount > 0 &&
        (r.attemptsCount === 0 || r.firstTrySuccessCount / r.attemptsCount < 0.75)
    )
    .sort((a, b) => b.errorsCount - a.errorsCount)
    .slice(0, 12)
    .map((r) => summarizeResource(r, library.byId));

  const activitiesToConsolidate = activities.filter((a) => {
    const s = a.stats;
    if (!s || s.attemptsCount < 2) return false;
    const totalCorrect = s.firstTrySuccessCount + s.multiTrySuccessCount;
    return totalCorrect / s.attemptsCount < 0.7;
  });

  let totalSessionsStarted = 0;
  let totalSessionsCompleted = 0;
  let totalAttemptsCount = 0;
  let totalErrorsCount = 0;
  for (const actStats of Object.values(ped.byActivity)) {
    totalSessionsStarted += actStats.sessionsStarted;
    totalSessionsCompleted += actStats.sessionsCompleted;
    totalAttemptsCount += actStats.attemptsCount;
    totalErrorsCount += actStats.errorsCount;
  }
  if (curriculum.annualPlan && ped.byAnnualTask) {
    for (const task of annualTasks(curriculum.annualPlan)) {
      const evidence = ped.byAnnualTask[task.id];
      if (!evidence) continue;
      totalAttemptsCount += evidence.attempts;
      totalErrorsCount += evidence.attempts - evidence.correct;
    }
  }

  const countsByContentType: Record<PedagogicalContentType, number> = {
    letter: library.letters.length,
    syllable: library.syllables.length,
    word: library.words.length,
    sentence: library.sentences.length,
    number: library.numbers.length,
    text: 0,
  };

  return {
    generatedAt,
    schoolLevelId: curriculum.metadata.id,
    curriculumCode: curriculum.metadata.code,
    curriculumLabelFr: curriculum.metadata.labelFr,
    languageId: curriculum.metadata.languageId ?? 'ar',
    globalSummary: {
      masteredLettersCount: levelProgress?.masteredLetterIds.length ?? 0,
      gamesPlayed: options?.gamesPlayed ?? 0,
      totalSessionsStarted,
      totalSessionsCompleted,
      totalAttemptsCount,
      totalErrorsCount,
      totalEventsRecorded: ped.totalEventsRecorded,
      ...(ped.lastEventAt ? { lastEventAt: ped.lastEventAt } : {}),
    },
    competencies,
    activities,
    learningPaths,
    strengthsAndNeeds: {
      masteredResources,
      resourcesToConsolidate,
      activitiesToConsolidate,
      masteredCompetenciesCount: competencies.filter((c) => c.status === 'mastered').length,
      toConsolidateCompetenciesCount: competencies.filter((c) => c.status === 'to_consolidate').length,
      notEvaluatedCompetenciesCount: competencies.filter((c) => c.status === 'not_evaluated').length,
    },
    sharedLibrarySummary: {
      totalResources: library.allResources.length,
      countsByContentType,
      resourceSetIds: (curriculum.resourceSets ?? []).map((rs) => rs.id),
    },
  };
}

export function formatCompetencyStatusLineFr(report: CompetencyProgressReport): string {
  return `${report.labelFr} : ${getStatusLabelFr(report.status)} — ${report.reasonFr}`;
}
