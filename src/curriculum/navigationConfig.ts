import { IMPLEMENTED_ACTIVITY_ENGINES } from './activityConfig';
import {
  IMPLEMENTED_TOOL_IDS,
  normalizeActivityToolBinding,
  type ToolId,
} from './toolRegistry';
import type {
  ActivityId,
  ActivityInstanceId,
  CurriculumHomePresentation,
  CurriculumThemeConfig,
  CurriculumThemeTarget,
  NavGameId,
  NavSectionId,
  ThemeIconId,
  ThemeTone,
  ValidatedCurriculum,
} from './types';

/**
 * Pure, level-agnostic curriculum navigation & home presentation resolver
 * (ALIF-CURRICULUM-09 / MENUS-01 / ALIF-TOOLS-02).
 *
 * Strictly zero branching on school level IDs (`1P`, `2P`, ...): all navigation cards,
 * dock tabs, hero titles, CTA targets, and instance launch routes are derived
 * exclusively from the active `ValidatedCurriculum` JSON and real implemented engine
 * capabilities.
 */

export const SECTION_TO_ACTIVITY_ID: Readonly<Partial<Record<NavSectionId, ActivityId>>> = {
  alphabet: 'alphabet',
  numbers: 'numbers',
  draw: 'draw-animals',
  vocal: 'vocal',
};

export const GAME_TO_ACTIVITY_ID: Readonly<Record<NavGameId, ActivityId>> = {
  'letter-hunt': 'letter-hunt',
  'word-builder': 'word-builder',
  calligraphy: 'calligraphy',
  memory: 'memory',
  'alphabet-order': 'alphabet-order',
  'draw-word': 'draw-missing-letter',
  'treasure-chest': 'treasure-chest',
};

const ALL_HUB_GAME_ACTIVITY_IDS: readonly ActivityId[] = [
  'letter-hunt',
  'word-builder',
  'calligraphy',
  'draw-missing-letter',
  'memory',
  'alphabet-order',
  'treasure-chest',
];

export type ToolUiRoutingSupport = 'multi-instance' | 'single-instance';

export interface ToolUiBinding {
  readonly toolId: ToolId;
  readonly mode: string;
  readonly routeKind: 'section' | 'game';
  readonly routeTargetId: NavSectionId | NavGameId;
  readonly legacyActivityId: ActivityId;
  readonly routingSupport: ToolUiRoutingSupport;
}

/**
 * Centralized `(toolId, mode)` -> UI target mapping.
 *
 * All 9 tools (14 `(toolId, mode)` bindings) resolve `activityId` at runtime and
 * support multi-instance execution purely from curriculum JSON.
 */
