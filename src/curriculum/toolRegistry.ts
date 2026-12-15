/**
 * Central Pedagocial Tool Registry & Instance Binding Contract (ALIF-TOOLS-01).
 *
 * Cleanly separates four distinct concepts without mutating curriculum JSON files:
 *   1. Pedagogical Tool (`ToolId`)       — reusable technical engine capability (9 tools).
 *   2. Activity Instance (`activity.id`) — curriculum-declared exercise slot (unique per program).
 *   3. Pedagogical Mode (`mode`)         — declared behavior variant supported by a tool.
 *   4. School Program (`curriculum.json`)— selects, parameterizes, and binds tool instances.
 *
 * Pure TypeScript module: zero React imports, zero network I/O, zero circular runtime deps.
 */

import type { ActivityConfig, ActivityDifficultyParamValue, ActivityId } from './types';

export const KNOWN_TOOL_IDS = [
  'lexical-explorer',
  'qcm-recognition',
  'tile-assembly',
  'pair-matching',
  'sequence-ordering',
  'writing-slate',
  'creative-canvas',
  'number-explorer',
  'pronunciation-studio',
] as const;

export type ToolId = (typeof KNOWN_TOOL_IDS)[number];

// Annual tasks are embedded interactions. They can reuse a tool without launching
// an activity instance or creating a second route, session or competence record.
export const ANNUAL_TASK_CATALOG = {
  choice: { sharedTool: 'qcm-recognition', handwriting: false },
  ordering: { sharedTool: 'tile-assembly', handwriting: false },
  'short-answer': { sharedTool: null, handwriting: true },
  observation: { sharedTool: null, handwriting: false },
  revision: { sharedTool: null, handwriting: false },
} as const satisfies Record<string, { sharedTool: ToolId | null; handwriting: boolean }>;

export function isAnnualTaskKind(value: unknown): value is keyof typeof ANNUAL_TASK_CATALOG {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ANNUAL_TASK_CATALOG, value);
}


export type ToolKind = 'explorer' | 'exercise' | 'game' | 'creative' | 'oral';

export interface ToolModeDefinition {
  readonly id: string;
  readonly labelFr: string;
  readonly descriptionFr: string;
  readonly legacyActivityId?: ActivityId;
}

export interface ToolCapabilities {
  readonly supportsDifficulties: boolean;
  readonly requiresDifficulties: boolean;
  readonly supportsLetterFilter: boolean;
  readonly supportsLexicalFilter: boolean;
  readonly supportsDynamicEnrichment: boolean;
  readonly supportsCustomSessionCount: boolean;
  readonly supportsCustomChoices: boolean;
  readonly supportsMultipleInstances: boolean;
}

export interface ToolDefinition {
  readonly id: ToolId;
  readonly labelFr: string;
  readonly kind: ToolKind;
  readonly implemented: boolean;
  readonly defaultMode: string;
  readonly modes: readonly ToolModeDefinition[];
  readonly legacyActivityIds: readonly ActivityId[];
  readonly capabilities: ToolCapabilities;
  readonly limitations: string;
  readonly configContractSummary: string;
}

