import { ANNUAL_TASK_CATALOG, isAnnualTaskKind } from './toolRegistry';
import type { ActivityConfig, CurriculumCompetencyConfig, CurriculumValidationIssue } from './types';
import { ALLOWED_ANIMAL_SHAPES, ALLOWED_PICTOGRAM_IDS, ALLOWED_STORY_IDS } from '../utils/alifWordBank';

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

export const MAX_SHORT_ANSWER_LENGTH = 180;
export const MAX_ANNUAL_WRITING_LENGTH = 1800;
export const ANNUAL_DIACRITIC_RULES = ['required', 'ignore'] as const;
export type AnnualDiacriticRule = (typeof ANNUAL_DIACRITIC_RULES)[number];

interface AnnualIllustration {
  readonly path?: string;
  readonly visualToken?: string;
  readonly altFr: string;
}

export interface AnnualSupportCard {
  readonly labelFr: string;
  readonly textAr?: string;
  readonly focusAr?: string;
  readonly audioId?: string;
  readonly audioLabelFr?: string;
  readonly illustration?: AnnualIllustration;
}

export interface AnnualSupport {
  readonly id: string;
  readonly titleFr?: string;
  readonly textAr?: string;
  readonly wordsAr?: readonly string[];
  readonly audioId?: string;
  readonly illustration?: AnnualIllustration;
  readonly cards?: readonly AnnualSupportCard[];
  readonly adultFr?: string;
}

interface AnnualTaskBase {
  readonly id: string;
  readonly competencyId: string;
  readonly promptFr: string;
  readonly promptAr?: string;
  readonly textAr?: string;
  readonly supportRef?: string;
  readonly listenToSupport?: boolean;
  readonly hintFr?: string;
  readonly evidenceRole?: 'transfer';
  readonly listening?: {
    readonly audioId?: string;
    readonly scriptAr?: string;
    readonly allowNeutralReading?: boolean;
    readonly dynamicNeedFr?: string;
  };
}

export type AnnualTask = AnnualTaskBase & (
  | { readonly kind: 'choice'; readonly options: readonly string[]; readonly correctIndex: number; readonly feedbackFr: string }
  | { readonly kind: 'ordering'; readonly tokens: readonly string[]; readonly feedbackFr: string; readonly joinTokens?: boolean }
  | { readonly kind: 'observation'; readonly criteriaFr: readonly string[]; readonly manuscript?: boolean }
  | { readonly kind: 'short-answer'; readonly answersAr: readonly string[];
      readonly diacritics: AnnualDiacriticRule; readonly feedbackFr: string; readonly allowHandwriting?: boolean }
  | { readonly kind: 'revision'; readonly criteriaFr: readonly string[] }
);

export interface AnnualAssessment {
  readonly id: string;
  readonly tasks: readonly AnnualTask[];
  readonly minCorrect: number;
}

export type AnnualLearningStep = {
  readonly id: string;
  readonly titleFr: string;
  readonly bodyFr?: string;
  readonly textAr?: string;
  readonly supportRef?: string;
} & (
  | { readonly kind: 'discover' | 'explain'; readonly focusAr?: string }
  | { readonly kind: 'demonstrate'; readonly frames: readonly string[]; readonly focusAr?: string }
  | { readonly kind: 'guided' | 'practice'; readonly taskId: string; readonly reviewStepId?: string }
);

export interface AnnualLesson {
  readonly learningSteps?: readonly AnnualLearningStep[];
  readonly id: string;
  readonly titleFr: string;
  readonly titleAr: string;
  readonly modelAr: string;
  readonly instructionFr: string;
  readonly domains: readonly AnnualDomain[];
  readonly referenceIds: readonly string[];
  readonly practice: AnnualTask;
  readonly practiceFollowUps?: readonly AnnualTask[];
  readonly assessment: AnnualAssessment;
  readonly transfer?: AnnualAssessment;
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

export interface AnnualContext {
  readonly id: string;
  readonly labelFr: string;
}

export interface AnnualPlan {
  readonly contexts?: readonly AnnualContext[];
  readonly prerequisitesFr: readonly string[];
  readonly approachFr: string;
  readonly references: readonly AnnualReference[];
  readonly supports?: readonly AnnualSupport[];
  readonly units: readonly AnnualUnit[];
  readonly diagnostic: AnnualAssessment;
  readonly finalAssessment: AnnualAssessment;
}

export type AnnualLocation = { readonly unitId?: string; readonly lessonId?: string; readonly stepId?: string };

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
      ...unit.sequences.flatMap((sequence) => sequence.lessons.flatMap((lesson) => lesson.transfer ? [lesson.assessment, lesson.transfer] : [lesson.assessment])),
      unit.assessment,
    ]),
    plan.finalAssessment,
  ];
}