export const TOOL_UI_BINDINGS: Readonly<Record<string, ToolUiBinding>> = {
  'number-explorer:default': {
    toolId: 'number-explorer',
    mode: 'default',
    routeKind: 'section',
    routeTargetId: 'numbers',
    legacyActivityId: 'numbers',
    routingSupport: 'multi-instance',
  },
  'lexical-explorer:default': {
    toolId: 'lexical-explorer',
    mode: 'default',
    routeKind: 'section',
    routeTargetId: 'alphabet',
    legacyActivityId: 'alphabet',
    routingSupport: 'multi-instance',
  },
  'qcm-recognition:default': {
    toolId: 'qcm-recognition',
    mode: 'default',
    routeKind: 'game',
    routeTargetId: 'letter-hunt',
    legacyActivityId: 'letter-hunt',
    routingSupport: 'multi-instance',
  },
  'qcm-recognition:syllables-and-forms': {
    toolId: 'qcm-recognition',
    mode: 'syllables-and-forms',
    routeKind: 'game',
    routeTargetId: 'letter-hunt',
    legacyActivityId: 'letter-hunt',
    routingSupport: 'multi-instance',
  },
  'tile-assembly:default': {
    toolId: 'tile-assembly',
    mode: 'default',
    routeKind: 'game',
    routeTargetId: 'word-builder',
    legacyActivityId: 'word-builder',
    routingSupport: 'multi-instance',
  },
  'pair-matching:memory-flip': {
    toolId: 'pair-matching',
    mode: 'memory-flip',
    routeKind: 'game',
    routeTargetId: 'memory',
    legacyActivityId: 'memory',
    routingSupport: 'multi-instance',
  },
  'pair-matching:drag-and-drop': {
    toolId: 'pair-matching',
    mode: 'drag-and-drop',
    routeKind: 'game',
    routeTargetId: 'treasure-chest',
    legacyActivityId: 'treasure-chest',
    routingSupport: 'multi-instance',
  },
  'sequence-ordering:default': {
    toolId: 'sequence-ordering',
    mode: 'default',
    routeKind: 'game',
    routeTargetId: 'alphabet-order',
    legacyActivityId: 'alphabet-order',
    routingSupport: 'multi-instance',
  },
  'writing-slate:isolated-trace': {
    toolId: 'writing-slate',
    mode: 'isolated-trace',
    routeKind: 'game',
    routeTargetId: 'calligraphy',
    legacyActivityId: 'calligraphy',
    routingSupport: 'multi-instance',
  },
  'writing-slate:practice': {
    toolId: 'writing-slate',
    mode: 'practice',
    routeKind: 'game',
    routeTargetId: 'calligraphy',
    legacyActivityId: 'calligraphy',
    routingSupport: 'multi-instance',
  },
  'writing-slate:word-gap-trace': {
    toolId: 'writing-slate',
    mode: 'word-gap-trace',
    routeKind: 'game',
    routeTargetId: 'draw-word',
    legacyActivityId: 'draw-missing-letter',
    routingSupport: 'multi-instance',
  },
  'creative-canvas:default': {
    toolId: 'creative-canvas',
    mode: 'default',
    routeKind: 'section',
    routeTargetId: 'draw',
    legacyActivityId: 'draw-animals',
    routingSupport: 'multi-instance',
  },
  'pronunciation-studio:practice': {
    toolId: 'pronunciation-studio',
    mode: 'practice',
    routeKind: 'section',
    routeTargetId: 'vocal',
    legacyActivityId: 'vocal',
    routingSupport: 'multi-instance',
  },
  'pronunciation-studio:letter': {
    toolId: 'pronunciation-studio',
    mode: 'letter',
    routeKind: 'section',
    routeTargetId: 'vocal',
    legacyActivityId: 'vocal',
    routingSupport: 'multi-instance',
  },
};

export function getToolUiBinding(toolId: ToolId, mode?: string): ToolUiBinding | null {
  const key = `${toolId}:${mode ?? 'default'}`;
  return TOOL_UI_BINDINGS[key] ?? null;
}

export function isToolMultiInstanceRoutingSupported(toolId: ToolId, mode?: string): boolean {
  return getToolUiBinding(toolId, mode)?.routingSupport === 'multi-instance';
}

export function inferActivityIdForLegacyView(
  activeSection: NavSectionId,
  activeGame: NavGameId | null
): ActivityInstanceId | null {
  if (activeGame !== null) {
    return GAME_TO_ACTIVITY_ID[activeGame] ?? null;
  }
  if (activeSection !== 'home' && activeSection !== 'games') {
    return SECTION_TO_ACTIVITY_ID[activeSection] ?? null;
  }
  return null;
}

/**
 * Default fallback themes used ONLY when a legacy/minimal curriculum fixture
 * omits `themes` (e.g. historical unit-test fixtures). Real curricula declare
 * their own `themes` array explicitly in JSON.
 */
