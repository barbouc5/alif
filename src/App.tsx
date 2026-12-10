import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Gamepad2,
  HardDrive,
  Home,
  Mic,
  Palette,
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
import { CurriculumProvider } from './curriculum/CurriculumContext';
import { CurriculumManager, curriculumManager } from './curriculum/curriculumRegistry';
import { AppSection, GameId, HomeView } from './components/HomeView';
import { MiniGamesHub } from './components/MiniGamesHub';
import { AlphabetExplorer } from './components/AlphabetExplorer';
import { NumbersView } from './components/NumbersView';
import { DrawAnimalsView } from './components/DrawAnimalsView';
import { TestVocalView } from './components/TestVocalView';
import { TreasureChestView } from './components/TreasureChestView';
import { LetterHuntGame } from './components/games/LetterHuntGame';
import { WordBuilderGame } from './components/games/WordBuilderGame';
import { CalligraphyTraceGame } from './components/games/CalligraphyTraceGame';
import { MemoryPairsGame } from './components/games/MemoryPairsGame';
import { AlphabetOrderGame } from './components/games/AlphabetOrderGame';
import { DrawMissingLetterGame } from './components/games/DrawMissingLetterGame';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AudioConfigModal } from './components/AudioConfigModal';
import { SettingsPanel } from './components/ui/SettingsPanel';
import { ExitAppModal } from './components/ui/ExitAppModal';
import { useAudioConfig } from './utils/audioModeConfig';
import { useEnrichmentStatus } from './utils/dynamicEnrichmentService';
import { playSoundEffect, stopSpeech, warmAudioManifest } from './utils/soundEngine';
import { requestAppExit } from './utils/appExit';

const NAV_ITEMS: Array<{
  id: AppSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Accueil', shortLabel: 'Accueil', icon: Home },
  { id: 'games', label: 'Mini-jeux', shortLabel: 'Jeux', icon: Gamepad2 },
  { id: 'alphabet', label: 'Abécédaire', shortLabel: 'Lettres', icon: BookOpen },
  { id: 'numbers', label: 'Les chiffres', shortLabel: 'Chiffres', icon: Calculator },
  { id: 'draw', label: 'Dessiner', shortLabel: 'Dessin', icon: Palette },
  { id: 'vocal', label: 'Test Vocal', shortLabel: 'Micro', icon: Mic },
];

