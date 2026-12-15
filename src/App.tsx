import { useUiLocale } from './curriculum/UiLocaleContext';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  HardDrive,
  Power,
  SlidersHorizontal,
  Star,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ProgressProvider, StorageAdapter, useProgress } from './context/ProgressContext';
import { CurriculumProvider, useCurriculum } from './curriculum/CurriculumContext';
import { ActivePedagogyProvider } from './curriculum/ActivePedagogyContext';
import { CurriculumManager, curriculumManager } from './curriculum/curriculumRegistry';
import { resolveLearningPathStepById } from './curriculum/learningPaths';
import { resolveAlphabetConfig } from './curriculum/activityConfig';
import { GAME_TO_ACTIVITY_ID, SECTION_TO_ACTIVITY_ID, resolveActivityLaunchTarget, resolveAlphabetShortcut, resolveCurriculumNavEntries } from './curriculum/navigationConfig';
import { annualLessons, type AnnualLocation } from './curriculum/annualPlan';
import type { ActivityInstanceId } from './curriculum/types';
import { AppSection, GameId, HomeView } from './components/HomeView';
import { MiniGamesHub } from './components/MiniGamesHub';
import { AlphabetExplorer } from './components/AlphabetExplorer';
import { NumbersView } from './components/NumbersView';
import { DrawAnimalsView } from './components/DrawAnimalsView';
import { TestVocalView } from './components/TestVocalView';
import { TreasureChestView } from './components/TreasureChestView';
import { LetterHuntGame } from './components/games/LetterHuntGame';
import { WordBuilderGame } from './components/games/WordBuilderGame';
import { WritingSlateGame } from './components/games/WritingSlateGame';
import { CalligraphyTraceGame } from './components/games/CalligraphyTraceGame';
import { MemoryPairsGame } from './components/games/MemoryPairsGame';
import { AlphabetOrderGame } from './components/games/AlphabetOrderGame';
import { DrawMissingLetterGame } from './components/games/DrawMissingLetterGame';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AudioConfigModal } from './components/AudioConfigModal';
import { LearningPathsModal } from './components/LearningPathsModal';
import { AnnualProgramPage } from './components/AnnualProgramPage';
import { ProgressionOverviewModal } from './components/ProgressionOverviewModal';
import { BottomPedagogicalNav } from './components/ui/BottomPedagogicalNav';
import { PedagogicalSubnavContext } from './components/ui/PedagogicalSubnav';
import { SettingsPanel } from './components/ui/SettingsPanel';
import { AlifAbout } from './components/ui/AlifAbout';
import { ExitAppModal } from './components/ui/ExitAppModal';
import { useAudioConfig } from './utils/audioModeConfig';
import { useEnrichmentStatus } from './utils/dynamicEnrichmentService';
import { playSoundEffect, stopSpeech, warmAudioManifest } from './utils/soundEngine';
import { requestAppExit } from './utils/appExit';
import { PedagogicalSupervisorProvider } from './components/ui/PedagogicalSupervisor';
import { SupervisorSource, useSupervisor } from './components/ui/SupervisorContext';
import { UiLocaleProvider } from './curriculum/UiLocaleContext';
import { GlobalNavigation } from './components/learning/GlobalNavigation';
import { LearningInteractionHost } from './components/learning/LearningInteractionHost';

type AnnualMenuSession = {
  levelId: string;
  categoryId: string;
  entryLessonId?: string;
  contextId?: string;
  location: AnnualLocation;
  restoreOrigin: () => void;
  leftOrigin: boolean;
};