export const DEFAULT_FALLBACK_THEMES: readonly CurriculumThemeConfig[] = [
  {
    id: 'home',
    titleFr: 'Accueil',
    dockLabelFr: 'Accueil',
    shortLabelFr: 'Accueil',
    descriptionFr: 'Page principale',
    icon: 'home',
    tone: 'slate',
    order: 0,
    activityIds: [],
    enabled: true,
    showOnHome: true,
    showInNav: true,
    target: { kind: 'section', section: 'home' },
  },
  {
    id: 'alphabet',
    titleFr: 'Abécédaire',
    dockLabelFr: 'Abécédaire',
    shortLabelFr: 'Lettres',
    descriptionFr: '{{alphabetCount}} lettres',
    icon: 'book-open',
    tone: 'sky',
    order: 1,
    activityIds: ['alphabet'],
    enabled: true,
    showOnHome: true,
    showInNav: true,
    target: { kind: 'section', section: 'alphabet' },
  },
  {
    id: 'numbers',
    titleFr: 'Les chiffres',
    dockLabelFr: 'Chiffres',
    shortLabelFr: 'Chiffres',
    descriptionFr: 'Compter en arabe',
    icon: 'numbers-blocks',
    tone: 'amber',
    order: 2,
    activityIds: ['numbers'],
    enabled: true,
    showOnHome: true,
    showInNav: true,
    target: { kind: 'section', section: 'numbers' },
  },
  {
    id: 'draw',
    titleFr: 'Dessiner',
    dockLabelFr: 'Dessiner',
    shortLabelFr: 'Dessin',
    descriptionFr: 'Ardoise libre',
    icon: 'palette',
    tone: 'emerald',
    order: 3,
    activityIds: ['draw-animals'],
    enabled: true,
    showOnHome: true,
    showInNav: true,
    target: { kind: 'section', section: 'draw' },
  },
  {
    id: 'vocal',
    titleFr: 'Test Vocal',
    dockLabelFr: 'Test Vocal',
    shortLabelFr: 'Micro',
    descriptionFr: 'Parler au micro',
    icon: 'mic',
    tone: 'rose',
    order: 4,
    activityIds: ['vocal'],
    enabled: true,
    showOnHome: true,
    showInNav: true,
    target: { kind: 'section', section: 'vocal' },
  },
  {
    id: 'games',
    titleFr: 'Mini-jeux',
    dockLabelFr: 'Mini-jeux',
    shortLabelFr: 'Jeux',
    descriptionFr: 'Tous les jeux',
    icon: 'sparkles',
    tone: 'violet',
    order: 5,
    activityIds: [
      'letter-hunt',
      'word-builder',
      'calligraphy',
      'draw-missing-letter',
      'memory',
      'alphabet-order',
      'treasure-chest',
    ],
    enabled: true,
    showOnHome: true,
    showInNav: true,
    target: { kind: 'section', section: 'games' },
  },
  {
    id: 'letter-hunt',
    titleFr: 'Chasse Lettres',
    dockLabelFr: 'Chasse',
    shortLabelFr: 'Chasse',
    descriptionFr: 'Écouter & trouver',
    icon: 'gamepad',
    tone: 'indigo',
    order: 6,
    activityIds: ['letter-hunt'],
    enabled: true,
    showOnHome: true,
    showInNav: true,
    target: { kind: 'game', gameId: 'letter-hunt' },
  },
  {
    id: 'calligraphy',
    titleFr: 'Tracer',
    dockLabelFr: 'Tracer',
    shortLabelFr: 'Tracer',
    descriptionFr: 'Calligraphie',
    icon: 'pen-tool',
    tone: 'amber',
    order: 7,
    activityIds: ['calligraphy'],
    enabled: true,
    showOnHome: true,
    showInNav: true,
    target: { kind: 'game', gameId: 'calligraphy' },
  },
];

export const DEFAULT_HOME_PRESENTATION: CurriculumHomePresentation = {
  heroTitleFr: 'Apprends l’arabe en t’amusant !',
  primaryCtaLabelFr: 'Jouer maintenant',
  primaryCtaTarget: { kind: 'game', gameId: 'letter-hunt' },
  secondaryCtaLabelFr: 'Tous les jeux',
  secondaryCtaTarget: { kind: 'section', section: 'games' },
};

