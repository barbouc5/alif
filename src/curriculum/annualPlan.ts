import type { ActivityConfig, CurriculumCompetencyConfig, CurriculumValidationIssue } from './types';

export interface AnnualReference {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  readonly section: string;
}

export const ANNUAL_DOMAINS = [
  'listening', 'speaking', 'reading', 'writing', 'vocabulary', 'pronunciation',
  'spelling', 'grammar', 'morphology', 'text-comprehension', 'communication', 'assessment',
] as const;
export type AnnualDomain = (typeof ANNUAL_DOMAINS)[number];

interface AnnualTaskBase {
  readonly id: string;
  readonly competencyId: string;
  readonly promptFr: string;
  readonly promptAr?: string;
  readonly textAr?: string;
  readonly listening?: {
    readonly audioId?: string;
    readonly scriptAr?: string;
    readonly dynamicNeedFr?: string;
  };
}

export type AnnualTask = AnnualTaskBase & (
  | { readonly kind: 'choice'; readonly options: readonly string[]; readonly correctIndex: number; readonly feedbackFr: string }
  | { readonly kind: 'ordering'; readonly tokens: readonly string[]; readonly feedbackFr: string }
  | { readonly kind: 'observation'; readonly criteriaFr: readonly string[] }
);

export interface AnnualAssessment {
  readonly id: string;
  readonly tasks: readonly AnnualTask[];
  readonly minCorrect: number;
}

export interface AnnualLesson {
  readonly id: string;
  readonly titleFr: string;
  readonly titleAr: string;
  readonly modelAr: string;
  readonly instructionFr: string;
  readonly domains: readonly AnnualDomain[];
  readonly referenceIds: readonly string[];
  readonly practice: AnnualTask;
  readonly assessment: AnnualAssessment;
  readonly remediationFr: string;
  readonly activityIds?: readonly string[];
}

export interface AnnualUnit {
  readonly id: string;
  readonly titleFr: string;
  readonly titleAr: string;
  readonly objectiveFr: string;
  readonly weeks: number;
  readonly sequences: readonly { readonly id: string; readonly titleFr: string; readonly lessons: readonly AnnualLesson[] }[];
  readonly assessment: AnnualAssessment;
}

export interface AnnualPlan {
  readonly prerequisitesFr: readonly string[];
  readonly approachFr: string;
  readonly references: readonly AnnualReference[];
  readonly units: readonly AnnualUnit[];
  readonly diagnostic: AnnualAssessment;
  readonly finalAssessment: AnnualAssessment;
}

export type AnnualLocation = { readonly unitId?: string; readonly lessonId?: string };

export function resolveAnnualLessonLocation(
  plan: AnnualPlan | undefined,
  lessonId: string,
): { readonly unitId: string; readonly lessonId: string } | undefined {
  const unit = plan?.units.find((item) =>
    item.sequences.some((sequence) => sequence.lessons.some((lesson) => lesson.id === lessonId))
  );
  return unit ? { unitId: unit.id, lessonId } : undefined;
}

export const ANNUAL_ASSESSMENT_PATH = 'annual-assessments';

export function annualLessons(plan: AnnualPlan): readonly AnnualLesson[] {
  return plan.units.flatMap((unit) => unit.sequences.flatMap((sequence) => sequence.lessons));
}

export function annualAssessments(plan: AnnualPlan): readonly AnnualAssessment[] {
  return [
    plan.diagnostic,
    ...plan.units.flatMap((unit) => [
      ...unit.sequences.flatMap((sequence) => sequence.lessons.map((lesson) => lesson.assessment)),
      unit.assessment,
    ]),
    plan.finalAssessment,
  ];
}

export function annualTasks(plan: AnnualPlan): readonly AnnualTask[] {
  return [...annualLessons(plan).map((lesson) => lesson.practice), ...annualAssessments(plan).flatMap((assessment) => assessment.tasks)];
}

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const isPositiveInteger = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0;

