import React, { useEffect, useMemo } from 'react';
import {
  Award,
  BookOpen,
  Gamepad2,
  HardDrive,
  Mic,
  Palette,
  PenTool,
  Play,
  Radio,
  Sparkles,
  Star,
} from 'lucide-react';
import { getExplorerRank, TREASURE_STICKERS } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { resolveAlphabetConfig } from '../curriculum/activityConfig';
import {
  checkLiveAvailability,
  getEffectiveAudioMode,
  getHomeAudioLabel,
  useAudioConfig,
} from '../utils/audioModeConfig';
import { SafeImage } from './SafeImage';
import { StoryIllustration } from './StoryIllustration';

export type GameId =
  | 'letter-hunt'
  | 'word-builder'
  | 'calligraphy'
  | 'memory'
  | 'alphabet-order'
  | 'draw-word'
  | 'treasure-chest';
export type AppSection = 'home' | 'games' | 'alphabet' | 'numbers' | 'draw' | 'vocal';

const NumbersBlocksIcon: React.FC<{ className?: string }> = ({ className = 'w-7 h-7' }) => (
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

interface HomeViewProps {
  onNavigate: (section: AppSection) => void;
  onStartGame: (game: GameId) => void;
  onOpenSettings: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigate,
  onStartGame,
  onOpenSettings,
}) => {
  const { progress } = useProgress();
  const { activeCurriculum } = useCurriculum();
  const audioConfig = useAudioConfig();
  const effectiveAudioMode = getEffectiveAudioMode(audioConfig);
  const homeAudioLabel = getHomeAudioLabel(audioConfig);
  const isOnlineLiveActive = effectiveAudioMode === 'online-live';
  const activeAlphabetCount = useMemo(
    () => resolveAlphabetConfig(activeCurriculum).letters.length,
    [activeCurriculum]
  );

  useEffect(() => {
    if (audioConfig.mode === 'gemini-live') {
      void checkLiveAvailability();
    }
  }, [audioConfig.mode]);

  const rank = getExplorerRank(progress.totalEarnedStars);
  const activeCompanion =
    TREASURE_STICKERS.find((s) => s.id === progress.activeCompanionId) ||
    TREASURE_STICKERS[0];

  const activityShortcuts: Array<{
    key: string;
    label: string;
    sublabel: string;
    icon: React.ComponentType<{ className?: string }>;
    tintBg: string;
    tintBorder: string;
    iconColor: string;
    onClick: () => void;
  }> = [
    {
      key: 'alphabet',
      label: 'Abécédaire',
      sublabel: `${activeAlphabetCount} lettres`,
      icon: BookOpen,
      tintBg: 'bg-[#E0F2FE]/60 hover:bg-[#E0F2FE]',
      tintBorder: 'border-[#BAE6FD]',
      iconColor: 'text-[#0284C7]',
      onClick: () => onNavigate('alphabet'),
    },
    {
      key: 'draw',
      label: 'Dessiner',
      sublabel: 'Ardoise libre',
      icon: Palette,
      tintBg: 'bg-[#ECFDF5]/70 hover:bg-[#ECFDF5]',
      tintBorder: 'border-[#A7F3D0]',
      iconColor: 'text-[#059669]',
      onClick: () => onNavigate('draw'),
    },
    {
      key: 'vocal',
      label: 'Test Vocal',
      sublabel: 'Parler au micro',
      icon: Mic,
      tintBg: 'bg-[#FEF2F2]/70 hover:bg-[#FEF2F2]',
      tintBorder: 'border-[#FECACA]',
      iconColor: 'text-[#DC2626]',
      onClick: () => onNavigate('vocal'),
    },
    {
      key: 'letter-hunt',
      label: 'Chasse Lettres',
      sublabel: 'Écouter & trouver',
      icon: Gamepad2,
      tintBg: 'bg-[#EEF2FF]/70 hover:bg-[#EEF2FF]',
      tintBorder: 'border-[#C7D2FE]',
      iconColor: 'text-[#4F46E5]',
      onClick: () => onStartGame('letter-hunt'),
    },
    {
      key: 'calligraphy',
      label: 'Tracer',
      sublabel: 'Calligraphie',
      icon: PenTool,
      tintBg: 'bg-[#FFFBEB]/80 hover:bg-[#FEF3C7]/70',
      tintBorder: 'border-[#FDE68A]',
      iconColor: 'text-[#D97706]',
      onClick: () => onStartGame('calligraphy'),
    },
    {
      key: 'numbers',
      label: 'Les chiffres',
      sublabel: 'Apprends à compter en arabe !',
      icon: NumbersBlocksIcon,
      tintBg: 'bg-[#FFFBEB]/85 hover:bg-[#FEF3C7]/80',
      tintBorder: 'border-[#FDE68A]',
      iconColor: 'text-[#D97706]',
      onClick: () => onNavigate('numbers'),
    },
  ];

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Decorative Bottom Landscape: Warm Dunes & Oasis Palm Trees (non-interactive, zero layout impact) */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"
      >
        <img
          src="/assets/home/bottom-dunes.webp"
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          className="w-full h-full object-cover object-bottom opacity-80"
        />
        <div className="absolute inset-x-0 top-0 h-[48%] bg-gradient-to-b from-[#F7F9FC] via-[#F7F9FC]/75 to-transparent" />
      </div>

      <div className="relative z-10 h-full max-w-6xl mx-auto px-3 sm:px-5 py-2.5 sm:py-4 flex flex-col justify-between gap-2.5 sm:gap-4 min-h-0 overflow-y-auto md:overflow-hidden">
        {/* Compact Hero Launcher Card */}
        <section className="relative overflow-hidden flex-1 min-h-0 bg-gradient-to-br from-[#E0F2FE] via-[#F0F9FF] to-[#FEF3C7] border border-[#BAE6FD] rounded-2xl sm:rounded-3xl p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          {/* Illustrated Blue Sky, Palms & Golden Palace Backdrop */}
          <img
            src="/assets/home/hero-backdrop.webp"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            decoding="async"
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center z-0"
          />

          <div className="relative z-10 md:col-span-7 flex flex-col justify-center gap-3 sm:gap-4">
            <div className="relative z-10 flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#F8FAFC]/90 border border-[#E2E8F0] flex items-center justify-center shrink-0 shadow-xs">
                <StoryIllustration id={activeCompanion.illustrationId} className="w-7 h-7" />
              </div>
              <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs sm:text-sm text-[#475569] [text-shadow:0_1px_6px_rgba(255,255,255,0.95),0_0_2px_rgba(255,255,255,0.95)]">
                <span className="font-bold text-[#0F172A]">{activeCompanion.title}</span>
                <span aria-hidden="true"> · </span>
                <span className="text-[#0369A1] font-semibold">{rank.title}</span>
                <span
                  aria-label={`Niveau scolaire actif : ${activeCurriculum.metadata.labelFr}`}
                  title={`Niveau scolaire : ${activeCurriculum.metadata.labelFr}`}
                  className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/90 border border-[#BAE6FD] text-[11px] font-extrabold text-[#0369A1] leading-none [text-shadow:none]"
                >
                  {activeCurriculum.metadata.code}
                </span>
              </div>
            </div>

            <h1 className="relative z-10 text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0F172A] tracking-tight leading-[1.12] max-w-lg [text-shadow:0_2px_10px_rgba(255,255,255,0.95),0_0_3px_rgba(255,255,255,0.95)]">
              Apprends l’arabe en t’amusant !
              <svg
                aria-hidden="true"
                viewBox="0 0 180 12"
                className="pointer-events-none select-none absolute left-10 -bottom-2 w-28 sm:w-36 h-2.5 drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]"
              >
                <path
                  d="M4,8 Q90,1 176,8"
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
              </svg>
            </h1>

            {/* Unboxed inline progress counters */}
            <div className="relative z-10 flex flex-wrap items-center gap-4 sm:gap-6 text-xs sm:text-sm font-semibold text-[#334155] [text-shadow:0_1px_6px_rgba(255,255,255,0.98),0_0_2px_rgba(255,255,255,0.98)]">
              <span className="inline-flex items-center gap-1.5 text-[#B45309] tabular-nums">
                <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]" />
                {progress.stars} étoiles
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#0369A1] tabular-nums">
                <BookOpen className="w-4 h-4 text-[#0284C7] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]" />
                {progress.masteredLetterIds.length} / {activeAlphabetCount} lettres
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#047857] tabular-nums">
                <Award className="w-4 h-4 text-[#059669] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]" />
                {progress.gamesPlayed} parties
              </span>
            </div>

            {/* Big Primary Action Buttons for 5-year-old */}
            <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onStartGame('letter-hunt')}
                className="min-h-[54px] px-5 sm:px-6 py-3 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2.5 shadow-sm transition-transform active:scale-[0.98] whitespace-nowrap"
              >
                <Play className="w-5 h-5 fill-white shrink-0" />
                <span>Jouer maintenant</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('games')}
                className="min-h-[54px] px-4 sm:px-5 py-3 rounded-2xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap"
              >
                <Sparkles className="w-5 h-5 text-[#0284C7] shrink-0" />
                <span>Tous les jeux</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                aria-label={`Configuration audio : ${homeAudioLabel}`}
                className={`min-h-[48px] px-3.5 py-2 rounded-2xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
                  isOnlineLiveActive
                    ? 'border-[#7DD3FC] bg-[#F0F9FF] hover:bg-[#E0F2FE] text-[#0369A1]'
                    : 'border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#475569]'
                }`}
              >
                {isOnlineLiveActive ? (
                  <Radio className="w-4 h-4 text-[#0284C7] shrink-0" />
                ) : (
                  <HardDrive className="w-4 h-4 text-[#64748B] shrink-0" />
                )}
                <span>{homeAudioLabel}</span>
              </button>
            </div>
          </div>

          {/* Mascot Illustration: Smiling Lion with Blue Scarf, Open Arabic Book & Magic Lantern */}
          <div className="relative z-10 md:col-span-5 h-36 sm:h-48 md:h-full max-h-[290px] rounded-2xl overflow-hidden border border-white/80 bg-[#E0F2FE]/45 shadow-sm">
            <SafeImage
              src="/assets/home/hero-lion.webp"
              alt="Le lion souriant d'Alif avec son écharpe bleue, son livre ouvert sur la lettre Alif et sa lanterne magique"
              className="w-full h-full object-cover object-[center_28%]"
              fallbackLabel="Alif"
            />
          </div>
        </section>

        {/* Direct Visual Activity Grid (Large Child-Friendly Tap Tiles) */}
        <section aria-label="Accès direct aux activités" className="shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">
            {activityShortcuts.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className={`min-h-[76px] sm:min-h-[86px] p-2.5 sm:p-3 rounded-2xl border backdrop-blur-[2px] ${item.tintBorder} ${item.tintBg} flex flex-col items-center justify-center text-center gap-1 transition-transform active:scale-[0.97]`}
                >
                  <Icon className={`w-6 h-6 sm:w-7 sm:h-7 ${item.iconColor} shrink-0`} />
                  <span className="text-xs sm:text-sm font-bold text-[#0F172A] leading-tight truncate max-w-full">
                    {item.label}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-medium text-[#64748B] truncate max-w-full">
                    {item.sublabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
