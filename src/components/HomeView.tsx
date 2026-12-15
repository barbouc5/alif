import { useUiLocale } from '../curriculum/UiLocaleContext';
import React, { useEffect, useMemo } from 'react';
import {
  Award,
  BookOpen,
  ChevronDown,
  HardDrive,
  Play,
  Radio,
  Sparkles,
  Star,
} from 'lucide-react';
import { getExplorerRank, TREASURE_STICKERS } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { buildSchoolLevelOptions } from '../curriculum/curriculumRegistry';
import { resolveAlphabetConfig } from '../curriculum/activityConfig';
import { resolveHomePresentation } from '../curriculum/navigationConfig';
import type { ActivityInstanceId, CurriculumThemeTarget, SchoolLevelId } from '../curriculum/types';
import {
  checkLiveAvailability,
  getEffectiveAudioMode,
  getHomeAudioLabel,
  useAudioConfig,
} from '../utils/audioModeConfig';
import { SafeImage } from './SafeImage';
import { StoryIllustration } from './StoryIllustration';
import { BottomPedagogicalNav } from './ui/BottomPedagogicalNav';
import { useSupervisor } from './ui/SupervisorContext';

export type GameId =
  | 'letter-hunt'
  | 'word-builder'
  | 'calligraphy'
  | 'memory'
  | 'alphabet-order'
  | 'draw-word'
  | 'treasure-chest';
export type AppSection = 'home' | 'games' | 'alphabet' | 'numbers' | 'draw' | 'vocal';

