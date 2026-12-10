import React, { useMemo } from 'react';
import {
  BookOpen,
  Gamepad2,
  Home,
  Mic,
  Palette,
  PenTool,
  Sparkles,
} from 'lucide-react';
import type { AppSection, GameId } from '../HomeView';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { resolveAlphabetConfig } from '../../curriculum/activityConfig';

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

export type PedagogicalNavEntryId =
  | 'home'
  | 'alphabet'
  | 'numbers'
  | 'draw'
  | 'vocal'
  | 'games'
  | 'letter-hunt'
  | 'calligraphy';

export interface PedagogicalNavItem {
  key: PedagogicalNavEntryId;
  kind: 'section' | 'game';
  targetSection?: AppSection;
  targetGame?: GameId;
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

export function buildPedagogicalNavItems(
  activeAlphabetCount: number
): PedagogicalNavItem[] {
  return [
    {
      key: 'home',
      kind: 'section',
      targetSection: 'home',
      label: 'Accueil',
      dockLabel: 'Accueil',
      shortLabel: 'Accueil',
      sublabel: 'Page principale',
      icon: Home,
      tintBg: 'bg-white/80 hover:bg-white',
      tintBorder: 'border-[#CBD5E1]',
      activeBg: 'bg-[#E0F2FE]',
      activeBorder: 'border-[#0284C7]',
      activeText: 'text-[#0369A1]',
      iconColor: 'text-[#0284C7]',
    },
    {
      key: 'alphabet',
      kind: 'section',
      targetSection: 'alphabet',
      label: 'Abécédaire',
      dockLabel: 'Abécédaire',
      shortLabel: 'Lettres',
      sublabel: `${activeAlphabetCount} lettres`,
      icon: BookOpen,
      tintBg: 'bg-[#E0F2FE]/65 hover:bg-[#E0F2FE]',
      tintBorder: 'border-[#BAE6FD]',
      activeBg: 'bg-[#E0F2FE]',
      activeBorder: 'border-[#0284C7]',
      activeText: 'text-[#0369A1]',
      iconColor: 'text-[#0284C7]',
    },
    {
      key: 'numbers',
      kind: 'section',
      targetSection: 'numbers',
      label: 'Les chiffres',
      dockLabel: 'Chiffres',
      shortLabel: 'Chiffres',
      sublabel: 'Compter en arabe',
      icon: NumbersBlocksIcon,
      tintBg: 'bg-[#FFFBEB]/85 hover:bg-[#FEF3C7]/80',
      tintBorder: 'border-[#FDE68A]',
      activeBg: 'bg-[#FEF3C7]',
      activeBorder: 'border-[#D97706]',
      activeText: 'text-[#B45309]',
      iconColor: 'text-[#D97706]',
    },
    {
      key: 'draw',
      kind: 'section',
      targetSection: 'draw',
      label: 'Dessiner',
      dockLabel: 'Dessiner',
      shortLabel: 'Dessin',
      sublabel: 'Ardoise libre',
      icon: Palette,
      tintBg: 'bg-[#ECFDF5]/75 hover:bg-[#ECFDF5]',
      tintBorder: 'border-[#A7F3D0]',
      activeBg: 'bg-[#D1FAE5]',
      activeBorder: 'border-[#059669]',
      activeText: 'text-[#047857]',
      iconColor: 'text-[#059669]',
    },
    {
      key: 'vocal',
      kind: 'section',
      targetSection: 'vocal',
      label: 'Test Vocal',
      dockLabel: 'Test Vocal',
      shortLabel: 'Micro',
      sublabel: 'Parler au micro',
      icon: Mic,
      tintBg: 'bg-[#FEF2F2]/75 hover:bg-[#FEF2F2]',
      tintBorder: 'border-[#FECACA]',
      activeBg: 'bg-[#FEE2E2]',
      activeBorder: 'border-[#DC2626]',
      activeText: 'text-[#B91C1C]',
      iconColor: 'text-[#DC2626]',
    },
    {
      key: 'games',
      kind: 'section',
      targetSection: 'games',
      label: 'Mini-jeux',
      dockLabel: 'Mini-jeux',
      shortLabel: 'Jeux',
      sublabel: 'Tous les jeux',
      icon: Sparkles,
      tintBg: 'bg-[#F5F3FF]/80 hover:bg-[#EDE9FE]',
      tintBorder: 'border-[#DDD6FE]',
      activeBg: 'bg-[#EDE9FE]',
      activeBorder: 'border-[#7C3AED]',
      activeText: 'text-[#6D28D9]',
      iconColor: 'text-[#7C3AED]',
    },
    {
      key: 'letter-hunt',
      kind: 'game',
      targetGame: 'letter-hunt',
      label: 'Chasse Lettres',
      dockLabel: 'Chasse',
      shortLabel: 'Chasse',
      sublabel: 'Écouter & trouver',
      icon: Gamepad2,
      tintBg: 'bg-[#EEF2FF]/75 hover:bg-[#EEF2FF]',
      tintBorder: 'border-[#C7D2FE]',
      activeBg: 'bg-[#E0E7FF]',
      activeBorder: 'border-[#4F46E5]',
      activeText: 'text-[#4338CA]',
      iconColor: 'text-[#4F46E5]',
    },
    {
      key: 'calligraphy',
      kind: 'game',
      targetGame: 'calligraphy',
      label: 'Tracer',
      dockLabel: 'Tracer',
      shortLabel: 'Tracer',
      sublabel: 'Calligraphie',
      icon: PenTool,
      tintBg: 'bg-[#FFFBEB]/80 hover:bg-[#FEF3C7]/70',
      tintBorder: 'border-[#FDE68A]',
      activeBg: 'bg-[#FEF3C7]',
      activeBorder: 'border-[#D97706]',
      activeText: 'text-[#B45309]',
      iconColor: 'text-[#D97706]',
    },
  ];
}

export function isPedagogicalNavItemActive(
  item: PedagogicalNavItem,
  activeSection: AppSection,
  activeGame: GameId | null
): boolean {
  if (item.kind === 'game') {
    return activeGame === item.targetGame;
  }
  if (item.targetSection === 'games') {
    return (
      activeSection === 'games' &&
      activeGame !== 'letter-hunt' &&
      activeGame !== 'calligraphy'
    );
  }
  return activeGame === null && activeSection === item.targetSection;
}

interface BottomPedagogicalNavProps {
  variant: 'cards' | 'dock';
  activeSection: AppSection;
  activeGame: GameId | null;
  onNavigate: (section: AppSection) => void;
  onStartGame: (game: GameId) => void;
}

export const BottomPedagogicalNav: React.FC<BottomPedagogicalNavProps> = ({
  variant,
  activeSection,
  activeGame,
  onNavigate,
  onStartGame,
}) => {
  const { activeCurriculum } = useCurriculum();
  const activeAlphabetCount = useMemo(
    () => resolveAlphabetConfig(activeCurriculum).letters.length,
    [activeCurriculum]
  );

  const items = useMemo(
    () => buildPedagogicalNavItems(activeAlphabetCount),
    [activeAlphabetCount]
  );

  const handleSelect = (item: PedagogicalNavItem) => {
    if (item.kind === 'game' && item.targetGame) {
      onStartGame(item.targetGame);
    } else if (item.targetSection) {
      onNavigate(item.targetSection);
    }
  };

  if (variant === 'cards') {
    return (
      <nav aria-label="Navigation pédagogique" className="shrink-0">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 sm:gap-2.5">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = isPedagogicalNavItemActive(
              item,
              activeSection,
              activeGame
            );
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={`${item.label} — ${item.sublabel}`}
                className={`min-h-[68px] sm:min-h-[76px] lg:min-h-[82px] p-2 sm:p-2.5 rounded-2xl border backdrop-blur-[2px] flex flex-col items-center justify-center text-center gap-1 transition-transform active:scale-[0.97] ${
                  isActive
                    ? `${item.activeBg} ${item.activeBorder} ring-2 ring-[#0284C7]/40 shadow-xs`
                    : `${item.tintBorder} ${item.tintBg}`
                }`}
              >
                <Icon className={`w-6 h-6 sm:w-7 sm:h-7 ${item.iconColor} shrink-0`} />
                <span className="text-xs sm:text-[13px] font-bold text-[#0F172A] leading-tight truncate max-w-full">
                  {item.label}
                </span>
                <span className="text-[10px] sm:text-[11px] font-medium text-[#64748B] truncate max-w-full">
                  {item.sublabel}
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
      aria-label="Navigation pédagogique"
      className="shrink-0 bg-white border-t border-[#E2E8F0]"
    >
      <div className="max-w-6xl mx-auto px-1.5 sm:px-3 py-1 flex items-center gap-1 sm:gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = isPedagogicalNavItemActive(
            item,
            activeSection,
            activeGame
          );
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleSelect(item)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={item.label}
              title={item.label}
              className={`flex-1 min-w-[64px] sm:min-w-0 min-h-[46px] sm:min-h-[48px] px-1.5 sm:px-2 py-1 rounded-xl border flex flex-col lg:flex-row items-center justify-center gap-0.5 lg:gap-1.5 shrink-0 transition-colors active:scale-[0.97] ${
                isActive
                  ? `${item.activeBg} ${item.activeBorder} ${item.activeText}`
                  : 'bg-[#F8FAFC]/80 border-transparent text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              <Icon
                className={`w-[18px] h-[18px] lg:w-4 lg:h-4 shrink-0 ${item.iconColor}`}
              />
              <span className="lg:hidden text-[10px] sm:text-[11px] font-bold leading-none whitespace-nowrap">
                {item.shortLabel}
              </span>
              <span className="hidden lg:inline text-xs font-bold leading-none whitespace-nowrap">
                {item.dockLabel}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
