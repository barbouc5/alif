import { IMPLEMENTED_ACTIVITY_ENGINES } from './activityConfig';
import { IMPLEMENTED_TOOL_IDS, normalizeActivityToolBinding } from './toolRegistry';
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
 * (ALIF-CURRICULUM-09 / MENUS-01).
 *
 * Strictly zero branching on school level IDs (`1P`, `2P`, ...): all navigation cards,
 * dock tabs, hero titles, and CTA targets are derived exclusively from the active
 * `ValidatedCurriculum` JSON and real implemented engine availability.
 */

const SECTION_TO_ACTIVITY_ID: Readonly<Partial<Record<NavSectionId, ActivityId>>> = {
  alphabet: 'alphabet',
  numbers: 'numbers',
  draw: 'draw-animals',
  vocal: 'vocal',
};

const GAME_TO_ACTIVITY_ID: Readonly<Record<NavGameId, ActivityId>> = {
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
  enabledActivities: ReadonlySet<ActivityInstanceId>
): boolean {
  if (target.kind === 'activity') {
    return enabledActivities.has(target.activityId);
  }
  if (target.kind === 'section') {
    if (target.section === 'home') return true;
    if (target.section === 'games') {
      return ALL_HUB_GAME_ACTIVITY_IDS.some((id) => enabledActivities.has(id));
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
      if (!isThemeTargetAvailable(theme.target, enabledActivities)) return false;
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
    const label = theme.titleFr;
    const dockLabel = theme.dockLabelFr ?? label;
    const shortLabel = theme.shortLabelFr ?? dockLabel;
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
    primaryCtaAvailable: isThemeTargetAvailable(raw.primaryCtaTarget, enabledActivities),
    secondaryCtaAvailable: isThemeTargetAvailable(raw.secondaryCtaTarget, enabledActivities),
  };
}
