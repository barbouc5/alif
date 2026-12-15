import { useUiLocale } from '../../curriculum/UiLocaleContext';
import React, { useMemo } from 'react';
import {
  BookOpen,
  Gamepad2,
  Gem,
  Home,
  Mic,
  Palette,
  PenTool,
  Puzzle,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type { AppSection, GameId } from '../HomeView';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { resolveAlphabetConfig } from '../../curriculum/activityConfig';
import {
  inferActivityIdForLegacyView,
  resolveCurriculumNavEntries,
  type ResolvedNavThemeEntry,
} from '../../curriculum/navigationConfig';
import type {
  ActivityInstanceId,
  ThemeIconId,
  ThemeTone,
  ValidatedCurriculum,
  CurriculumThemeTarget,
} from '../../curriculum/types';

export const NumbersBlocksIcon: React.FC<{ className?: string }> = ({
  className = 'w-7 h-7',
}) => (
  <svg viewBox="0 0 40 32" className={className} aria-hidden="true">
    {/* Block 1 */}
    <rect x="1.5" y="10" width="11.5" height="19" rx="3.2" fill="#0284C7" />
    <text
      x="7.25"
      y="23.5"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="11.5"
      fontWeight="800"
      fontFamily="system-ui, -apple-system, sans-serif"
    >
      1
    </text>
    {/* Block 2 */}
    <rect x="14.25" y="3" width="11.5" height="26" rx="3.2" fill="#F59E0B" />
    <text
      x="20"
      y="20.5"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="11.5"
      fontWeight="800"
      fontFamily="system-ui, -apple-system, sans-serif"
    >
      2
    </text>
    {/* Block 3 */}
    <rect x="27" y="7" width="11.5" height="22" rx="3.2" fill="#10B981" />
    <text
      x="32.75"
      y="22"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="11.5"
      fontWeight="800"
      fontFamily="system-ui, -apple-system, sans-serif"
    >
      3
    </text>
  </svg>
);

const THEME_ICON_MAP: Readonly<
  Record<ThemeIconId, React.ComponentType<{ className?: string }>>
> = {
  home: Home,
  'book-open': BookOpen,
  'numbers-blocks': NumbersBlocksIcon,
  palette: Palette,
  mic: Mic,
  sparkles: Sparkles,
  gamepad: Gamepad2,
  'pen-tool': PenTool,
  puzzle: Puzzle,
  shuffle: Shuffle,
  gem: Gem,
};

export const getThemeIcon = (id: ThemeIconId) => THEME_ICON_MAP[id] ?? BookOpen;

interface ToneClasses {
  readonly tintBg: string;
  readonly tintBorder: string;
  readonly activeBg: string;
  readonly activeBorder: string;
  readonly activeText: string;
  readonly iconColor: string;
}

const THEME_TONE_CLASSES: Readonly<Record<ThemeTone, ToneClasses>> = {
  slate: {
    tintBg: 'bg-white/80 hover:bg-white',
    tintBorder: 'border-[#CBD5E1]',
    activeBg: 'bg-[#E0F2FE]',
    activeBorder: 'border-[#0284C7]',
    activeText: 'text-[#0369A1]',
    iconColor: 'text-[#0284C7]',
  },
  sky: {
    tintBg: 'bg-[#E0F2FE]/65 hover:bg-[#E0F2FE]',
    tintBorder: 'border-[#BAE6FD]',
    activeBg: 'bg-[#E0F2FE]',
    activeBorder: 'border-[#0284C7]',
    activeText: 'text-[#0369A1]',
    iconColor: 'text-[#0284C7]',
  },
  amber: {
    tintBg: 'bg-[#FFFBEB]/85 hover:bg-[#FEF3C7]/80',
    tintBorder: 'border-[#FDE68A]',
    activeBg: 'bg-[#FEF3C7]',
    activeBorder: 'border-[#D97706]',
    activeText: 'text-[#B45309]',
    iconColor: 'text-[#D97706]',
  },
  emerald: {
    tintBg: 'bg-[#ECFDF5]/75 hover:bg-[#ECFDF5]',
    tintBorder: 'border-[#A7F3D0]',
    activeBg: 'bg-[#D1FAE5]',
    activeBorder: 'border-[#059669]',
    activeText: 'text-[#047857]',
    iconColor: 'text-[#059669]',
  },
  rose: {
    tintBg: 'bg-[#FEF2F2]/75 hover:bg-[#FEF2F2]',
    tintBorder: 'border-[#FECACA]',
    activeBg: 'bg-[#FEE2E2]',
    activeBorder: 'border-[#DC2626]',
    activeText: 'text-[#B91C1C]',
    iconColor: 'text-[#DC2626]',
  },
  violet: {
    tintBg: 'bg-[#F5F3FF]/80 hover:bg-[#EDE9FE]',
    tintBorder: 'border-[#DDD6FE]',
    activeBg: 'bg-[#EDE9FE]',
    activeBorder: 'border-[#7C3AED]',
    activeText: 'text-[#6D28D9]',
    iconColor: 'text-[#7C3AED]',
  },
  indigo: {
    tintBg: 'bg-[#EEF2FF]/75 hover:bg-[#EEF2FF]',
    tintBorder: 'border-[#C7D2FE]',
    activeBg: 'bg-[#E0E7FF]',
    activeBorder: 'border-[#4F46E5]',
    activeText: 'text-[#4338CA]',
    iconColor: 'text-[#4F46E5]',
  },
};

export type PedagogicalNavEntryId = string;

export interface PedagogicalNavItem {
  key: PedagogicalNavEntryId;
  kind: ResolvedNavThemeEntry['kind'];
  activityIds: readonly ActivityInstanceId[];
  targetSection?: AppSection;
  targetGame?: GameId;
  targetActivityId?: ActivityInstanceId;
  targetDifficultyId?: string;
  targetChapter?: number | 'all';
  label: string;
  dockLabel: string;
  shortLabel: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
  tintBg: string;
  tintBorder: string;
  activeBg: string;
  activeBorder: string;
  activeText: string;
  iconColor: string;
}

export interface HomePedagogicalAction {
  key: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
  target?: CurriculumThemeTarget;
  dataAttribute?: 'annual-program-entry';
}

function isTargetAlreadyInHomeGrid(target: CurriculumThemeTarget | undefined, items: readonly PedagogicalNavItem[]) {
  if (!target) return false;
  return items.some((item) => {
    if (target.kind === 'category') return item.key === target.categoryId;
    if (target.kind === 'section') return item.key === target.section || item.targetSection === target.section;
    if (target.kind === 'activity') return item.targetActivityId === target.activityId;
    return item.targetGame === target.gameId;
  });
}

function toNavItem(entry: ResolvedNavThemeEntry): PedagogicalNavItem {
  const tone = THEME_TONE_CLASSES[entry.tone] ?? THEME_TONE_CLASSES.sky;
  const icon = getThemeIcon(entry.iconId);
  return {
    key: entry.key,
    kind: entry.kind,
    activityIds: entry.activityIds,
    targetSection: entry.targetSection,
    targetGame: entry.targetGame,
    targetActivityId: entry.targetActivityId,
    targetDifficultyId: entry.targetDifficultyId,
    targetChapter: entry.targetChapter,
    label: entry.label,
    dockLabel: entry.dockLabel,
    shortLabel: entry.shortLabel,
    sublabel: entry.sublabel,
    icon,
    tintBg: tone.tintBg,
    tintBorder: tone.tintBorder,
    activeBg: tone.activeBg,
    activeBorder: tone.activeBorder,
    activeText: tone.activeText,
    iconColor: tone.iconColor,
  };
}

/**
 * Builds the ordered child-visible pedagogical navigation entries from the active
 * curriculum JSON. The Home utility is available independently of categories.
 */
export function buildPedagogicalNavItems(
  activeAlphabetCount: number,
  curriculum?: ValidatedCurriculum | null,
  placement: 'home' | 'dock' = 'home'
): PedagogicalNavItem[] {
  return resolveCurriculumNavEntries(curriculum, activeAlphabetCount, placement).map(toNavItem);
}

export function isPedagogicalNavItemActive(
  item: PedagogicalNavItem,
  activeSection: AppSection,
  activeGame: GameId | null,
  activeActivityId?: ActivityInstanceId | null,
  activeCategoryId?: string | null
): boolean {
  if (activeCategoryId) return item.key === activeCategoryId;
  const activityId = activeActivityId ?? inferActivityIdForLegacyView(activeSection, activeGame);
  if (activityId) return item.activityIds.includes(activityId);
  return item.targetSection === 'home' && activeSection === 'home' && !activeGame;
}

function getCardGridClass(count: number): string {
  if (count <= 4) {
    return 'grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5';
  }
  if (count === 5) {
    return 'grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-2.5';
  }
  if (count === 6) {
    return 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-2.5';
  }
  if (count === 7) {
    return 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 sm:gap-2.5';
  }
  return 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 sm:gap-2.5';
}

interface BottomPedagogicalNavProps {
  variant: 'cards' | 'dock';
  activeSection: AppSection;
  activeGame: GameId | null;
  activeActivityId?: ActivityInstanceId | null;
  activeCategoryId?: string | null;
  onOpenCategory?: (categoryId: string) => void;
  onNavigate: (section: AppSection) => void;
  onStartGame: (
    game: GameId,
    options?: { letterId?: string; chapter?: number | 'all' }
  ) => void;
  onStartActivity?: (
    activityId: ActivityInstanceId,
    options?: { difficultyId?: string; chapter?: number | 'all'; letterId?: string }
  ) => void;
  homeActions?: readonly HomePedagogicalAction[];
}

export const BottomPedagogicalNav: React.FC<BottomPedagogicalNavProps> = ({
  variant,
  activeSection,
  activeGame,
  activeActivityId = null,
  activeCategoryId,
  onOpenCategory,
  onNavigate,
  onStartGame,
  onStartActivity,
  homeActions = [],
}) => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { activeCurriculum } = useCurriculum();
  const activeAlphabetCount = useMemo(
    () => resolveAlphabetConfig(activeCurriculum).letters.length,
    [activeCurriculum]
  );

  const placement = variant === 'cards' ? 'home' : 'dock';
  const items = useMemo(
    () => buildPedagogicalNavItems(activeAlphabetCount, activeCurriculum, placement),
    [activeAlphabetCount, activeCurriculum, placement]
  );

  const handleSelect = (item: PedagogicalNavItem) => {
    if (item.targetSection === 'home') {
      onNavigate('home');
      return;
    }
    if (onOpenCategory) {
      onOpenCategory(item.key);
    } else if (item.targetActivityId && onStartActivity) {
      onStartActivity(item.targetActivityId, { difficultyId: item.targetDifficultyId, chapter: item.targetChapter });
    } else if (item.targetGame) {
      onStartGame(item.targetGame, { chapter: item.targetChapter });
    } else if (item.targetSection) {
      onNavigate(item.targetSection);
    }
  };

  if (variant === 'cards') {
    const visibleHomeActions = homeActions.filter((action) => !isTargetAlreadyInHomeGrid(action.target, items));
    return (
      <nav aria-label={uiTranslate("screens.bottomPedagogicalNav.text001")} className="shrink-0">
        <div className={getCardGridClass(items.length + visibleHomeActions.length)}>
          {visibleHomeActions.map((action) => {
            const Icon = action.icon;
            return <button key={action.key} type="button"
              {...(action.dataAttribute ? { 'data-annual-program-entry': true } : {})}
              onClick={action.onSelect}
              aria-label={`${uiLegacy(action.label)} — ${uiLegacy(action.description)}`}
              className="min-h-[68px] sm:min-h-[76px] lg:min-h-[82px] p-2 sm:p-2.5 rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/65 hover:bg-[#E0F2FE] backdrop-blur-[2px] flex flex-col items-center justify-center text-center gap-1 transition-transform active:scale-[0.97]">
              <Icon className="w-6 h-6 sm:w-7 sm:h-7 text-[#0284C7] shrink-0" />
              <span className="text-xs sm:text-[13px] font-bold text-[#0F172A] leading-tight truncate max-w-full">{uiLegacy(action.label)}</span>
              <span className="text-[10px] sm:text-[11px] font-medium text-[#64748B] truncate max-w-full">{uiLegacy(action.description)}</span>
            </button>;
          })}
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = isPedagogicalNavItemActive(
              item,
              activeSection,
              activeGame,
              activeActivityId,
              activeCategoryId
            );
            return (
              <button
                key={item.key}
                data-category-id={item.key}
                type="button"
                onClick={() => handleSelect(item)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={`${uiLegacy(item.label)} — ${uiLegacy(item.sublabel)}`}
                className={`min-h-[68px] sm:min-h-[76px] lg:min-h-[82px] p-2 sm:p-2.5 rounded-2xl border backdrop-blur-[2px] flex flex-col items-center justify-center text-center gap-1 transition-transform active:scale-[0.97] ${
                  isActive
                    ? `${item.activeBg} ${item.activeBorder} ring-2 ring-[#0284C7]/40 shadow-xs`
                    : `${item.tintBorder} ${item.tintBg}`
                }`}
              >
                <Icon className={`w-6 h-6 sm:w-7 sm:h-7 ${item.iconColor} shrink-0`} />
                <span className="text-xs sm:text-[13px] font-bold text-[#0F172A] leading-tight truncate max-w-full">
                  {uiLegacy(item.label)}
                </span>
                <span className="text-[10px] sm:text-[11px] font-medium text-[#64748B] truncate max-w-full">
                  {uiLegacy(item.sublabel)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <nav
      aria-label={uiTranslate("screens.bottomPedagogicalNav.text001")}
      className="shrink-0 bg-white border-t border-[#E2E8F0]"
    >
      <div className="max-w-6xl mx-auto sm:px-3 py-1 flex items-center sm:gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = isPedagogicalNavItemActive(
            item,
            activeSection,
            activeGame,
            activeActivityId,
            activeCategoryId
          );
          return (
            <button
              key={item.key}
              data-category-id={item.key}
              type="button"
              onClick={() => handleSelect(item)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={uiLegacy(item.label)}
              title={uiLegacy(item.label)}
              className={`flex-1 min-w-[44px] sm:min-w-0 min-h-[46px] sm:min-h-[48px] px-1.5 sm:px-2 py-1 rounded-xl border flex flex-col lg:flex-row items-center justify-center gap-0.5 lg:gap-1.5 shrink-0 transition-colors active:scale-[0.97] ${
                isActive
                  ? `${item.activeBg} ${item.activeBorder} ${item.activeText}`
                  : 'bg-[#F8FAFC]/80 border-transparent text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] lg:w-4 lg:h-4 shrink-0 ${item.iconColor}`}
              />
              <span className="lg:hidden max-w-full truncate text-[10px] sm:text-[11px] font-bold leading-tight">
                {uiLegacy(item.shortLabel)}
              </span>
              <span className="hidden lg:inline min-w-0 truncate text-xs font-bold leading-tight">
                {item.dockLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