export const TOOL_REGISTRY: Readonly<Record<ToolId, ToolDefinition>> = {
  'lexical-explorer': {
    id: 'lexical-explorer',
    labelFr: 'Explorateur lexical & alphabétique',
    kind: 'explorer',
    implemented: true,
    defaultMode: 'default',
    modes: [
      {
        id: 'default',
        labelFr: 'Exploration par lettres',
        descriptionFr: 'Découverte des lettres, formes contextuelles, voyelles courtes et mots associés.',
        legacyActivityId: 'alphabet',
      },
    ],
    legacyActivityIds: ['alphabet'],
    capabilities: {
      supportsDifficulties: false,
      requiresDifficulties: false,
      supportsLetterFilter: true,
      supportsLexicalFilter: false,
      supportsDynamicEnrichment: true,
      supportsCustomSessionCount: false,
      supportsCustomChoices: false,
      supportsMultipleInstances: true,
    },
    limitations:
      'Centré sur les lettres arabes (ARABIC_LETTERS); requiert au moins 1 identifiant de lettre valide.',
    configContractSummary:
      'params.allowedLetterIds? (CSV), usesDynamicEnrichment?, consumesDynamicCache?',
  },
  'qcm-recognition': {
    id: 'qcm-recognition',
    labelFr: 'Reconnaissance QCM audio-visuelle',
    kind: 'game',
    implemented: true,
    defaultMode: 'default',
    modes: [
      {
        id: 'default',
        labelFr: 'Lettres isolées & chapitres',
        descriptionFr: 'Reconnaissance auditive de lettres arabes parmi 2 à 6 choix.',
        legacyActivityId: 'letter-hunt',
      },
      {
        id: 'syllables-and-forms',
        labelFr: 'Syllabes & formes contextuelles',
        descriptionFr: 'Discrimination auditive/visuelle de syllabes vocalisées et formes contextuelles.',
      },
    ],
    legacyActivityIds: ['letter-hunt'],
    capabilities: {
      supportsDifficulties: false,
      requiresDifficulties: false,
      supportsLetterFilter: true,
      supportsLexicalFilter: false,
      supportsDynamicEnrichment: true,
      supportsCustomSessionCount: true,
      supportsCustomChoices: true,
      supportsMultipleInstances: true,
    },
    limitations:
      '2 <= choicesCount <= 6 et choicesCount <= nombre de lettres autorisées; highScoreThreshold dans [1..questionsPerSession].',
    configContractSummary:
      'questionsPerSession?, rewardStars?, params.{allowedLetterIds?, choicesCount?, focusMode?, preferConfusableDistractors?, supportsChapterFilter?, retryRewardStars?, highScoreThreshold?, highScoreBonusStars?, standardBonusStars?}',
  },
  'tile-assembly': {
    id: 'tile-assembly',
    labelFr: 'Assemblage de tuiles de mots',
    kind: 'game',
    implemented: true,
    defaultMode: 'default',
    modes: [
      {
        id: 'default',
        labelFr: 'Construction de mots vocalisés',
        descriptionFr: 'Reconstitution de mots arabes à partir de tuiles de lettres avec distracteurs optionnels.',
        legacyActivityId: 'word-builder',
      },
    ],
    legacyActivityIds: ['word-builder'],
    capabilities: {
      supportsDifficulties: true,
      requiresDifficulties: true,
      supportsLetterFilter: true,
      supportsLexicalFilter: true,
      supportsDynamicEnrichment: true,
      supportsCustomSessionCount: true,
      supportsCustomChoices: false,
      supportsMultipleInstances: true,
    },
    limitations:
      'difficulties requis (>= 1); 2 <= minWordLetters <= maxWordLetters <= 10; 0 <= distractorCount <= 6; au moins 1 mot éligible.',
    configContractSummary:
      'questionsPerSession?, rewardStars?, defaultDifficultyId?, difficulties[].params.{includeDistractors?, distractorCount}, params.{allowedLetterIds?, allowedLexicalIds?, minWordLetters?, maxWordLetters?, completionBonusStars?}',
  },
  'pair-matching': {
    id: 'pair-matching',
    labelFr: 'Association de paires mot-image',
    kind: 'game',
    implemented: true,
    defaultMode: 'memory-flip',
    modes: [
      {
        id: 'memory-flip',
        labelFr: 'Mémo cartes retournées',
        descriptionFr: 'Jeu de mémoire par retournement de paires image/mot avec seuil de coups rapides.',
        legacyActivityId: 'memory',
      },
      {
        id: 'drag-and-drop',
        labelFr: 'Coffre glisser-déposer',
        descriptionFr: 'Association par glisser-déposer de mots illustrés vers des coffres à récompenses aléatoires bornées.',
        legacyActivityId: 'treasure-chest',
      },
    ],
    legacyActivityIds: ['memory', 'treasure-chest'],
    capabilities: {
      supportsDifficulties: true,
      requiresDifficulties: false,
      supportsLetterFilter: false,
      supportsLexicalFilter: true,
      supportsDynamicEnrichment: true,
      supportsCustomSessionCount: false,
      supportsCustomChoices: false,
      supportsMultipleInstances: true,
    },
    limitations:
      'memory-flip: 2 <= pairsCount <= 10 et fastMovesThreshold >= pairsCount. drag-and-drop: difficulties (>= 1) requis avec 2 <= pairsCount <= 12 et rewardStarsMin <= rewardStarsMax. Visuels distincts suffisants requis.',
    configContractSummary:
      'memory-flip: params.{pairsCount?, fastMovesThreshold?, fastRewardStars?, standardRewardStars?, allowedLexicalIds?}. drag-and-drop: defaultDifficultyId?, difficulties[].params.{pairsCount|wordsCount}, params.{rewardStarsMin?, rewardStarsMax?, allowedLexicalIds?}',
  },
  'sequence-ordering': {
    id: 'sequence-ordering',
    labelFr: 'Mise en ordre séquentiel',
    kind: 'game',
    implemented: true,
    defaultMode: 'default',
    modes: [
      {
        id: 'default',
        labelFr: 'Ordre alphabétique par plages ou sous-ensembles',
        descriptionFr: 'Reconstitution de séquences ordonnées de lettres arabes (plages startOrder..endOrder ou letterIds explicites).',
        legacyActivityId: 'alphabet-order',
      },
    ],
    legacyActivityIds: ['alphabet-order'],
    capabilities: {
      supportsDifficulties: true,
      requiresDifficulties: true,
      supportsLetterFilter: false,
      supportsLexicalFilter: false,
      supportsDynamicEnrichment: false,
      supportsCustomSessionCount: false,
      supportsCustomChoices: false,
      supportsMultipleInstances: true,
    },
    limitations:
      'difficulties requis (>= 1); chaque groupe requiert soit letterIds (>= 2 lettres valides) soit 1 <= startOrder < endOrder <= 28.',
    configContractSummary:
      'defaultDifficultyId?, difficulties[].params.{letterIds? | (startOrder, endOrder), rewardStars?}',
  },
  'writing-slate': {
    id: 'writing-slate',
    labelFr: 'Ardoise de tracé guidé',
    kind: 'exercise',
    implemented: true,
    defaultMode: 'isolated-trace',
    modes: [
      {
        id: 'isolated-trace',
        labelFr: 'Tracé de lettre isolée',
        descriptionFr: 'Reproduction guidée du geste graphique d’une lettre arabe isolée sur ardoise.',
        legacyActivityId: 'calligraphy',
      },
      {
        id: 'word-gap-trace',
        labelFr: 'Lettre manquante dans un mot',
        descriptionFr: 'Tracé contextuel de la lettre manquante (initiale, médiane ou finale) dans un mot vocalisé.',
        legacyActivityId: 'draw-missing-letter',
      },
      { id: 'practice', labelFr: 'Écriture sur ardoise', descriptionFr: 'Tracé, copie, mot à trou ou dictée.', legacyActivityId: 'calligraphy' },
    ],
    legacyActivityIds: ['calligraphy', 'draw-missing-letter'],
    capabilities: {
      supportsDifficulties: true,
      requiresDifficulties: false,
      supportsLetterFilter: true,
      supportsLexicalFilter: false,
      supportsDynamicEnrichment: true,
      supportsCustomSessionCount: true,
      supportsCustomChoices: false,
      supportsMultipleInstances: true,
    },
    limitations:
      'La pratique compte la réalisation sans reconnaissance manuscrite. La dictée exige un modèle audio statique.',
    configContractSummary:
      'practice : resourceSetId, exerciseType, difficulties, questionsPerSession?, rewardStars?. Modes historiques : allowedLetterIds?, allowedSlateIds? (word-gap-trace).',
  },
  'creative-canvas': {
    id: 'creative-canvas',
    labelFr: 'Atelier de dessin guidé',
    kind: 'creative',
    implemented: true,
    defaultMode: 'default',
    modes: [
      {
        id: 'default',
        labelFr: 'Dessin d’animaux & vocabulaire',
        descriptionFr: 'Dessin libre ou guidé associé aux lettres et modèles animaliers.',
        legacyActivityId: 'draw-animals',
      },
    ],
    legacyActivityIds: ['draw-animals'],
    capabilities: {
      supportsDifficulties: false,
      requiresDifficulties: false,
      supportsLetterFilter: true,
      supportsLexicalFilter: false,
      supportsDynamicEnrichment: true,
      supportsCustomSessionCount: false,
      supportsCustomChoices: false,
      supportsMultipleInstances: true,
    },
    limitations:
      'Requiert >= 1 lettre valide; si allowedAnimalIds est fourni, tous les IDs doivent exister dans animal-drawing-bank.',
    configContractSummary:
      'rewardStars?, params.{allowedLetterIds?, allowedAnimalIds?}',
  },
  'number-explorer': {
    id: 'number-explorer',
    labelFr: 'Explorateur & exercices numériques',
    kind: 'explorer',
    implemented: true,
    defaultMode: 'default',
    modes: [
      {
        id: 'default',
        labelFr: 'Découverte, QCM et dénombrement [0..100]',
        descriptionFr: 'Exploration audio-visuelle des nombres arabes, reconnaissance et comptage par plages configurées.',
        legacyActivityId: 'numbers',
      },
    ],
    legacyActivityIds: ['numbers'],
    capabilities: {
      supportsDifficulties: true,
      requiresDifficulties: true,
      supportsLetterFilter: false,
      supportsLexicalFilter: false,
      supportsDynamicEnrichment: false,
      supportsCustomSessionCount: false,
      supportsCustomChoices: true,
      supportsMultipleInstances: true,
    },
    limitations:
      'difficulties requis (>= 1); 0 <= min <= max <= 100; 2 <= choicesCount <= 6 et choicesCount <= (max - min + 1).',
    configContractSummary:
      'rewardStars?, defaultDifficultyId?, params.{continuousCycles?, choicesCount?}, difficulties[].params.{min, max, choicesCount?, rewardStars?, titleFr?, rangeLabelFr?}',
  },
  'pronunciation-studio': {
    id: 'pronunciation-studio',
    labelFr: 'Studio d’évaluation vocale',
    kind: 'oral',
    implemented: true,
    defaultMode: 'letter',
    modes: [
      {
        id: 'letter',
        labelFr: 'Prononciation de lettres',
        descriptionFr: 'Évaluation orale de la prononciation des lettres arabes.',
        legacyActivityId: 'vocal',
      },
      {
        id: 'practice',
        labelFr: 'Entraînement oral',
        descriptionFr: 'Prononciation ou lecture de ressources choisies dans le programme.',
        legacyActivityId: 'vocal',
      },
    ],
    legacyActivityIds: ['vocal'],
    capabilities: {
      supportsDifficulties: true,
      requiresDifficulties: false,
      supportsLetterFilter: true,
      supportsLexicalFilter: false,
      supportsDynamicEnrichment: false,
      supportsCustomSessionCount: true,
      supportsCustomChoices: false,
      supportsMultipleInstances: true,
    },
    limitations:
      'Évaluation orale indicative, réservée au mode Live avec autorisation. Le mode Local permet de pratiquer.',
    configContractSummary: 'practice : resourceSetId, exerciseType, difficulties, params.{instructionFr?, evaluationCriterion?, maxRecordingMs?}. Mode letter : allowedLetterIds?, targetType? ("letter").',
  },
};