export function validateAnnualPlan(
  raw: unknown,
  competencies: readonly CurriculumCompetencyConfig[],
  activities: readonly ActivityConfig[],
  issues: CurriculumValidationIssue[],
): AnnualPlan | undefined {
  if (raw === undefined) return undefined;
  const initialIssueCount = issues.length;
  const ids = new Set<string>();
  const referenceIds = new Set<string>();
  const competencyIds = new Set(competencies.filter((competency) => competency.implemented).map((competency) => competency.id));
  const activityIds = new Set(activities.filter((activity) => activity.enabled).map((activity) => activity.id));
  const taught = new Set<string>();
  const assessed = new Set<string>();
  const error = (path: string, message: string) => issues.push({ code: 'INVALID_ANNUAL_PLAN', path, message });

  function check(value: unknown, path: string, predicate: (value: unknown) => boolean, expected: string) {
    if (!predicate(value)) error(path, expected);
  }

  function fields(object: JsonObject, path: string, required: readonly string[], optional: readonly string[] = []) {
    for (const key of required) check(object[key], `${path}.${key}`, isText, 'Texte obligatoire.');
    for (const key of optional) {
      if (object[key] !== undefined) check(object[key], `${path}.${key}`, isText, 'Texte non vide attendu.');
    }
  }

  function list(value: unknown, path: string, visit: (value: unknown, path: string) => void) {
    if (!Array.isArray(value) || value.length === 0) {
      error(path, 'Liste non vide attendue.');
      return;
    }
    value.forEach((item, index) => visit(item, `${path}[${index}]`));
  }

  function strings(value: unknown, path: string, valid: (item: string) => boolean = () => true) {
    const seen = new Set<string>();
    list(value, path, (item, itemPath) => {
      if (!isText(item) || !valid(item) || seen.has(item)) error(itemPath, 'Valeur invalide, inconnue ou dupliquée.');
      if (isText(item)) seen.add(item);
    });
  }

  function entity(value: unknown, path: string, visit: (object: JsonObject, path: string) => void) {
    if (!isObject(value)) {
      error(path, 'Objet attendu.');
      return;
    }
    if (!isId(value.id) || ids.has(value.id)) error(`${path}.id`, 'Identifiant invalide ou dupliqué.');
    if (isId(value.id)) ids.add(value.id);
    visit(value, path);
  }

  function task(value: unknown, path: string, allowed: Set<string>, tracked?: Set<string>) {
    entity(value, path, (item, itemPath) => {
      fields(item, itemPath, ['promptFr'], ['promptAr', 'textAr']);
      if (typeof item.competencyId !== 'string' || !allowed.has(item.competencyId)) {
        error(`${itemPath}.competencyId`, 'Compétence inconnue ou hors du périmètre de cette évaluation.');
      } else {
        tracked?.add(item.competencyId);
      }
      if (item.listening !== undefined) {
        const listening = item.listening;
        if (!isObject(listening)) error(`${itemPath}.listening`, 'Objet attendu.');
        else {
          fields(listening, `${itemPath}.listening`, [], ['audioId', 'scriptAr', 'dynamicNeedFr']);
          if (!isText(listening.audioId) && !isText(listening.scriptAr)) {
            error(`${itemPath}.listening`, 'Identifiant audio ou script pour la lecture accompagnée requis.');
          }
        }
      }
      if (item.kind === 'choice') {
        strings(item.options, `${itemPath}.options`);
        fields(item, itemPath, ['feedbackFr']);
        if (!Array.isArray(item.options) || item.options.length < 2 || item.options.length > 6 ||
          typeof item.correctIndex !== 'number' || !Number.isInteger(item.correctIndex) ||
          item.correctIndex < 0 || item.correctIndex >= item.options.length) {
          error(`${itemPath}.correctIndex`, 'Index de réponse valide parmi 2 à 6 choix requis.');
        }
      } else if (item.kind === 'ordering') {
        strings(item.tokens, `${itemPath}.tokens`);
        fields(item, itemPath, ['feedbackFr']);
        if (!Array.isArray(item.tokens) || item.tokens.length < 2 || item.tokens.length > 8) {
          error(`${itemPath}.tokens`, 'Deux à huit éléments attendus dans l’ordre de référence.');
        }
      } else if (item.kind === 'observation') {
        strings(item.criteriaFr, `${itemPath}.criteriaFr`);
      } else {
        error(`${itemPath}.kind`, 'Type de tâche inconnu.');
      }
    });
  }

  function assessment(value: unknown, path: string, allowed: Set<string>, tracked?: Set<string>) {
    entity(value, path, (item, itemPath) => {
      list(item.tasks, `${itemPath}.tasks`, (entry, entryPath) => task(entry, entryPath, allowed, tracked));
      if (!isPositiveInteger(item.minCorrect) || !Array.isArray(item.tasks) || item.minCorrect > item.tasks.length) {
        error(`${itemPath}.minCorrect`, 'Seuil compris entre 1 et le nombre de tâches.');
      }
    });
  }

  const root = '$.annualPlan';
  if (!isObject(raw)) {
    error(root, 'Objet attendu.');
    return undefined;
  }
  fields(raw, root, ['approachFr']);
  strings(raw.prerequisitesFr, `${root}.prerequisitesFr`);
  list(raw.references, `${root}.references`, (value, path) => entity(value, path, (reference) => {
    fields(reference, path, ['title', 'section']);
    check(reference.url, `${path}.url`, (url) => isText(url) && /^https:\/\/[^\s/]+(?:[/?#]|$)/.test(url), 'URL HTTPS attendue.');
    if (isId(reference.id)) referenceIds.add(reference.id);
  }));
  list(raw.units, `${root}.units`, (value, path) => entity(value, path, (unit) => {
    const unitCompetencies = new Set<string>();
    fields(unit, path, ['titleFr', 'titleAr', 'objectiveFr']);
    check(unit.weeks, `${path}.weeks`, isPositiveInteger, 'Nombre de semaines entier et positif.');
    list(unit.sequences, `${path}.sequences`, (value, path) => entity(value, path, (sequence) => {
      fields(sequence, path, ['titleFr']);
      list(sequence.lessons, `${path}.lessons`, (value, path) => entity(value, path, (lesson) => {
        fields(lesson, path, ['titleFr', 'titleAr', 'modelAr', 'instructionFr', 'remediationFr']);
        strings(lesson.domains, `${path}.domains`, (id) => ANNUAL_DOMAINS.some((domain) => domain === id));
        strings(lesson.referenceIds, `${path}.referenceIds`, (id) => referenceIds.has(id));
        if (lesson.activityIds !== undefined) strings(lesson.activityIds, `${path}.activityIds`, (id) => activityIds.has(id));
        const lessonCompetencies = new Set<string>();
        task(lesson.practice, `${path}.practice`, competencyIds, lessonCompetencies);
        assessment(lesson.assessment, `${path}.assessment`, lessonCompetencies, assessed);
        for (const id of lessonCompetencies) {
          taught.add(id);
          unitCompetencies.add(id);
        }
      }));
    }));
    const reviewed = new Set<string>();
    assessment(unit.assessment, `${path}.assessment`, unitCompetencies, reviewed);
    for (const id of unitCompetencies) {
      if (!reviewed.has(id)) error(`${path}.assessment`, `Compétence absente du bilan de l’unité : ${id}.`);
    }
  }));
  assessment(raw.diagnostic, `${root}.diagnostic`, taught);
  assessment(raw.finalAssessment, `${root}.finalAssessment`, taught);
  for (const id of taught) {
    if (!assessed.has(id)) error(root, `Compétence sans évaluation formative : ${id}.`);
  }
  return issues.length === initialIssueCount ? raw as unknown as AnnualPlan : undefined;
}
