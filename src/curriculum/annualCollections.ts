import { resolveAnnualLessonLocation, type AnnualLesson, type AnnualPlan, type AnnualUnit } from './annualPlan';
import type { AnnualCollectionTarget, CurriculumValidationIssue } from './types';

type CollectionEntry = AnnualCollectionTarget['entries'][number];
type ResolvedEntry = CollectionEntry & { readonly unit: AnnualUnit; readonly lesson: AnnualLesson };

export function resolveAnnualCollection(
  plan: AnnualPlan | undefined,
  target: AnnualCollectionTarget,
): readonly ResolvedEntry[] | undefined {
  if (!plan || !target.entries.length) return undefined;
  const entries = target.entries.flatMap((entry) => {
    const location = resolveAnnualLessonLocation(plan, entry.lessonId);
    const unit = plan.units.find((item) => item.id === location?.unitId);
    const lesson = unit?.sequences.flatMap((sequence) => sequence.lessons).find((item) => item.id === entry.lessonId);
    return unit && lesson && (!entry.stepId || lesson.learningSteps?.some((step) => step.id === entry.stepId))
      ? [{ ...entry, unit, lesson }] : [];
  });
  return entries.length === target.entries.length ? entries : undefined;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

export function validateAnnualCollection(
  raw: Record<string, unknown>,
  path: string,
  issues: CurriculumValidationIssue[],
): AnnualCollectionTarget | null {
  const initial = issues.length;
  const error = (suffix: string, message: string) => issues.push({ code: 'INVALID_THEMES', path: path + suffix, message });
  if (Object.keys(raw).some((key) => !['kind', 'entries', 'showContextFilter'].includes(key))) {
    error('', 'Champ de collection inconnu.');
  }
  if (raw.showContextFilter !== undefined && typeof raw.showContextFilter !== 'boolean') {
    error('.showContextFilter', 'Booléen attendu.');
  }
  if (!Array.isArray(raw.entries) || raw.entries.length === 0) {
    error('.entries', 'La collection doit référencer au moins une leçon.');
    return null;
  }
  const seen = new Set<string>();
  const contexts = new Set<string>();
  raw.entries.forEach((entry: unknown, index) => {
    const prefix = `.entries[${index}]`;
    if (!isObject(entry)) {
      error(prefix, 'Objet de référence attendu.');
      return;
    }
    const entryKey = `${entry.lessonId}:${entry.stepId ?? ''}`;
    if (entry.stepId !== undefined && !isId(entry.stepId)) error(`${prefix}.stepId`, 'Identifiant d’étape invalide.');
    if (!isId(entry.lessonId) || seen.has(entryKey)) error(`${prefix}.lessonId`, 'Identifiant de leçon invalide ou répété.');
    else seen.add(entryKey);
    for (const key of Object.keys(entry)) {
      if (!['lessonId', 'stepId', 'titleFr', 'objectiveFr', 'contextIds'].includes(key)) error(`${prefix}.${key}`, 'Champ de notion inconnu.');
    }
    for (const key of ['titleFr', 'objectiveFr']) {
      if (entry[key] !== undefined && !isText(entry[key])) error(`${prefix}.${key}`, 'Texte non vide attendu.');
    }
    if (entry.contextIds !== undefined) {
      const ids = entry.contextIds;
      if (!Array.isArray(ids) || ids.length === 0 || !ids.every(isId) || new Set(ids).size !== ids.length) {
        error(`${prefix}.contextIds`, 'Liste non vide d’identifiants distincts attendue.');
      } else {
        ids.forEach((id) => contexts.add(id));
      }
    }
  });
  if (raw.showContextFilter && contexts.size < 2) error('.showContextFilter', 'Un filtre requiert au moins deux contextes.');
  return issues.length === initial ? raw as unknown as AnnualCollectionTarget : null;
}

export function checkAnnualCollectionReferences(
  plan: AnnualPlan | undefined, target: AnnualCollectionTarget, path: string, issues: CurriculumValidationIssue[],
) {
  const contexts = new Set(plan?.contexts?.map((context) => context.id));
  target.entries.forEach((entry, index) => {
    const prefix = `${path}.entries[${index}]`;
    const location = resolveAnnualLessonLocation(plan, entry.lessonId);
    if (!location) {
      issues.push({ code: 'UNKNOWN_TARGET_ANNUAL_LESSON', path: `${prefix}.lessonId`,
        message: `Leçon introuvable dans le programme annuel de ce niveau : ${entry.lessonId}.` });
    }
    if (location && entry.stepId) {
      const lesson = plan?.units.find((unit) => unit.id === location.unitId)?.sequences
        .flatMap((sequence) => sequence.lessons).find((item) => item.id === entry.lessonId);
      if (!lesson?.learningSteps?.some((step) => step.id === entry.stepId)) issues.push({ code: 'INVALID_THEMES',
        path: `${prefix}.stepId`, message: 'Étape introuvable dans la leçon référencée.' });
    }
    entry.contextIds?.forEach((id, contextIndex) => {
      if (!contexts.has(id)) issues.push({ code: 'INVALID_THEMES', path: `${prefix}.contextIds[${contextIndex}]`,
        message: `Contexte introuvable dans le programme annuel de ce niveau : ${id}.` });
    });
  });
}