export const TOOL_DEFINITIONS: readonly ToolDefinition[] = KNOWN_TOOL_IDS.map(
  (id) => TOOL_REGISTRY[id]
);

export const IMPLEMENTED_TOOL_IDS: ReadonlySet<ToolId> = new Set<ToolId>(
  TOOL_DEFINITIONS.filter((tool) => tool.implemented).map((tool) => tool.id)
);

/**
 * Single centralized backward-compatibility mapping between the 11 historical `ActivityId`
 * identifiers and the 9 generic `(ToolId, mode)` pairs.
 */
export const LEGACY_ACTIVITY_MAP: Readonly<
  Record<ActivityId, { readonly toolId: ToolId; readonly mode: string }>
> = {
  alphabet: { toolId: 'lexical-explorer', mode: 'default' },
  'letter-hunt': { toolId: 'qcm-recognition', mode: 'default' },
  'word-builder': { toolId: 'tile-assembly', mode: 'default' },
  memory: { toolId: 'pair-matching', mode: 'memory-flip' },
  'treasure-chest': { toolId: 'pair-matching', mode: 'drag-and-drop' },
  'alphabet-order': { toolId: 'sequence-ordering', mode: 'default' },
  calligraphy: { toolId: 'writing-slate', mode: 'isolated-trace' },
  'draw-missing-letter': { toolId: 'writing-slate', mode: 'word-gap-trace' },
  'draw-animals': { toolId: 'creative-canvas', mode: 'default' },
  numbers: { toolId: 'number-explorer', mode: 'default' },
  vocal: { toolId: 'pronunciation-studio', mode: 'letter' },
};