export function annualTasks(plan: AnnualPlan): readonly AnnualTask[] {
  return [...annualLessons(plan).flatMap(annualPracticeTasks), ...annualAssessments(plan).flatMap((assessment) => assessment.tasks)];
}

export function annualPracticeTasks(lesson: AnnualLesson): readonly AnnualTask[] {
  return [lesson.practice, ...(lesson.practiceFollowUps ?? [])];
}

export function normalizeAnnualAnswer(value: string, diacritics: AnnualDiacriticRule): string {
  // Ignore vocalization only when the item allows it. Preserve hamza, letter shapes and punctuation.
  const normalized = value.normalize('NFC');
  const letters = diacritics === 'ignore' ? normalized.replace(/[\u064B-\u0652\u0670]/gu, '') : normalized;
  return letters.trim().replace(/\s+/gu, ' ');
}

export function matchesAnnualAnswer(
  value: string, task: Extract<AnnualTask, { kind: 'short-answer' }>
): boolean {
  const normalized = normalizeAnnualAnswer(value, task.diacritics);
  return Boolean(normalized) && task.answersAr.some(
    (answer) => normalizeAnnualAnswer(answer, task.diacritics) === normalized
  );
}

type JsonObject = Record<string, unknown>;
const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const isPositiveInteger = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0;
const knownVisualTokens = new Set([
  ...ALLOWED_ANIMAL_SHAPES.map((id) => `animal:${id}`),
  ...ALLOWED_PICTOGRAM_IDS.map((id) => `pictogram:${id}`),
  ...ALLOWED_STORY_IDS.map((id) => `story:${id}`),
]);