interface HomeViewProps {
  onNavigate: (section: AppSection) => void;
  onStartGame: (
    game: GameId,
    options?: { letterId?: string; chapter?: number | 'all' }
  ) => void;
  onStartActivity?: (
    activityId: ActivityInstanceId,
    options?: { difficultyId?: string; chapter?: number | 'all'; letterId?: string }
  ) => void;
  onOpenSettings: () => void;
  onSchoolLevelChanged?: () => void;
  legacyLayout?: boolean;
  onOpenAnnualProgram?: () => void;
  onOpenCategory?: (categoryId: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onNavigate,
  onStartGame,
  onStartActivity,
  onOpenSettings,
  onSchoolLevelChanged,
  legacyLayout = true,
  onOpenAnnualProgram,
  onOpenCategory,
}) => {
  const { t: uiTranslate, legacy: uiLegacy, heritage } = useUiLocale();
  const { progress, schoolLevelId, setSchoolLevelId } = useProgress();
  const { activeCurriculum, applicationConfig, availableCurricula } = useCurriculum();
  const supervisorEnabled = useSupervisor()?.preferences.enabled;
  const audioConfig = useAudioConfig();
  const effectiveAudioMode = getEffectiveAudioMode(audioConfig);
  const homeAudioLabel = getHomeAudioLabel(audioConfig);
  const isOnlineLiveActive = effectiveAudioMode === 'online-live';
  const activeAlphabetCount = useMemo(
    () => resolveAlphabetConfig(activeCurriculum).letters.length,
    [activeCurriculum]
  );
  const homePresentation = useMemo(
    () => resolveHomePresentation(activeCurriculum),
    [activeCurriculum]
  );
  const homeText = (key: keyof typeof homePresentation, fallback: string) =>
    heritage(`curricula.${activeCurriculum.metadata.id}.homePresentation.${key}`, fallback);

  const handleTriggerTarget = (target: CurriculumThemeTarget) => {
    if (target.kind === 'category') {
      onOpenCategory?.(target.categoryId);
      return;
    }
    if (target.kind === 'activity') {
      if (onStartActivity) {
        onStartActivity(target.activityId, {
          ...(target.difficultyId !== undefined ? { difficultyId: target.difficultyId } : {}),
          ...(target.chapter !== undefined ? { chapter: target.chapter } : {}),
        });
      }
      return;
    }
    if (target.kind === 'game') {
      onStartGame(
        target.gameId,
        target.chapter !== undefined ? { chapter: target.chapter } : undefined
      );
    } else if (target.kind === 'section') {
      onNavigate(target.section);
    }
  };

  useEffect(() => {
    if (audioConfig.mode === 'gemini-live') {
      void checkLiveAvailability();
    }
  }, [audioConfig.mode]);

  const rank = getExplorerRank(progress.totalEarnedStars);
  const activeCompanion =
    TREASURE_STICKERS.find((s) => s.id === progress.activeCompanionId) ||
    TREASURE_STICKERS[0];
  const showSupervisorAtHome = supervisorEnabled && activeCompanion.illustrationId === 'fox';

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

      <div className="relative z-10 h-full max-w-6xl mx-auto px-3 sm:px-5 py-2.5 sm:py-4 flex flex-col justify-between gap-2.5 sm:gap-4 min-h-0 overflow-y-auto">
        {/* Compact Hero Launcher Card */}
        <section className="relative overflow-hidden grow shrink-0 bg-gradient-to-br from-[#E0F2FE] via-[#F0F9FF] to-[#FEF3C7] border border-[#BAE6FD] rounded-2xl sm:rounded-3xl p-4 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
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
              {showSupervisorAtHome ? (
                <div data-supervisor-home-anchor="" aria-hidden="true" className={legacyLayout ? "h-10 w-10 shrink-0" : "h-11 w-11 shrink-0"} />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-[#F8FAFC]/90 border border-[#E2E8F0] flex items-center justify-center shrink-0 shadow-xs">
                  <StoryIllustration id={activeCompanion.illustrationId} className="w-7 h-7" />
                </div>
              )}
              <div data-supervisor-home-label="" className="min-w-0 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs sm:text-sm text-[#475569] [text-shadow:0_1px_6px_rgba(255,255,255,0.95),0_0_2px_rgba(255,255,255,0.95)]">
                <span className="font-bold text-[#0F172A]">{uiLegacy(activeCompanion.title)}</span>
                <div className="inline-flex items-center gap-x-1.5">
                  <span aria-hidden="true"> · </span>
                  <span className="text-[#0369A1] font-semibold">{uiLegacy(rank.title)}</span>
                  <div className="relative inline-flex items-center [text-shadow:none]">
                    <select data-home-level value={schoolLevelId} aria-label={`${uiTranslate("navigation.level")} · ${uiTranslate("screens.homeView.text004", { p0: activeCurriculum.metadata.labelFr })}`}
                      title={uiTranslate("screens.homeView.text005", { p0: activeCurriculum.metadata.labelFr })}
                      className="min-h-[44px] min-w-[60px] shrink-0 appearance-none rounded-xl border border-[#BAE6FD] bg-white/90 pe-6 ps-2 text-xs font-extrabold text-[#0369A1]"
                      onChange={async (event) => {
                        if (await setSchoolLevelId(event.currentTarget.value as SchoolLevelId)) onSchoolLevelChanged?.();
                      }}>
                      {buildSchoolLevelOptions(availableCurricula).map(option => (
                        <option key={option.levelId} value={option.levelId} disabled={!option.selectable}>{option.code}</option>
                      ))}
                    </select>
                    <ChevronDown aria-hidden="true" className="pointer-events-none absolute end-1.5 h-4 w-4 text-[#0369A1]" />
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 flex flex-col gap-1.5">
              <h1 className="relative text-2xl sm:text-3xl lg:text-4xl font-bold text-[#0F172A] tracking-tight leading-[1.12] max-w-lg [text-shadow:0_2px_10px_rgba(255,255,255,0.95),0_0_3px_rgba(255,255,255,0.95)]">
                {homeText('heroTitleFr', homePresentation.heroTitleFr)}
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
              {homePresentation.heroSubtitleFr && (
                <p className="text-xs sm:text-sm font-semibold text-[#334155] max-w-lg pt-1 [text-shadow:0_1px_6px_rgba(255,255,255,0.96),0_0_2px_rgba(255,255,255,0.96)]">
                  {homeText('heroSubtitleFr', homePresentation.heroSubtitleFr)}
                </p>
              )}
            </div>

            {/* Unboxed inline progress counters */}
            <div className="relative z-10 flex flex-wrap items-center gap-4 sm:gap-6 text-xs sm:text-sm font-semibold text-[#334155] [text-shadow:0_1px_6px_rgba(255,255,255,0.98),0_0_2px_rgba(255,255,255,0.98)]">
              <span className="inline-flex items-center gap-1.5 text-[#B45309] tabular-nums">
                <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]" />{uiTranslate("screens.homeView.text001", { p0: progress.stars })}</span>
              <span className="inline-flex items-center gap-1.5 text-[#0369A1] tabular-nums">
                <BookOpen className="w-4 h-4 text-[#0284C7] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]" />{uiTranslate("screens.homeView.text002", { p0: progress.masteredLetterIds.length, p1: activeAlphabetCount })}</span>
              <span className="inline-flex items-center gap-1.5 text-[#047857] tabular-nums">
                <Award className="w-4 h-4 text-[#059669] drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]" />{uiTranslate("screens.homeView.text003", { p0: progress.gamesPlayed })}</span>
            </div>

            {/* Big Primary Action Buttons for children */}
            <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
              {(onOpenAnnualProgram || homePresentation.primaryCtaAvailable) && (
                <button
                  type="button"
                  data-annual-program-entry={onOpenAnnualProgram ? true : undefined}
                  onClick={onOpenAnnualProgram ?? (() => handleTriggerTarget(homePresentation.primaryCtaTarget))}
                  className="min-h-[54px] px-5 sm:px-6 py-3 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2.5 shadow-sm transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  <Play className="w-5 h-5 fill-white shrink-0" />
                  <span>{homeText('primaryCtaLabelFr', homePresentation.primaryCtaLabelFr)}</span>
                </button>
              )}

              {homePresentation.secondaryCtaAvailable && (
                <button
                  type="button"
                  onClick={() => handleTriggerTarget(homePresentation.secondaryCtaTarget)}
                  className="min-h-[54px] px-4 max-[359px]:px-2 sm:px-5 py-3 rounded-2xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  <Sparkles className="w-5 h-5 text-[#0284C7] shrink-0" />
                  <span>{homeText('secondaryCtaLabelFr', homePresentation.secondaryCtaLabelFr)}</span>
                </button>
              )}

              {legacyLayout && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label={uiTranslate("screens.homeView.text006", { p0: homeAudioLabel })}
                  className={`min-h-[48px] px-3.5 max-[359px]:px-2 py-2 rounded-2xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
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
                  <span>{uiLegacy(homeAudioLabel)}</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative z-10 md:col-span-5 h-36 sm:h-48 md:h-full max-h-[290px] rounded-2xl overflow-hidden border border-white/80 bg-white shadow-sm">
            <SafeImage
              src="/assets/home/hero-arabic-letters-and-numbers.jpg"
              alt={uiTranslate("screens.homeView.text007")}
              className="w-full h-full object-cover"
              fallbackLabel={applicationConfig.name}
            />
          </div>
        </section>

        {/* Unified Primary Bottom Pedagogical Navigation (Large Child-Friendly Tap Cards) */}
        <BottomPedagogicalNav
          variant="cards"
          activeSection="home"
          activeGame={null}
          activeActivityId={null}
          onNavigate={onNavigate}
          onStartGame={onStartGame}
          onStartActivity={onStartActivity}
          onOpenCategory={onOpenCategory}
        />
      </div>
    </div>
  );
};