const TOOL_ID_SET = new Set<string>(KNOWN_TOOL_IDS);

export function isToolId(value: unknown): value is ToolId {
  return typeof value === 'string' && TOOL_ID_SET.has(value);
}

export function isLegacyActivityId(value: unknown): value is ActivityId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LEGACY_ACTIVITY_MAP, value);
}

export function getToolDefinition(toolId: string): ToolDefinition | null {
  return isToolId(toolId) ? TOOL_REGISTRY[toolId] : null;
}

export function isToolImplemented(toolId: string): boolean {
  const def = getToolDefinition(toolId);
  return Boolean(def?.implemented);
}

export function getSupportedToolModes(toolId: string): readonly string[] {
  const def = getToolDefinition(toolId);
  return def ? def.modes.map((m) => m.id) : [];
}

export function isToolModeSupported(toolId: string, mode: string): boolean {
  const def = getToolDefinition(toolId);
  if (!def) return false;
  return def.modes.some((m) => m.id === mode);
}

export type ToolBindingFailureCode =
  | 'MISSING_TOOL_ID'
  | 'UNKNOWN_TOOL_ID'
  | 'UNSUPPORTED_TOOL_MODE'
  | 'INCOMPATIBLE_TOOL_BINDING';

export type NormalizedToolBindingResult =
  | {
      readonly valid: true;
      readonly toolId: ToolId;
      readonly mode: string;
      readonly bindingSource: 'explicit' | 'legacy-id';
      readonly legacyActivityId?: ActivityId;
    }
  | {
      readonly valid: false;
      readonly code: ToolBindingFailureCode;
      readonly pathSuffix: '.toolId' | '.mode' | '';
      readonly message: string;
    };