const AppShell: React.FC = () => {
  const { progress, schoolLevelId, rewardToast, toggleSound, dismissToast } = useProgress();
  const audioConfig = useAudioConfig();
  const enrichmentStatus = useEnrichmentStatus();
  const [section, setSection] = useState<AppSection>('home');
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [traceLetterId, setTraceLetterId] = useState<string | undefined>(undefined);
  const [huntChapter, setHuntChapter] = useState<number | 'all'>(1);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAudioConfigOpen, setIsAudioConfigOpen] = useState(false);
  const [exitModalMode, setExitModalMode] = useState<'confirm' | 'closed' | null>(null);

  const isOnlinePref = audioConfig.mode === 'gemini-live';
  const isEnrichmentUnavailable =
    isOnlinePref && enrichmentStatus.state === 'unavailable';
  const isEnrichmentSuspended =
    isOnlinePref && enrichmentStatus.state === 'suspended';
  const isEnrichmentActive =
    isOnlinePref && enrichmentStatus.state === 'active';

  const handleConfirmExit = async () => {
    const result = await requestAppExit();
    if (result === 'fallback-screen') {
      setExitModalMode('closed');
    } else {
      setExitModalMode(null);
    }
  };

  useEffect(() => {
    warmAudioManifest();
  }, []);

  const handleNavigate = (next: AppSection) => {
    setActiveGame(null);
    setTraceLetterId(undefined);
    setSection(next);
  };

  const handleStartGame = (
    game: GameId,
    options?: { letterId?: string; chapter?: number | 'all' }
  ) => {
    setTraceLetterId(options?.letterId);
    if (options?.chapter !== undefined) {
      setHuntChapter(options.chapter);
    }
    setSection('games');
    setActiveGame(game);
  };

  const handleSchoolLevelChanged = () => {
    setActiveGame(null);
    setTraceLetterId(undefined);
    setSection('home');
    setIsSettingsOpen(false);
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-[#F7F9FC] text-[#0F172A] overflow-hidden">
      {/* Compact Single-Row Top Bar (52px on tablet landscape/desktop, 48px on portrait) */}
      <header className="shrink-0 bg-white border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-2 sm:px-3.5 h-[48px] md:h-[52px] flex items-center justify-between gap-1.5 sm:gap-2">
          {/* Zone 1: Brand Graphic Logo Only (frees horizontal space on small mobile screens) */}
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

          {/* Zone 2: Adaptable / Horizontally Scrollable Center Nav on Tablet & Desktop */}
          <nav
            aria-label="Navigation principale"
            className="hidden md:flex flex-1 min-w-0 items-center justify-start lg:justify-center gap-1 lg:gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-0.5"
          >
            {NAV_ITEMS.map((link) => {
              const Icon = link.icon;
              const isCurrent = section === link.id && (!activeGame || link.id === 'games');
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => handleNavigate(link.id)}
                  className={`min-h-[44px] px-2.5 lg:px-3 py-1.5 rounded-xl border text-xs lg:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] ${
                    isCurrent
                      ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                      : 'bg-[#F8FAFC] border-transparent text-[#334155] hover:bg-[#EEF2F6]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{link.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Pinned Quick Actions (Stars, Sound, Mode, Réglages, Quitter) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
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
                <span className="hidden xl:inline-flex items-center gap-1 text-[10px] font-semibold opacity-85 border-l border-current/20 pl-1.5">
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
              className="min-h-[44px] min-w-[44px] px-2 lg:px-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.97]"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span className="hidden xl:inline">Réglages</span>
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
      </header>

      {/* Reward Notification Toast */}
      {rewardToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-18 md:bottom-4 left-3 right-3 sm:left-auto sm:right-5 z-50 sm:max-w-sm bg-white border border-[#FDE68A] shadow-lg rounded-2xl p-3 flex items-center gap-3"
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

      {/* Main Content Stage (flex-1 min-h-0 maximizes child activity viewport; keyed on active school level for clean unmount/remount on level switch) */}
      <main key={schoolLevelId} className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {activeGame === 'letter-hunt' ? (
          <LetterHuntGame
            initialChapter={huntChapter}
            onBack={() => setActiveGame(null)}
          />
        ) : activeGame === 'word-builder' ? (
          <WordBuilderGame onBack={() => setActiveGame(null)} />
        ) : activeGame === 'calligraphy' ? (
          <CalligraphyTraceGame
            initialLetterId={traceLetterId}
            onBack={() => setActiveGame(null)}
          />
        ) : activeGame === 'memory' ? (
          <MemoryPairsGame onBack={() => setActiveGame(null)} />
        ) : activeGame === 'alphabet-order' ? (
          <AlphabetOrderGame onBack={() => setActiveGame(null)} />
        ) : activeGame === 'draw-word' ? (
          <DrawMissingLetterGame onBack={() => setActiveGame(null)} />
        ) : activeGame === 'treasure-chest' ? (
          <TreasureChestView onBack={() => setActiveGame(null)} />
        ) : section === 'home' ? (
          <HomeView
            onNavigate={handleNavigate}
            onStartGame={(g) => handleStartGame(g)}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        ) : section === 'games' ? (
          <MiniGamesHub onStartGame={handleStartGame} />
        ) : section === 'alphabet' ? (
          <AlphabetExplorer
            onPracticeTrace={(letterId) => handleStartGame('calligraphy', { letterId })}
            onPlayChapter={(chapter) => handleStartGame('letter-hunt', { chapter })}
          />
        ) : section === 'numbers' ? (
          <NumbersView />
        ) : section === 'draw' ? (
          <DrawAnimalsView />
        ) : (
          <TestVocalView />
        )}
      </main>

      {/* Portrait Thumb-Zone Bottom Tab Bar (< 768px) — scrollable for 6 entries */}
      <nav
        aria-label="Navigation tactile"
        className="md:hidden shrink-0 h-[62px] bg-white border-t border-[#E2E8F0] flex items-center gap-0.5 px-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {NAV_ITEMS.map((link) => {
          const Icon = link.icon;
          const isCurrent = section === link.id && (!activeGame || link.id === 'games');
          return (
            <button
              key={link.id}
              type="button"
              onClick={() => handleNavigate(link.id)}
              className={`flex-1 min-w-[60px] h-[52px] px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 shrink-0 transition-colors active:scale-[0.96] ${
                isCurrent
                  ? 'bg-[#E0F2FE] text-[#0369A1]'
                  : 'text-[#475569] hover:bg-[#F8FAFC]'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] font-bold leading-none truncate max-w-full px-0.5">
                {link.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />

      <AudioConfigModal
        isOpen={isAudioConfigOpen}
        onClose={() => setIsAudioConfigOpen(false)}
      />

      <SettingsPanel
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSchoolLevelChanged={handleSchoolLevelChanged}
        onRequestExit={() => {
          setIsSettingsOpen(false);
          setExitModalMode('confirm');
        }}
      />

      <ExitAppModal
        mode={exitModalMode}
        onCancel={() => setExitModalMode(null)}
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
      {children}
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
