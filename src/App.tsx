import React, { useEffect, useMemo, useState } from 'react';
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
  X,
} from 'lucide-react';
import { ProgressProvider, StorageAdapter, useProgress } from './context/ProgressContext';
import { CurriculumProvider, useCurriculum } from './curriculum/CurriculumContext';
import { ActivePedagogyProvider } from './curriculum/ActivePedagogyContext';
import { CurriculumManager, curriculumManager } from './curriculum/curriculumRegistry';
import { resolveLearningPathStepById } from './curriculum/learningPaths';
import { resolveAlphabetConfig } from './curriculum/activityConfig';
import { GAME_TO_ACTIVITY_ID, SECTION_TO_ACTIVITY_ID, resolveActivityLaunchTarget, resolveAlphabetShortcut, resolveCurriculumNavEntries } from './curriculum/navigationConfig';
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
import { ProgressionOverviewModal } from './components/ProgressionOverviewModal';
import { BottomPedagogicalNav } from './components/ui/BottomPedagogicalNav';
import { PedagogicalSubnavContext } from './components/ui/PedagogicalSubnav';
import { SettingsPanel } from './components/ui/SettingsPanel';
import { ExitAppModal } from './components/ui/ExitAppModal';
import { useAudioConfig } from './utils/audioModeConfig';
import { useEnrichmentStatus } from './utils/dynamicEnrichmentService';
import { playSoundEffect, stopSpeech, warmAudioManifest } from './utils/soundEngine';
import { requestAppExit } from './utils/appExit';