export interface NormalizedActivityConfig extends ActivityConfig {
  readonly resolvedToolId: ToolId;
  readonly resolvedMode: string;
  readonly bindingSource: 'explicit' | 'legacy-id';
}

/**
 * Pure in-memory normalization of an activity declaration into `(toolId, mode)`.
 * Never mutates input objects or rewrites JSON files on disk.
 */
export function normalizeActivityToolBinding(raw: {
  readonly id?: unknown;
  readonly toolId?: unknown;
  readonly mode?: unknown;
  readonly params?: Readonly<Record<string, ActivityDifficultyParamValue | unknown>>;
}): NormalizedToolBindingResult {
  const rawId = raw.id;
  const legacyMatch = isLegacyActivityId(rawId) ? LEGACY_ACTIVITY_MAP[rawId] : null;

  let resolvedToolId: ToolId;
  let bindingSource: 'explicit' | 'legacy-id';
  let defaultModeForInstance: string;

  if (raw.toolId !== undefined) {
    if (!isToolId(raw.toolId)) {
      return {
        valid: false,
        code: 'UNKNOWN_TOOL_ID',
        pathSuffix: '.toolId',
        message: `Outil pédagogique inconnu "${String(raw.toolId ?? '')}". Outils supportés : ${KNOWN_TOOL_IDS.join(', ')}.`,
      };
    }
    if (legacyMatch && legacyMatch.toolId !== raw.toolId) {
      return {
        valid: false,
        code: 'INCOMPATIBLE_TOOL_BINDING',
        pathSuffix: '.toolId',
        message: `L'identifiant historique "${String(rawId)}" est réservé à l'outil "${legacyMatch.toolId}" et ne peut pas être lié à "${raw.toolId}".`,
      };
    }
    resolvedToolId = raw.toolId;
    bindingSource = 'explicit';
    defaultModeForInstance = legacyMatch ? legacyMatch.mode : TOOL_REGISTRY[resolvedToolId].defaultMode;
  } else if (legacyMatch) {
    resolvedToolId = legacyMatch.toolId;
    bindingSource = 'legacy-id';
    defaultModeForInstance = legacyMatch.mode;
  } else {
    return {
      valid: false,
      code: 'MISSING_TOOL_ID',
      pathSuffix: '.toolId',
      message: `L'instance "${String(rawId ?? '')}" n'est pas un identifiant historique connu et doit déclarer un "toolId" valide.`,
    };
  }

  let resolvedMode: string;
  if (raw.mode !== undefined) {
    if (typeof raw.mode !== 'string' || !isToolModeSupported(resolvedToolId, raw.mode)) {
      const supported = getSupportedToolModes(resolvedToolId).join(', ');
      return {
        valid: false,
        code: 'UNSUPPORTED_TOOL_MODE',
        pathSuffix: '.mode',
        message: `Mode "${String(raw.mode ?? '')}" non supporté par l'outil "${resolvedToolId}" (modes valides : ${supported}).`,
      };
    }
    if (
      resolvedToolId === 'qcm-recognition' &&
      raw.params &&
      typeof raw.params.focusMode === 'string' &&
      raw.params.focusMode.trim().length > 0 &&
      raw.params.focusMode.trim() !== raw.mode
    ) {
      return {
        valid: false,
        code: 'UNSUPPORTED_TOOL_MODE',
        pathSuffix: '.mode',
        message: `Conflit entre mode="${raw.mode}" et params.focusMode="${raw.params.focusMode}" sur qcm-recognition.`,
      };
    }
    resolvedMode = raw.mode;
  } else if (
    resolvedToolId === 'qcm-recognition' &&
    raw.params &&
    typeof raw.params.focusMode === 'string' &&
    isToolModeSupported('qcm-recognition', raw.params.focusMode.trim())
  ) {
    resolvedMode = raw.params.focusMode.trim();
  } else {
    resolvedMode = defaultModeForInstance;
  }

  return {
    valid: true,
    toolId: resolvedToolId,
    mode: resolvedMode,
    bindingSource,
    ...(legacyMatch ? { legacyActivityId: rawId as ActivityId } : {}),
  };
}

/**
 * Returns an in-memory normalized view of a validated `ActivityConfig`.
 * Throws explicitly if called with an unbindable activity configuration.
 */
export function normalizeActivityConfig(activity: ActivityConfig): NormalizedActivityConfig {
  const binding = normalizeActivityToolBinding(activity);
  if (!binding.valid) {
    throw new Error(`[AlifTools] ${binding.code}: ${binding.message}`);
  }
  return {
    ...activity,
    resolvedToolId: binding.toolId,
    resolvedMode: binding.mode,
    bindingSource: binding.bindingSource,
  };
}

/**
 * Maps a resolved `(toolId, mode)` back to its legacy `ActivityId` when one exists
 * (useful strictly for compatibility diagnostics; never used to block multi-instance IDs).
 */
export function getLegacyActivityIdForToolMode(
  toolId: ToolId,
  mode?: string
): ActivityId | null {
  const def = TOOL_REGISTRY[toolId];
  const targetMode = mode ?? def.defaultMode;
  const matchedMode = def.modes.find((m) => m.id === targetMode);
  if (matchedMode?.legacyActivityId) {
    return matchedMode.legacyActivityId;
  }
  return def.legacyActivityIds[0] ?? null;
}