export interface ResolvedNavThemeEntry {
  readonly id: string;
  readonly key: string;
  readonly kind: 'section' | 'game' | 'activity';
  readonly targetSection?: NavSectionId;
  readonly targetGame?: NavGameId;
  readonly targetActivityId?: ActivityInstanceId;
  readonly targetDifficultyId?: string;
  readonly targetChapter?: number | 'all';
  readonly label: string;
  readonly dockLabel: string;
  readonly shortLabel: string;
  readonly sublabel: string;
  readonly iconId: ThemeIconId;
  readonly tone: ThemeTone;
  readonly order: number;
  readonly activityIds: readonly ActivityInstanceId[];
}

export function getTargetRequiredActivityId(
  target: CurriculumThemeTarget
): ActivityInstanceId | null {
  if (target.kind === 'activity') {
    return target.activityId;
  }
  if (target.kind === 'game') {
    return GAME_TO_ACTIVITY_ID[target.gameId] ?? null;
  }
  return SECTION_TO_ACTIVITY_ID[target.section] ?? null;
}

export function getEnabledImplementedActivityIds(
  curriculum: ValidatedCurriculum | null | undefined,
  implementedEngines: ReadonlySet<string> = IMPLEMENTED_ACTIVITY_ENGINES
): ReadonlySet<ActivityInstanceId> {
  if (!curriculum) {
    return implementedEngines;
  }
  const usingDefaultImplementedSet = implementedEngines === IMPLEMENTED_ACTIVITY_ENGINES;
  const active = new Set<ActivityInstanceId>();
  for (const act of curriculum.activities) {
    if (!act.enabled) continue;
    const binding = normalizeActivityToolBinding(act);
    if (!binding.valid || !IMPLEMENTED_TOOL_IDS.has(binding.toolId)) continue;
    if (
      usingDefaultImplementedSet ||
      implementedEngines.has(act.id) ||
      implementedEngines.has(binding.toolId)
    ) {
      active.add(act.id);
    }
  }
  return active;
}

export function isThemeTargetAvailable(
  target: CurriculumThemeTarget,
  enabledActivities: ReadonlySet<ActivityInstanceId>,
  curriculum?: ValidatedCurriculum | null
): boolean {
  if (target.kind === 'activity') {
    return enabledActivities.has(target.activityId);
  }
  if (target.kind === 'section') {
    if (target.section === 'home') return true;
    if (target.section === 'games') {
      if (ALL_HUB_GAME_ACTIVITY_IDS.some((id) => enabledActivities.has(id))) {
        return true;
      }
      if (curriculum) {
        return curriculum.activities.some((act) => {
          if (!act.enabled || !enabledActivities.has(act.id)) return false;
          const binding = normalizeActivityToolBinding(act);
          if (!binding.valid) return false;
          return getToolUiBinding(binding.toolId, binding.mode)?.routeKind === 'game';
        });
      }
      return false;
    }
    const req = SECTION_TO_ACTIVITY_ID[target.section];
    return req ? enabledActivities.has(req) : true;
  }
  const req = GAME_TO_ACTIVITY_ID[target.gameId];
  return Boolean(req && enabledActivities.has(req));
}

function interpolateTemplate(template: string, activeAlphabetCount: number): string {
  return template.replace(/\{\{alphabetCount\}\}/g, String(activeAlphabetCount));
}

/**
 * Resolves the ordered list of child-visible pedagogical navigation entries
 * for either the HomeView cards (`placement: 'home'`) or the bottom activity dock
 * (`placement: 'dock'`).
 *
 * Guarantees:
 * - Disabled themes are excluded.
 * - Themes targeting disabled or unimplemented activities are excluded.
 * - Themes with associated `activityIds` require at least one enabled & implemented activity.
 * - Order is strictly driven by `theme.order` (stable tie-break by declaration index).
 */