const AppShell: React.FC = () => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const {
    progress,
    levelProgress,
    resetId,
    retryProgressSave,
    schoolLevelId,
    pedagogicalProgress,
    activePathContext,
    setActivePathContext,
    completePathStep,
    toggleSound,
  } = useProgress();
  const { activeCurriculum, getActivityToolBinding, getActivityConfig } = useCurriculum();
  const supervisor = useSupervisor();
  const audioConfig = useAudioConfig();
  const enrichmentStatus = useEnrichmentStatus();
  const [section, setSection] = useState<AppSection>('home');
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [activeActivityId, setActiveActivityId] = useState<ActivityInstanceId | null>(null);
  const [activityLaunch, setActivityLaunch] = useState(0);
  const [activityDifficultyId, setActivityDifficultyId] = useState<string | undefined>(undefined);
  const [traceLetterId, setTraceLetterId] = useState<string | undefined>(undefined);
  const [huntChapter, setHuntChapter] = useState<number | 'all'>(1);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAudioConfigOpen, setIsAudioConfigOpen] = useState(false);
  const [isLearningPathsOpen, setIsLearningPathsOpen] = useState(false);
  const [annualVisit, setAnnualVisit] = useState(0);
  const [annualLocation, setAnnualLocation] = useState<AnnualLocation>({});
  const [annualAssessmentEntryId, setAnnualAssessmentEntryId] = useState<string>();
  const [annualMenuSession, setAnnualMenuSession] = useState<AnnualMenuSession | null>(null);
  const menuSession = annualMenuSession?.levelId === schoolLevelId ? annualMenuSession : null;
  const annualOpener = useRef<HTMLElement | null>(null);
  const [annualActivityId, setAnnualActivityId] = useState<ActivityInstanceId | null>(null);
  const [isProgressionOpen, setIsProgressionOpen] = useState(false);
  const [exitModalMode, setExitModalMode] = useState<'confirm' | 'closed' | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const [exitSaveFailed, setExitSaveFailed] = useState(false);

  const categories = useMemo(() => resolveCurriculumNavEntries(
    activeCurriculum, resolveAlphabetConfig(activeCurriculum).letters.length, 'dock'
  ), [activeCurriculum]);
  const collection = categories.find((item) => item.id === menuSession?.categoryId && item.annualCollection);
  const activeCategory = categories.find((item) => item.id === activeCategoryId);
  const traceShortcut = section === 'alphabet' && resolveAlphabetShortcut(activeCurriculum, activeActivityId, 'traceActivityId');
  const quizShortcut = section === 'alphabet' && resolveAlphabetShortcut(activeCurriculum, activeActivityId, 'quizActivityId');

  const isOnlinePref = audioConfig.mode === 'gemini-live';
  const isEnrichmentUnavailable =
    isOnlinePref && enrichmentStatus.state === 'unavailable';
  const isEnrichmentSuspended =
    isOnlinePref && enrichmentStatus.state === 'suspended';
  const isEnrichmentActive =
    isOnlinePref && enrichmentStatus.state === 'active';

  const handleConfirmExit = async () => {
    if (isExiting) return;
    setIsExiting(true);
    try {
      const saved = await retryProgressSave();
      if (!saved && !exitSaveFailed) {
        setExitSaveFailed(true);
        return;
      }
      const result = await requestAppExit();
      setExitModalMode(result === 'fallback-screen' ? 'closed' : null);
    } finally {
      setIsExiting(false);
    }
  };

  useEffect(() => {
    warmAudioManifest();
    return stopSpeech;
  }, []);

  const resetNavigation = (next: AppSection) => {
    stopSpeech();
    setActivePathContext(null);
    setAnnualActivityId(null);
    setActiveCategoryId(null);
    setActiveGame(null);
    setActiveActivityId(null);
    setActivityDifficultyId(undefined);
    setTraceLetterId(undefined);
    setSection(next);
  };

  const handleStartActivity = (
    activityId: ActivityInstanceId,
    options?: {
      difficultyId?: string;
      chapter?: number | 'all';
      letterId?: string;
      preservePathContext?: boolean;
      preserveAnnualMenuSession?: boolean;
    }
  ): boolean => {
    const launch = resolveActivityLaunchTarget(activeCurriculum, activityId, options);
    if (!launch.ok) {
      console.warn(
        `[AlifNav] Refus d'ouverture de l'instance "${activityId}" (${launch.code}): ${launch.message}`
      );
      return false;
    }

    stopSpeech();
    setAnnualActivityId(null);
    if (activeCurriculum.annualPlan) setIsLearningPathsOpen(false);
    if (!options?.preserveAnnualMenuSession) setAnnualMenuSession(null);
    setActivityLaunch((launchNumber) => launchNumber + 1);
    const parent = categories.find((category) => category.activityIds.includes(launch.activityId));
    setActiveCategoryId(parent?.id ?? null);
    if (!options?.preservePathContext) {
      setActivePathContext(null);
    }

    if (launch.routeKind === 'game') {
      setTraceLetterId(launch.letterId);
      setHuntChapter(launch.chapter ?? 1);
      setActiveActivityId(launch.activityId);
      setActivityDifficultyId(launch.difficultyId);
      setSection('games');
      setActiveGame(launch.routeTargetId as GameId);
      return true;
    }

    setActiveGame(null);
    setTraceLetterId(undefined);
    setActiveActivityId(launch.activityId);
    setActivityDifficultyId(launch.difficultyId);
    setSection(launch.routeTargetId as AppSection);
    return true;
  };

  const handleNavigate = (next: AppSection) => {
    setAnnualMenuSession(null);
    if (activeCurriculum.annualPlan) setIsLearningPathsOpen(false);
    const activityId = SECTION_TO_ACTIVITY_ID[next];
    if (activityId) handleStartActivity(activityId);
    else resetNavigation(next);
  };

  const handleStartGame = (game: GameId, options?: { letterId?: string; chapter?: number | 'all' }) => {
    handleStartActivity(GAME_TO_ACTIVITY_ID[game], options);
  };

  const handleOpenGuidedProgram = (resume = false) => {
    setAnnualMenuSession(null);
    setAnnualActivityId(null);
    setAnnualAssessmentEntryId(undefined);
    const plan = activeCurriculum.annualPlan;
    const lessons = plan ? annualLessons(plan) : [];
    const resumable = resume ? lessons.find((lesson) => {
      const position = levelProgress.annualLearning?.[lesson.id];
      return Boolean(position && !position.finished && (!lesson.learningSteps?.length || lesson.learningSteps.some((step) => step.id === position.stepId)));
    }) : undefined;
    const lesson = resumable ?? lessons[0];
    const position = resume && resumable && lesson?.id === resumable.id
      ? levelProgress.annualLearning?.[lesson.id] : undefined;
    const stepId = lesson?.learningSteps?.some((step) => step.id === position?.stepId)
      ? position?.stepId : lesson?.learningSteps?.[0]?.id;
    const location = lesson ? {
      unitId: plan!.units.find((unit) => unit.sequences.some((sequence) => sequence.lessons.includes(lesson)))?.id,
      lessonId: lesson.id,
      ...(stepId ? { stepId } : {}),
    } : {};
    setAnnualLocation(location);
    annualOpener.current = document.activeElement as HTMLElement | null;
    setAnnualVisit((visit) => visit + 1);
    setIsLearningPathsOpen(true);
  };

  const handleOpenProgramLocation = (location: AnnualLocation) => {
    setAnnualMenuSession(null);
    setAnnualAssessmentEntryId(undefined);
    setAnnualActivityId(null);
    setAnnualLocation(location);
    setAnnualVisit((visit) => visit + 1);
    setIsLearningPathsOpen(true);
  };

  const handleOpenProgramAssessment = (assessmentId: string, location?: AnnualLocation) => {
    setAnnualMenuSession(null);
    setAnnualActivityId(null);
    if (location) setAnnualLocation(location);
    setAnnualAssessmentEntryId(assessmentId);
    setAnnualVisit((visit) => visit + 1);
    setIsLearningPathsOpen(true);
  };

  const handleOpenProgramActivity = (activityId: string) => {
    if (handleStartActivity(activityId as ActivityInstanceId, { preserveAnnualMenuSession: true })) {
      setAnnualActivityId(activityId as ActivityInstanceId);
    }
  };

  const handleOpenCategory = (categoryId: string) => {
    const category = categories.find((item) => item.id === categoryId);
    if (category && (category.targetAnnualLocation || category.annualCollection)) {
      stopSpeech();
      setAnnualAssessmentEntryId(undefined);
      annualOpener.current = document.activeElement as HTMLElement | null;
      const previous = isLearningPathsOpen ? menuSession : null;
      setAnnualVisit((visit) => visit + 1);
      setAnnualMenuSession({
        levelId: schoolLevelId,
        categoryId,
        entryLessonId: category.targetAnnualLocation?.lessonId,
        contextId: previous?.categoryId === categoryId ? previous.contextId : undefined,
        location: category.targetAnnualLocation ?? {},
        leftOrigin: previous?.leftOrigin ?? false,
        restoreOrigin: previous?.restoreOrigin ?? (() => {
          setSection(section);
          setActiveCategoryId(activeCategoryId);
          setActiveGame(activeGame);
          setActiveActivityId(activeActivityId);
          setActivityDifficultyId(activityDifficultyId);
          setTraceLetterId(traceLetterId);
          setHuntChapter(huntChapter);
          setActivePathContext(activePathContext);
        }),
      });
      setIsLearningPathsOpen(true);
      return;
    }
    if (!category?.targetActivityId) return;
    handleStartActivity(category.targetActivityId, {
      difficultyId: category.targetDifficultyId, chapter: category.targetChapter,
    });
  };

  const handleSelectSubActivity = (activityId: ActivityInstanceId) => {
    if (!activeCategory?.activityIds.includes(activityId) || activeActivityId === activityId) return;
    const isDefault = activityId === activeCategory.targetActivityId;
    handleStartActivity(activityId, isDefault ? {
      difficultyId: activeCategory.targetDifficultyId, chapter: activeCategory.targetChapter,
    } : undefined);
  };

  const handleLaunchPathStep = (
    pathId: string,
    stepId: string,
    activityId: ActivityInstanceId,
    difficultyId?: string
  ) => {
    const resolved = resolveLearningPathStepById(
      activeCurriculum,
      pathId,
      stepId,
      pedagogicalProgress
    );
    const requiredStepIds = resolved
      ? resolved.path.steps.filter((s) => !s.step.optional).map((s) => s.step.id)
      : [];

    const launched = handleStartActivity(activityId, {
      difficultyId,
      preservePathContext: true,
    });
    if (launched) {
      setActivePathContext({
        pathId,
        stepId,
        activityId,
        difficultyId,
        requiredStepIds,
      });
    }
  };

  const handleBackFromActivity = () => {
    const returnToAnnual = annualActivityId !== null && annualActivityId === activeActivityId;
    resetNavigation(activeCategory || activePathContext || returnToAnnual ? 'home' : 'games');
    if (activePathContext || returnToAnnual) setIsLearningPathsOpen(true);
  };

  const handleSchoolLevelChanged = () => {
    resetNavigation('home');
    setAnnualMenuSession(null);
    setAnnualLocation({});
    setAnnualAssessmentEntryId(undefined);
    setIsLearningPathsOpen(false);
    setIsSettingsOpen(false);
  };

  const resolvedActivePathStep = useMemo(() => {
    if (!activePathContext) return null;
    return resolveLearningPathStepById(
      activeCurriculum,
      activePathContext.pathId,
      activePathContext.stepId,
      pedagogicalProgress
    );
  }, [activeCurriculum, activePathContext, pedagogicalProgress]);

  const nextAvailablePathStep = useMemo(() => {
    if (!resolvedActivePathStep) return null;
    const { path, step } = resolvedActivePathStep;
    return (
      path.steps.find((s, idx) => idx > step.index && s.available) ?? null
    );
  }, [resolvedActivePathStep]);

  const annualPage = isLearningPathsOpen && activeCurriculum.annualPlan;
  const learningShell = schoolLevelId !== '1P';
  const isHomeView = !annualPage && section === 'home' && !activeCategory && activeGame === null;
  const activitySubnav = activeCategory && activeActivityId && activeCategory.activityIds.length > 1
    ? { category: activeCategory, activeActivityId, onSelect: handleSelectSubActivity }
    : null;

  return (
    <div className="h-[100dvh] flex flex-col bg-[#F7F9FC] text-[#0F172A] overflow-hidden">
      <header data-alif-shell="global" className="shrink-0 bg-white border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-1 sm:px-3.5 h-[48px] md:h-[52px] flex items-center justify-between gap-1">
          <div className="flex shrink-0 items-center">
            {!isHomeView && <GlobalNavigation categories={categories} activeCategory={menuSession?.categoryId ?? activeCategoryId}
              isProgram={Boolean(annualPage)} programPlan={annualPage ? activeCurriculum.annualPlan : undefined}
              programLabel={`Programme ${activeCurriculum.metadata.code}`}
              programLocation={menuSession?.location ?? annualLocation}
              onProgramLocation={handleOpenProgramLocation} onProgramAssessment={handleOpenProgramAssessment}
              onProgramActivity={handleOpenProgramActivity}
              programActivityLabel={(id) => getActivityConfig(id as ActivityInstanceId)?.labelFr ?? id}
              onCategory={handleOpenCategory} onHome={() => handleNavigate('home')}
              onProgram={activeCurriculum.annualPlan || activeCurriculum.learningPaths?.length ? () => handleOpenGuidedProgram() : undefined}
              onHelp={learningShell && supervisor?.preferences.enabled ? supervisor.openAssistance : undefined}
              onProgress={() => setIsProgressionOpen(true)} />}
            <AlifAbout wordmark={learningShell && !isHomeView} />
          </div>

          {/* Pinned Utility Actions (Stars, Sound, Mode & Online Status, Réglages, Quitter) */}
          <div className="flex shrink-0 items-center gap-1 max-[359px]:gap-0.5 sm:gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#D97706] tabular-nums px-1 max-[359px]:px-0 whitespace-nowrap" data-global-stars
              aria-label={uiTranslate("screens.homeView.text001", { p0: progress.stars })}>
              <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D97706] shrink-0" />
              {progress.stars}
            </span>

            <button
              type="button"
              data-global-audio
              onClick={() => {
                const nextEnabled = !progress.soundEnabled;
                toggleSound();
                if (nextEnabled) {
                  playSoundEffect('success', true);
                } else {
                  stopSpeech();
                }
              }}
              aria-label={progress.soundEnabled ? uiTranslate("screens.app.text006") : uiTranslate("screens.app.text007")}
              className={`min-w-[44px] min-h-[44px] rounded-xl border flex items-center justify-center shrink-0 transition-colors active:scale-[0.97] ${
                progress.soundEnabled
                  ? 'bg-[#E0F2FE] border-[#BAE6FD] text-[#0369A1]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B]'
              }`}
            >
              {progress.soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              data-global-mode={isOnlinePref ? "live" : "local"}
              onClick={() => setIsAudioConfigOpen(true)}
              aria-label={
                isOnlinePref
                  ? uiTranslate("screens.app.text008", { p0: enrichmentStatus.label })
                  : uiTranslate("screens.app.text009")
              }
              title={
                isOnlinePref
                  ? uiTranslate("screens.app.text010", { p0: enrichmentStatus.label, p1: enrichmentStatus.detail ? ` (${enrichmentStatus.detail})` : '' })
                  : uiTranslate("screens.app.text011")
              }
              className={`min-h-[44px] min-w-[44px] px-2 sm:px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.97] ${
                isOnlinePref
                  ? isEnrichmentUnavailable || isEnrichmentSuspended
                    ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309] hover:bg-[#FEF3C7]'
                    : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5]'
                  : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9]'
              }`}
            >
              {isOnlinePref ? (
                isEnrichmentUnavailable ? (
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Wifi className="w-3.5 h-3.5 shrink-0" />
                )
              ) : (
                <HardDrive className="w-3.5 h-3.5 shrink-0 text-[#475569]" />
              )}
              <span className="max-[389px]:sr-only">{isOnlinePref ? uiTranslate("screens.app.text012") : uiTranslate("screens.app.text013")}</span>
              {isOnlinePref && (
                <span className="hidden md:inline-flex items-center gap-1 text-[10px] font-semibold opacity-85 border-l border-current/20 pl-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isEnrichmentActive
                        ? 'bg-[#059669] animate-pulse'
                        : isEnrichmentSuspended
                        ? 'bg-[#D97706]'
                        : isEnrichmentUnavailable
                        ? 'bg-[#DC2626]'
                        : 'bg-[#0284C7]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{uiLegacy(enrichmentStatus.label)}</span>
                </span>
              )}
            </button>

            <button
              type="button"
              data-global-settings
              onClick={() => setIsSettingsOpen(true)}
              aria-label={uiTranslate("screens.app.text014")}
              title={uiTranslate("settings.title")}
              className="min-h-[44px] min-w-[44px] px-2 sm:px-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.97]"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span className="hidden sm:inline">{uiTranslate("settings.title")}</span>
            </button>

            <button
              type="button"
              data-global-exit
              onClick={() => {
                setExitSaveFailed(false);
                setExitModalMode('confirm');
              }}
              aria-label={uiTranslate("screens.app.text015")}
              title={uiTranslate("screens.app.text015")}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#475569] hover:text-[#DC2626] inline-flex items-center justify-center shrink-0 transition-colors active:scale-[0.97]"
            >
              <Power className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
        <OfflineIndicator />
      </header>

      {/* Thematic Learning Path Step Banner (only visible when launched from a path) */}
      {!annualPage && resolvedActivePathStep && activePathContext && (
        <div className="shrink-0 bg-[#E0F2FE] border-b border-[#BAE6FD] px-3 py-1.5">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span className="text-xs font-bold text-[#0369A1] truncate">{uiTranslate("screens.app.text001", { p0: resolvedActivePathStep.path.config.labelFr })}{' '}
                {resolvedActivePathStep.step.index + 1}/
                {resolvedActivePathStep.path.steps.length} :{' '}
                {uiLegacy(resolvedActivePathStep.step.labelFr)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!resolvedActivePathStep.step.completed ? (
                <button
                  type="button"
                  onClick={() =>
                    completePathStep(
                      activePathContext.pathId,
                      activePathContext.stepId,
                      activePathContext.activityId,
                      schoolLevelId,
                      activePathContext.requiredStepIds
                    )
                  }
                  className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#7DD3FC] hover:bg-[#F0F9FF] text-[#0369A1] text-xs font-bold inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{uiTranslate("screens.app.text002")}</span>
                </button>
              ) : (
                nextAvailablePathStep && (
                  <button
                    type="button"
                    onClick={() =>
                      handleLaunchPathStep(
                        activePathContext.pathId,
                        nextAvailablePathStep.step.id,
                        nextAvailablePathStep.step.activityId,
                        nextAvailablePathStep.step.difficultyId
                      )
                    }
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <span>{uiTranslate("screens.app.text003")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => handleOpenGuidedProgram()}
                className="min-h-[34px] px-2.5 rounded-lg bg-white/90 border border-[#BAE6FD] hover:bg-white text-[#0F172A] text-xs font-bold"
              >{uiTranslate("screens.app.text004")}</button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Stage (flex-1 min-h-0 maximizes child activity viewport; keyed on active school level for clean unmount/remount on level switch) */}
      <main key={`${schoolLevelId}:${resetId ?? 'initial'}`} className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <ActivePedagogyProvider key={activityLaunch} curriculum={activeCurriculum} activityId={activeActivityId} path={activePathContext}>
          {!annualPage && <SupervisorSource page={isHomeView ? `home:${schoolLevelId}:${resetId ?? ''}` : `${section}:${activityLaunch}:${resetId ?? ''}`} />}
        <PedagogicalSubnavContext.Provider value={annualPage || learningShell ? null : activitySubnav}>
          <LearningInteractionHost enabled={learningShell && !annualPage && !isHomeView}
            context={activeCategory?.label}
            active={activeActivityId}
            options={(activeCategory?.activityIds ?? []).flatMap(id => {
              const config = getActivityConfig(id);
              return config ? [{ id, label: config.labelFr }] : [];
            })}
            onSelect={handleSelectSubActivity}>
          {annualPage ? (
            <AnnualProgramPage
              key={annualVisit}
              collection={collection}
              contextId={menuSession?.contextId}
              onContext={(contextId) => {
                if (menuSession) setAnnualMenuSession({ ...menuSession, contextId });
              }}
              relatedCollections={menuSession ? [] : categories.filter((item) =>
                item.annualCollection?.some((entry) => entry.lessonId === annualLocation.lessonId)
              ).map((item) => item.label)}
              plan={annualPage}
              level={activeCurriculum.metadata.code}
              location={menuSession?.location ?? annualLocation}
              entryAssessmentId={annualAssessmentEntryId}
              entryLessonId={menuSession?.entryLessonId}
              onLocation={(location) => {
                if (menuSession) setAnnualMenuSession({ ...menuSession, location });
                else setAnnualLocation(location);
              }}
              onClose={() => {
                stopSpeech();
                setAnnualAssessmentEntryId(undefined);
                if (menuSession?.leftOrigin) menuSession.restoreOrigin();
                setAnnualMenuSession(null);
                setIsLearningPathsOpen(false);
                const opener = annualOpener.current;
                const categoryId = menuSession?.categoryId;
                requestAnimationFrame(() => {
                  if (opener?.isConnected && opener.getClientRects().length) opener.focus();
                  else if (categoryId) {
                    document.querySelector<HTMLButtonElement>(`[data-category-id="${CSS.escape(categoryId)}"]`)?.focus();
                  } else document.querySelector<HTMLButtonElement>('[data-annual-program-entry]')?.focus();
                });
              }}
              onLaunch={(id) => {
                if (handleStartActivity(id, { chapter: 'all', preserveAnnualMenuSession: Boolean(menuSession) })) {
                  if (menuSession) setAnnualMenuSession({ ...menuSession, leftOrigin: true });
                  setAnnualActivityId(id);
                }
              }}
            />
          ) : activeGame === 'letter-hunt' ? (
            <LetterHuntGame
              key={`${schoolLevelId}:${activeActivityId ?? 'default-letter-hunt'}`}
              activityId={activeActivityId ?? undefined}
              initialChapter={huntChapter}
              onBack={handleBackFromActivity}
            />
          ) : activeGame === 'word-builder' ? (
            <WordBuilderGame
              key={`${schoolLevelId}:${activeActivityId ?? 'default-word-builder'}`}
              activityId={activeActivityId ?? undefined}
              initialDifficultyId={activityDifficultyId}
              onBack={handleBackFromActivity}
            />
          ) : activeGame === 'calligraphy' && activeActivityId &&
            getActivityToolBinding(activeActivityId)?.mode === 'practice' ? (
            <WritingSlateGame key={activeActivityId + ':' + (activityDifficultyId ?? '')} activityId={activeActivityId}
              initialDifficultyId={activityDifficultyId} onBack={handleBackFromActivity} />
          ) : activeGame === 'calligraphy' ? (
            <CalligraphyTraceGame
              key={`${schoolLevelId}:${activeActivityId ?? 'default-calligraphy'}`}
              activityId={activeActivityId ?? undefined}
              initialLetterId={traceLetterId}
              onBack={handleBackFromActivity}
            />
          ) : activeGame === 'memory' ? (
            <MemoryPairsGame
              key={`${schoolLevelId}:${activeActivityId ?? 'default-memory'}`}
              activityId={activeActivityId ?? undefined}
              onBack={handleBackFromActivity}
            />
          ) : activeGame === 'alphabet-order' ? (
            <AlphabetOrderGame
              key={`${schoolLevelId}:${activeActivityId ?? 'default-alphabet-order'}`}
              activityId={activeActivityId ?? undefined}
              initialDifficultyId={activityDifficultyId}
              onBack={handleBackFromActivity}
            />
          ) : activeGame === 'draw-word' ? (
            <DrawMissingLetterGame
              key={`${schoolLevelId}:${activeActivityId ?? 'default-draw-word'}`}
              activityId={activeActivityId ?? undefined}
              onBack={handleBackFromActivity}
            />
          ) : activeGame === 'treasure-chest' ? (
            <TreasureChestView
              key={`${schoolLevelId}:${activeActivityId ?? 'default-treasure-chest'}`}
              activityId={activeActivityId ?? undefined}
              initialDifficultyId={activityDifficultyId}
              onBack={handleBackFromActivity}
            />
          ) : section === 'home' ? (
            <HomeView
              onNavigate={handleNavigate}
              onStartGame={handleStartGame}
              onStartActivity={handleStartActivity}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onSchoolLevelChanged={handleSchoolLevelChanged}
              legacyLayout={!learningShell}
              onOpenCategory={handleOpenCategory}
              onOpenAnnualProgram={activeCurriculum.annualPlan ? handleOpenGuidedProgram : undefined}
              onContinueAnnualProgram={activeCurriculum.annualPlan ? () => handleOpenGuidedProgram(true) : undefined}
            />
          ) : section === 'games' ? (
            <MiniGamesHub
              onStartGame={handleStartGame}
              onNavigate={handleNavigate}
              onStartActivity={handleStartActivity}
              onOpenLearningPaths={handleOpenGuidedProgram}
            />
          ) : section === 'alphabet' ? (
            <AlphabetExplorer
              key={`${schoolLevelId}:${activeActivityId ?? 'default-alphabet'}`}
              activityId={activeActivityId ?? undefined}
              onPracticeTrace={traceShortcut ? (letterId) => handleStartActivity(traceShortcut, { letterId }) : undefined}
              onPlayChapter={quizShortcut ? (chapter) => handleStartActivity(quizShortcut, { chapter }) : undefined}
              onBack={handleBackFromActivity}
            />
          ) : section === 'numbers' ? (
            <NumbersView
              key={`${schoolLevelId}:${activeActivityId ?? 'default-numbers'}`}
              activityId={activeActivityId ?? undefined}
              initialDifficultyId={activityDifficultyId}
              onBack={handleBackFromActivity}
            />
          ) : section === 'draw' ? (
            <DrawAnimalsView
              key={`${schoolLevelId}:${activeActivityId ?? 'default-draw'}`}
              activityId={activeActivityId ?? undefined}
              onBack={handleBackFromActivity}
            />
          ) : (
            <TestVocalView
              key={`${schoolLevelId}:${activeActivityId ?? 'default-vocal'}`}
              activityId={activeActivityId ?? undefined}
              initialDifficultyId={activityDifficultyId}
              onBack={handleBackFromActivity}
            />
          )}
          </LearningInteractionHost>
        </PedagogicalSubnavContext.Provider>
        </ActivePedagogyProvider>
      </main>

      {/* Unified Bottom Pedagogical Navigation Dock (shown outside HomeView on ALL resolutions) */}
      {!learningShell && !isHomeView && (
        <BottomPedagogicalNav
          variant="dock"
          activeSection={annualPage ? 'games' : section}
          activeGame={annualPage ? null : activeGame}
          activeActivityId={annualPage ? null : activeActivityId}
          activeCategoryId={annualPage ? menuSession?.categoryId : activeCategoryId}
          onOpenCategory={handleOpenCategory}
          onNavigate={handleNavigate}
          onStartGame={handleStartGame}
          onStartActivity={handleStartActivity}
        />
      )}

      <AudioConfigModal
        isOpen={isAudioConfigOpen}
        onClose={() => setIsAudioConfigOpen(false)}
      />

      <SettingsPanel
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSchoolLevelChanged={handleSchoolLevelChanged}
        onOpenProgression={() => setIsProgressionOpen(true)}
        onOpenLearningPaths={handleOpenGuidedProgram}
        onRequestExit={() => {
          setIsSettingsOpen(false);
          setExitSaveFailed(false);
          setExitModalMode('confirm');
        }}
      />

      {!activeCurriculum.annualPlan && (
        <LearningPathsModal
          isOpen={isLearningPathsOpen}
          onClose={() => setIsLearningPathsOpen(false)}
          onLaunchPathStep={handleLaunchPathStep}
        />
      )}

      <ProgressionOverviewModal
        isOpen={isProgressionOpen}
        onClose={() => setIsProgressionOpen(false)}
      />

      <ExitAppModal
        mode={exitModalMode}
        isExiting={isExiting}
        saveFailed={exitSaveFailed}
        onCancel={() => { if (!isExiting) setExitModalMode(null); }}
        onConfirmExit={handleConfirmExit}
        onReopen={() => setExitModalMode(null)}
      />
    </div>
  );
};

const ProgressConnectedCurriculumProvider: React.FC<{
  children: React.ReactNode;
  manager?: CurriculumManager;
}> = ({ children, manager = curriculumManager }) => {
  const { schoolLevelId, uiLocaleId, setUiLocale } = useProgress();
  return (
    <UiLocaleProvider id={uiLocaleId} selectLocale={setUiLocale}>
      <CurriculumProvider manager={manager} levelId={schoolLevelId}>
        <PedagogicalSupervisorProvider>
          <React.Fragment key={schoolLevelId}>{children}</React.Fragment>
        </PedagogicalSupervisorProvider>
      </CurriculumProvider>
    </UiLocaleProvider>
  );
};

export interface AppProps {
  manager?: CurriculumManager;
  storage?: StorageAdapter | null;
}

export default function App({ manager = curriculumManager, storage }: AppProps) {
  return (
    <ProgressProvider manager={manager} storage={storage}>
      <ProgressConnectedCurriculumProvider manager={manager}>
        <AppShell />
      </ProgressConnectedCurriculumProvider>
    </ProgressProvider>
  );
}
