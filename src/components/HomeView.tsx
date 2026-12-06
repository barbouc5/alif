import React, { useEffect } from 'react';
import {
  Award,
  BookOpen,
  Gamepad2,
  Gem,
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
export type AppSection = 'home' | 'games' | 'alphabet' | 'draw' | 'vocal';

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
  const audioConfig = useAudioConfig();
  const effectiveAudioMode = getEffectiveAudioMode(audioConfig);
  const homeAudioLabel = getHomeAudioLabel(audioConfig);
  const isOnlineLiveActive = effectiveAudioMode === 'online-live';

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
      sublabel: '28 lettres',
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
      key: 'treasure-chest',
      label: 'Coffre Trésors',
      sublabel: 'Mots & étoiles',
      icon: Gem,
      tintBg: 'bg-[#FFFBEB]/85 hover:bg-[#FEF3C7]/80',
      tintBorder: 'border-[#FDE68A]',
      iconColor: 'text-[#D97706]',
      onClick: () => onStartGame('treasure-chest'),
    },
  ];

  return (
    <div className="h-full max-w-6xl mx-auto px-3 sm:px-5 py-2.5 sm:py-4 flex flex-col justify-between gap-2.5 sm:gap-4 min-h-0 overflow-y-auto md:overflow-hidden">
      {/* Compact Hero Launcher Card */}
      <section className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
        <div className="md:col-span-7 flex flex-col justify-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center shrink-0">
              <StoryIllustration id={activeCompanion.illustrationId} className="w-7 h-7" />
            </div>
            <div className="min-w-0 text-xs sm:text-sm text-[#475569]">
              <span className="font-bold text-[#0F172A]">{activeCompanion.title}</span>
              <span aria-hidden="true"> · </span>
              <span className="text-[#0284C7] font-semibold">{rank.title}</span>
            </div>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0F172A] tracking-tight leading-[1.12] max-w-lg">
            Apprends l’arabe en t’amusant !
          </h1>

          {/* Unboxed inline progress counters */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs sm:text-sm font-semibold text-[#334155]">
            <span className="inline-flex items-center gap-1.5 text-[#D97706] tabular-nums">
              <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706]" />
              {progress.stars} étoiles
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#0369A1] tabular-nums">
              <BookOpen className="w-4 h-4 text-[#0284C7]" />
              {progress.masteredLetterIds.length} / 28 lettres
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#059669] tabular-nums">
              <Award className="w-4 h-4 text-[#059669]" />
              {progress.gamesPlayed} parties
            </span>
          </div>

          {/* Big Primary Action Buttons for 5-year-old */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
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

        {/* Mascot Illustration */}
        <div className="md:col-span-5 h-36 sm:h-48 md:h-full max-h-[290px] rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#F8FAFC]">
          <SafeImage
            src="/src/assets/images/hero_arabic_mascot_1796453063479.jpg"
            alt="Le petit fennec explorateur avec son livre d'arabe"
            className="w-full h-full object-cover"
            fallbackLabel="Alif & MBA"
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
                className={`min-h-[76px] sm:min-h-[86px] p-2.5 sm:p-3 rounded-2xl border ${item.tintBorder} ${item.tintBg} flex flex-col items-center justify-center text-center gap-1 transition-transform active:scale-[0.97]`}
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
  );
};