function isAnnualIllustration(raw: unknown): boolean {
  if (!isObject(raw) || !isText(raw.altFr)) return false;
  if (raw.visualToken !== undefined) return raw.path === undefined &&
    isText(raw.visualToken) && knownVisualTokens.has(raw.visualToken);
  return isText(raw.path) && /^visuals\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:svg|png|webp|jpg)$/i.test(raw.path);
}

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
  const supports = new Map<string, JsonObject>();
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
      fields(item, itemPath, ['promptFr'], ['promptAr', 'textAr', 'hintFr']);
      if (item.supportRef !== undefined && (!isId(item.supportRef) || !supports.has(item.supportRef))) {
        error(`${itemPath}.supportRef`, 'Support introuvable dans ce programme.');
      }
      if (item.listenToSupport !== undefined && typeof item.listenToSupport !== 'boolean') {
        error(`${itemPath}.listenToSupport`, 'Booléen attendu.');
      }
      if (item.listenToSupport === true &&
          (!isId(item.supportRef) || !isText(supports.get(item.supportRef)?.audioId) ||
           item.listening !== undefined || item.textAr !== undefined)) {
        error(`${itemPath}.listenToSupport`, 'Un support avec audio est requis, sans texte visible ni autre source sonore.');
      }
      if (item.evidenceRole !== undefined && item.evidenceRole !== 'transfer') {
        error(`${itemPath}.evidenceRole`, 'Rôle de preuve inconnu.');
      }
      if (typeof item.competencyId !== 'string' || !allowed.has(item.competencyId)) {
        error(`${itemPath}.competencyId`, 'Compétence inconnue ou hors du périmètre de cette évaluation.');
      } else {
        tracked?.add(item.competencyId);
      }
      if (item.listening !== undefined) {
        const listening = item.listening;
        if (!isObject(listening)) error(`${itemPath}.listening`, 'Objet attendu.');
        else {
          if (listening.allowNeutralReading !== undefined &&
              (typeof listening.allowNeutralReading !== 'boolean' || !isText(listening.scriptAr))) {
            error(`${itemPath}.listening.allowNeutralReading`, 'Le choix de lecture neutre requiert un script et un booléen.');
          }
          fields(listening, `${itemPath}.listening`, [], ['audioId', 'scriptAr', 'dynamicNeedFr']);
          if (!isText(listening.audioId) && !isText(listening.scriptAr)) {
            error(`${itemPath}.listening`, 'Identifiant audio ou script pour la lecture accompagnée requis.');
          }
        }
      }
      if (!isAnnualTaskKind(item.kind)) {
        error(`${itemPath}.kind`, 'Type de tâche inconnu.');
        return;
      }
      if (item.allowHandwriting !== undefined &&
          (!ANNUAL_TASK_CATALOG[item.kind].handwriting || typeof item.allowHandwriting !== 'boolean')) {
        error(`${itemPath}.allowHandwriting`, 'Option booléenne réservée aux réponses courtes.');
      }
      if (item.joinTokens !== undefined && (item.kind !== 'ordering' || typeof item.joinTokens !== 'boolean')) {
        error(`${itemPath}.joinTokens`, 'Option booléenne réservée à l’assemblage.');
      }
      if (item.manuscript !== undefined && (item.kind !== 'observation' || typeof item.manuscript !== 'boolean')) {
        error(`${itemPath}.manuscript`, 'L’ardoise de production requiert une observation manuscrite.');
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
        list(item.tokens, `${itemPath}.tokens`, (token, tokenPath) => {
          check(token, tokenPath, isText, 'Élément non vide attendu.');
        });
        fields(item, itemPath, ['feedbackFr']);
        if (!Array.isArray(item.tokens) || item.tokens.length > 8 || new Set(item.tokens).size < 2) {
          error(`${itemPath}.tokens`, 'Deux à huit éléments attendus dans l’ordre de référence.');
        }
      } else if (item.kind === 'observation' || item.kind === 'revision') {
        strings(item.criteriaFr, `${itemPath}.criteriaFr`);
      } else if (item.kind === 'short-answer') {
        const rule = item.diacritics;
        if (rule !== 'required' && rule !== 'ignore') {
          error(`${itemPath}.diacritics`, 'Politique de vocalisation attendue.');
        }
        strings(item.answersAr, `${itemPath}.answersAr`, (answer) =>
          answer.length <= MAX_SHORT_ANSWER_LENGTH && Boolean(normalizeAnnualAnswer(answer, rule === 'ignore' ? 'ignore' : 'required'))
        );
        fields(item, itemPath, ['feedbackFr']);
      }
    });
  }

  function assessment(value: unknown, path: string, allowed: Set<string>, tracked?: Set<string>, transfer = false) {
    entity(value, path, (item, itemPath) => {
      list(item.tasks, `${itemPath}.tasks`, (entry, entryPath) => {
        task(entry, entryPath, allowed, tracked);
        if (transfer && isObject(entry) && entry.evidenceRole !== 'transfer') {
          error(`${entryPath}.evidenceRole`, 'Une tâche de transfert doit produire une preuve de transfert.');
        }
      });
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
  if (raw.contexts !== undefined) list(raw.contexts, `${root}.contexts`, (value, path) => entity(value, path, (context) => {
    fields(context, path, ['labelFr']);
  }));
  if (raw.supports !== undefined) list(raw.supports, `${root}.supports`, (value, path) => entity(value, path, (support) => {
    fields(support, path, [], ['titleFr', 'textAr', 'audioId', 'adultFr']);
    if (support.wordsAr !== undefined) strings(support.wordsAr, `${path}.wordsAr`);
    const illustration = support.illustration;
    if (illustration !== undefined) check(illustration, `${path}.illustration`, isAnnualIllustration, 'Illustration statique avec alternative attendue.');
    if (support.cards !== undefined) {
      if (Array.isArray(support.cards) && support.cards.length > 4) error(`${path}.cards`, 'Prévoir au maximum quatre éléments à comparer.');
      list(support.cards, `${path}.cards`, (value, cardPath) => {
        if (!isObject(value)) return error(cardPath, 'Carte de présentation attendue.');
        fields(value, cardPath, ['labelFr'], ['textAr', 'focusAr', 'audioId', 'audioLabelFr']);
        if (value.audioLabelFr !== undefined && !isText(value.audioId)) {
          error(`${cardPath}.audioLabelFr`, 'Un libellé audio requiert un identifiant audio.');
        }
        if (value.illustration !== undefined) check(value.illustration, `${cardPath}.illustration`, isAnnualIllustration, 'Illustration statique avec alternative attendue.');
        if (value.textAr === undefined && value.illustration === undefined) error(cardPath, 'Un exemple ou une image est requis.');
        if (value.focusAr !== undefined && (!isText(value.textAr) || !isText(value.focusAr) || !value.textAr.includes(value.focusAr))) {
          error(`${cardPath}.focusAr`, 'La mise en évidence doit reprendre une partie de l’exemple.');
        }
      });
    }
    if (!isText(support.textAr) && !isText(support.audioId) && support.wordsAr === undefined &&
        illustration === undefined && support.cards === undefined) {
      error(path, 'Support sans contenu.');
    }
    if (isId(support.id)) supports.set(support.id, support);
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
        if (lesson.practiceFollowUps !== undefined) {
          list(lesson.practiceFollowUps, `${path}.practiceFollowUps`, (value, path) =>
            task(value, path, competencyIds, lessonCompetencies));
        }
        if (lesson.learningSteps !== undefined) {
          const practiceIds = new Set<string>();
          for (const item of [lesson.practice, ...(Array.isArray(lesson.practiceFollowUps) ? lesson.practiceFollowUps : [])]) {
            if (isObject(item) && isId(item.id)) practiceIds.add(item.id);
          }
          const seen = new Set<string>();
          const models = new Set<string>();
          list(lesson.learningSteps, `${path}.learningSteps`, (value, stepPath) => {
            if (!isObject(value)) return error(stepPath, 'Étape attendue.');
            fields(value, stepPath, ['titleFr'], ['bodyFr', 'textAr', 'focusAr']);
            if (!isId(value.id) || seen.has(value.id)) error(`${stepPath}.id`, 'Identifiant d’étape invalide ou réutilisé dans la leçon.');
            if (value.supportRef !== undefined && (!isId(value.supportRef) || !supports.has(value.supportRef))) {
              error(`${stepPath}.supportRef`, 'Support introuvable dans ce programme.');
            }
            const isTask = value.kind === 'guided' || value.kind === 'practice';
            const isModel = value.kind === 'discover' || value.kind === 'explain' || value.kind === 'demonstrate';
            const allowed = ['id', 'kind', 'titleFr', 'bodyFr', 'textAr', 'supportRef',
              ...(isTask ? ['taskId', 'reviewStepId'] : ['focusAr']),
              ...(value.kind === 'demonstrate' ? ['frames'] : [])];
            Object.keys(value).filter((key) => !allowed.includes(key)).forEach((key) => error(`${stepPath}.${key}`, 'Champ non admis pour ce type d’étape.'));
            if (isTask) {
              if (!isId(value.taskId) || !practiceIds.has(value.taskId)) error(`${stepPath}.taskId`, 'Tâche d’entraînement introuvable dans cette leçon.');
              if (value.reviewStepId !== undefined && (!isId(value.reviewStepId) || !models.has(value.reviewStepId))) {
                error(`${stepPath}.reviewStepId`, 'L’aide doit être une étape de présentation antérieure de cette leçon.');
              }
            } else if (!isModel) error(`${stepPath}.kind`, 'Type d’étape inconnu.');
            else if (value.kind === 'demonstrate') {
              list(value.frames, `${stepPath}.frames`, (frame, framePath) => check(frame, framePath, isText, 'Exemple non vide attendu.'));
              if (Array.isArray(value.frames) && (value.frames.length < 2 || value.frames.length > 6)) error(`${stepPath}.frames`, 'Prévoir deux à six temps de démonstration.');
            } else if (!value.bodyFr && !value.textAr && !value.supportRef) error(stepPath, 'Présentation sans contenu.');
            if (isId(value.id)) {
              seen.add(value.id);
              if (isModel) models.add(value.id);
            }
          });
        }
        assessment(lesson.assessment, `${path}.assessment`, lessonCompetencies, assessed);
        if (lesson.transfer !== undefined) assessment(lesson.transfer, `${path}.transfer`, lessonCompetencies, undefined, true);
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