export function resolveCurriculumNavEntries(
  curriculum: ValidatedCurriculum | null | undefined,
  activeAlphabetCount: number,
  placement: 'home' | 'dock' = 'home',
  implementedEngines: ReadonlySet<string> = IMPLEMENTED_ACTIVITY_ENGINES
): ResolvedNavThemeEntry[] {
  const enabledActivities = getEnabledImplementedActivityIds(curriculum, implementedEngines);
  const rawThemes =
    curriculum?.themes && curriculum.themes.length > 0
      ? curriculum.themes
      : DEFAULT_FALLBACK_THEMES;

  const indexed = rawThemes
    .map((theme, declarationIndex) => ({ theme, declarationIndex }))
    .filter(({ theme }) => {
      if (!theme.enabled) return false;
      if (placement === 'home' && !theme.showOnHome) return false;
      if (placement === 'dock' && !theme.showInNav) return false;
      if (!isThemeTargetAvailable(theme.target, enabledActivities, curriculum)) return false;
      if (
        theme.activityIds.length > 0 &&
        !theme.activityIds.some((actId) => enabledActivities.has(actId))
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.theme.order - b.theme.order || a.declarationIndex - b.declarationIndex);

  return indexed.map(({ theme }) => {
    const label = interpolateTemplate(theme.titleFr, activeAlphabetCount);
    const dockLabel = interpolateTemplate(
      theme.dockLabelFr ?? theme.titleFr,
      activeAlphabetCount
    );
    const shortLabel = interpolateTemplate(
      theme.shortLabelFr ?? theme.dockLabelFr ?? theme.titleFr,
      activeAlphabetCount
    );
    const sublabel = interpolateTemplate(theme.descriptionFr, activeAlphabetCount);

    return {
      id: theme.id,
      key: theme.id,
      kind: theme.target.kind,
      ...(theme.target.kind === 'section'
        ? { targetSection: theme.target.section }
        : theme.target.kind === 'game'
          ? {
              targetGame: theme.target.gameId,
              ...(theme.target.chapter !== undefined ? { targetChapter: theme.target.chapter } : {}),
            }
          : {
              targetActivityId: theme.target.activityId,
              ...(theme.target.difficultyId !== undefined
                ? { targetDifficultyId: theme.target.difficultyId }
                : {}),
              ...(theme.target.chapter !== undefined ? { targetChapter: theme.target.chapter } : {}),
            }),
      label,
      dockLabel,
      shortLabel,
      sublabel,
      iconId: theme.icon,
      tone: theme.tone,
      order: theme.order,
      activityIds: theme.activityIds,
    };
  });
}

/**
 * Resolves `HomeView` hero presentation and validates CTA availability against
 * enabled & implemented activities (never exposing a disabled/unimplemented CTA).
 */
export function resolveHomePresentation(
  curriculum: ValidatedCurriculum | null | undefined,
  implementedEngines: ReadonlySet<string> = IMPLEMENTED_ACTIVITY_ENGINES
): CurriculumHomePresentation & {
  readonly primaryCtaAvailable: boolean;
  readonly secondaryCtaAvailable: boolean;
} {
  const raw = curriculum?.homePresentation ?? DEFAULT_HOME_PRESENTATION;
  const enabledActivities = getEnabledImplementedActivityIds(curriculum, implementedEngines);

  return {
    heroTitleFr: raw.heroTitleFr,
    ...(raw.heroSubtitleFr ? { heroSubtitleFr: raw.heroSubtitleFr } : {}),
    primaryCtaLabelFr: raw.primaryCtaLabelFr,
    primaryCtaTarget: raw.primaryCtaTarget,
    secondaryCtaLabelFr: raw.secondaryCtaLabelFr,
    secondaryCtaTarget: raw.secondaryCtaTarget,
    primaryCtaAvailable: isThemeTargetAvailable(raw.primaryCtaTarget, enabledActivities, curriculum),
    secondaryCtaAvailable: isThemeTargetAvailable(
      raw.secondaryCtaTarget,
      enabledActivities,
      curriculum
    ),
  };
}

export interface ActivityLaunchOptions {
  readonly difficultyId?: string;
  readonly chapter?: number | 'all';
  readonly letterId?: string;
}

export type ActivityLaunchErrorCode =
  | 'CURRICULUM_MISSING'
  | 'INSTANCE_NOT_FOUND'
  | 'INSTANCE_DISABLED'
  | 'INVALID_TOOL_BINDING'
  | 'UNSUPPORTED_UI_ROUTING'
  | 'UNSUPPORTED_MULTI_INSTANCE';

export type ActivityLaunchResolution =
  | {
      readonly ok: true;
      readonly activityId: ActivityInstanceId;
      readonly toolId: ToolId;
      readonly mode: string;
      readonly routeKind: 'section' | 'game';
      readonly routeTargetId: NavSectionId | NavGameId;
      readonly routingSupport: ToolUiRoutingSupport;
      readonly difficultyId?: string;
      readonly chapter?: number | 'all';
      readonly letterId?: string;
    }
  | {
      readonly ok: false;
      readonly activityId: ActivityInstanceId;
      readonly code: ActivityLaunchErrorCode;
      readonly message: string;
      readonly toolId?: ToolId;
      readonly mode?: string;
    };

/**
 * Strictly resolves UI execution routing for an `activityId` in the active curriculum.
 *
 * Guarantees:
 * - Never falls back silently to another instance or default activity on missing/disabled/invalid targets.
 * - Supports multi-instance routing across all implemented `(toolId, mode)` UI bindings.
 */
export function resolveActivityLaunchTarget(
  curriculum: ValidatedCurriculum | null | undefined,
  activityId: ActivityInstanceId,
  options?: ActivityLaunchOptions
): ActivityLaunchResolution {
  if (!curriculum) {
    return {
      ok: false,
      activityId,
      code: 'CURRICULUM_MISSING',
      message: 'Aucun curriculum actif disponible pour résoudre cette instance.',
    };
  }

  const activity = curriculum.activities.find((a) => a.id === activityId) ?? null;
  if (!activity) {
    return {
      ok: false,
      activityId,
      code: 'INSTANCE_NOT_FOUND',
      message: `Instance d'activité "${activityId}" introuvable dans "${curriculum.metadata.id}".`,
    };
  }

  if (!activity.enabled) {
    return {
      ok: false,
      activityId,
      code: 'INSTANCE_DISABLED',
      message: `Instance d'activité "${activityId}" désactivée dans "${curriculum.metadata.id}".`,
    };
  }

  const binding = normalizeActivityToolBinding(activity);
  if (!binding.valid || !IMPLEMENTED_TOOL_IDS.has(binding.toolId)) {
    return {
      ok: false,
      activityId,
      code: 'INVALID_TOOL_BINDING',
      message: binding.valid
        ? `Outil "${binding.toolId}" non implémenté pour "${activityId}".`
        : binding.message,
    };
  }

  const uiBinding = getToolUiBinding(binding.toolId, binding.mode);
  if (!uiBinding) {
    return {
      ok: false,
      activityId,
      code: 'UNSUPPORTED_UI_ROUTING',
      toolId: binding.toolId,
      mode: binding.mode,
      message: `Aucune route UI enregistrée pour (${binding.toolId}, ${binding.mode}).`,
    };
  }

  if (
    uiBinding.routingSupport !== 'multi-instance' &&
    activity.id !== uiBinding.legacyActivityId
  ) {
    return {
      ok: false,
      activityId,
      code: 'UNSUPPORTED_MULTI_INSTANCE',
      toolId: binding.toolId,
      mode: binding.mode,
      message: `L'outil "${binding.toolId}" (${binding.mode}) ne supporte pas encore l'exécution UI multi-instance pour "${activity.id}".`,
    };
  }

  const validDifficultyId =
    options?.difficultyId &&
    activity.difficulties.some((d) => d.id === options.difficultyId)
      ? options.difficultyId
      : undefined;

  return {
    ok: true,
    activityId: activity.id,
    toolId: binding.toolId,
    mode: binding.mode,
    routeKind: uiBinding.routeKind,
    routeTargetId: uiBinding.routeTargetId,
    routingSupport: uiBinding.routingSupport,
    ...(validDifficultyId !== undefined ? { difficultyId: validDifficultyId } : {}),
    ...(options?.chapter !== undefined ? { chapter: options.chapter } : {}),
    ...(options?.letterId !== undefined ? { letterId: options.letterId } : {}),
  };
}