const AppShell: React.FC = () => {
  const {
    progress,
    resetId,
    retryProgressSave,
    schoolLevelId,
    pedagogicalProgress,
    activePathContext,
    setActivePathContext,
    completePathStep,
    rewardToast,
    toggleSound,
    dismissToast,
  } = useProgress();
  const { activeCurriculum, getActivityToolBinding } = useCurriculum();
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
  const [isProgressionOpen, setIsProgressionOpen] = useState(false);
  const [exitModalMode, setExitModalMode] = useState<'confirm' | 'closed' | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const [exitSaveFailed, setExitSaveFailed] = useState(false);

  const categories = useMemo(() => resolveCurriculumNavEntries(
    activeCurriculum, resolveAlphabetConfig(activeCurriculum).letters.length, 'dock'
  ), [activeCurriculum]);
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
    const activityId = SECTION_TO_ACTIVITY_ID[next];
    if (activityId) handleStartActivity(activityId);
    else resetNavigation(next);
  };

  const handleStartGame = (game: GameId, options?: { letterId?: string; chapter?: number | 'all' }) => {
    handleStartActivity(GAME_TO_ACTIVITY_ID[game], options);
  };

  const handleOpenCategory = (categoryId: string) => {
    const category = categories.find((item) => item.id === categoryId);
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
    resetNavigation(activeCategory || activePathContext ? 'home' : 'games');
    if (activePathContext) setIsLearningPathsOpen(true);
  };

  const handleSchoolLevelChanged = () => {
    resetNavigation('home');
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

  const isHomeView = section === 'home' && !activeCategory && activeGame === null;
  const activitySubnav = activeCategory && activeActivityId && activeCategory.activityIds.length > 1
    ? { category: activeCategory, activeActivityId, onSelect: handleSelectSubActivity }
    : null;

  return (
    <div className="h-[100dvh] flex flex-col bg-[#F7F9FC] text-[#0F172A] overflow-hidden">
      {/* Compact Utility-Only Top Bar (no duplicated pedagogical menu on any viewport) */}
      <header className="shrink-0 bg-white border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-2 sm:px-3.5 h-[48px] md:h-[52px] flex items-center justify-between gap-2">
          {/* Brand Graphic Logo -> Home */}
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            aria-label="Accueil"
            title="Accueil"
            className="min-w-[44px] min-h-[44px] rounded-xl shrink-0 inline-flex items-center justify-center hover:bg-[#F8FAFC] transition-colors active:scale-[0.97]"
          >
            <img
              src="/alif-mba-icon-144.png"
              alt="Logo"
              className="w-8 h-8 rounded-lg shadow-xs object-cover shrink-0"
            />
          </button>

          {/* Pinned Utility Actions (Stars, Sound, Mode & Online Status, Réglages, Quitter) */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#D97706] tabular-nums px-1 whitespace-nowrap">
              <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D97706] shrink-0" />
              {progress.stars}
            </span>

            <button
              type="button"
              onClick={() => {
                const nextEnabled = !progress.soundEnabled;
                toggleSound();
                if (nextEnabled) {
                  playSoundEffect('success', true);
                } else {
                  stopSpeech();
                }
              }}
              aria-label={progress.soundEnabled ? 'Couper le son' : 'Activer le son'}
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
              onClick={() => setIsAudioConfigOpen(true)}
              aria-label={
                isOnlinePref
                  ? `Mode En ligne — enrichissement ${enrichmentStatus.label}. Ouvrir la configuration`
                  : 'Mode Local (hors ligne) — ouvrir la configuration'
              }
              title={
                isOnlinePref
                  ? `En ligne · enrichissement ${enrichmentStatus.label}${
                      enrichmentStatus.detail ? ` (${enrichmentStatus.detail})` : ''
                    }`
                  : 'Mode Local (hors ligne · catalogue statique uniquement)'
              }
              className={`min-h-[44px] px-2 sm:px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.97] ${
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
              <span>{isOnlinePref ? 'En ligne' : 'Local'}</span>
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
                  <span>{enrichmentStatus.label}</span>
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              aria-label="Réglages et mode hors ligne"
              title="Réglages"
              className="min-h-[44px] min-w-[44px] px-2 sm:px-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.97]"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span className="hidden sm:inline">Réglages</span>
            </button>

            <button
              type="button"
              onClick={() => setExitModalMode('confirm')}
              aria-label="Quitter l'application"
              title="Quitter l'application"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] text-[#475569] hover:text-[#DC2626] inline-flex items-center justify-center shrink-0 transition-colors active:scale-[0.97]"
            >
              <Power className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
        <OfflineIndicator />
      </header>

      {/* Reward Notification Toast */}
      {rewardToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[68px] left-3 right-3 sm:left-auto sm:right-5 z-50 sm:max-w-sm bg-white border border-[#FDE68A] shadow-lg rounded-2xl p-3 flex items-center gap-3"
        >
          <div className="w-9 h-9 rounded-xl bg-[#FFFBEB] flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 fill-[#F59E0B] text-[#D97706]" />
          </div>
          <div className="flex-1 min-w-0 text-sm">
            <p className="font-bold text-[#0F172A] truncate">{rewardToast.message}</p>
            {rewardToast.starsDelta && (
              <p className="text-xs font-semibold text-[#D97706] tabular-nums">
                +{rewardToast.starsDelta} étoiles
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Fermer la notification"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Thematic Learning Path Step Banner (only visible when launched from a path) */}
      {resolvedActivePathStep && activePathContext && (
        <div className="shrink-0 bg-[#E0F2FE] border-b border-[#BAE6FD] px-3 py-1.5">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span className="text-xs font-bold text-[#0369A1] truncate">
                {resolvedActivePathStep.path.config.labelFr} · Étape{' '}
                {resolvedActivePathStep.step.index + 1}/
                {resolvedActivePathStep.path.steps.length} :{' '}
                {resolvedActivePathStep.step.labelFr}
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
                  <span>Valider l’étape</span>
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
                    <span>Étape suivante</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => setIsLearningPathsOpen(true)}
                className="min-h-[34px] px-2.5 rounded-lg bg-white/90 border border-[#BAE6FD] hover:bg-white text-[#0F172A] text-xs font-bold"
              >
                Parcours
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Stage (flex-1 min-h-0 maximizes child activity viewport; keyed on active school level for clean unmount/remount on level switch) */}
      <main key={`${schoolLevelId}:${resetId ?? 'initial'}`} className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <ActivePedagogyProvider key={activityLaunch} curriculum={activeCurriculum} activityId={activeActivityId} path={activePathContext}>
        <PedagogicalSubnavContext.Provider value={activitySubnav}>
          {activeGame === 'letter-hunt' ? (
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
              onOpenCategory={handleOpenCategory}
            />
          ) : section === 'games' ? (
            <MiniGamesHub
              onStartGame={handleStartGame}
              onNavigate={handleNavigate}
              onStartActivity={handleStartActivity}
              onOpenLearningPaths={() => setIsLearningPathsOpen(true)}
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
        </PedagogicalSubnavContext.Provider>
        </ActivePedagogyProvider>
      </main>

      {/* Unified Bottom Pedagogical Navigation Dock (shown outside HomeView on ALL resolutions) */}
      {!isHomeView && (
        <BottomPedagogicalNav
          variant="dock"
          activeSection={section}
          activeGame={activeGame}
          activeActivityId={activeActivityId}
          activeCategoryId={activeCategoryId}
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
        onOpenLearningPaths={() => setIsLearningPathsOpen(true)}
        onRequestExit={() => {
          setIsSettingsOpen(false);
          setExitSaveFailed(false);
          setExitModalMode('confirm');
        }}
      />

      <LearningPathsModal
        isOpen={isLearningPathsOpen}
        onClose={() => setIsLearningPathsOpen(false)}
        onLaunchPathStep={handleLaunchPathStep}
      />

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
  const { schoolLevelId } = useProgress();
  return (
    <CurriculumProvider manager={manager} levelId={schoolLevelId}>
      <React.Fragment key={schoolLevelId}>{children}</React.Fragment>
    </CurriculumProvider>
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
