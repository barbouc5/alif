import React, { useState } from 'react';
import { BookOpen, Gamepad2, Gem, Home, Palette, Star, Volume2, VolumeX, X } from 'lucide-react';
import { ProgressProvider, useProgress } from './context/ProgressContext';
import { AppSection, GameId, HomeView } from './components/HomeView';
import { MiniGamesHub } from './components/MiniGamesHub';
import { AlphabetExplorer } from './components/AlphabetExplorer';
import { DrawAnimalsView } from './components/DrawAnimalsView';
import { TreasureChestView } from './components/TreasureChestView';
import { LetterHuntGame } from './components/games/LetterHuntGame';
import { WordBuilderGame } from './components/games/WordBuilderGame';
import { CalligraphyTraceGame } from './components/games/CalligraphyTraceGame';
import { MemoryPairsGame } from './components/games/MemoryPairsGame';
import { AlphabetOrderGame } from './components/games/AlphabetOrderGame';
import { DrawMissingLetterGame } from './components/games/DrawMissingLetterGame';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OfflineAudioPackControl } from './components/OfflineAudioPackControl';
import { PWAInstallButton } from './components/PWAInstallButton';
import { playSoundEffect } from './utils/soundEngine';

const NAV_ITEMS: Array<{
  id: AppSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Accueil', icon: Home },
  { id: 'games', label: 'Mini-jeux', icon: Gamepad2 },
  { id: 'alphabet', label: 'Abécédaire', icon: BookOpen },
  { id: 'draw', label: 'Dessiner', icon: Palette },
  { id: 'chest', label: 'Trésors', icon: Gem },
];

const AppShell: React.FC = () => {
  const { progress, rewardToast, toggleSound, dismissToast } = useProgress();
  const [section, setSection] = useState<AppSection>('home');
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [traceLetterId, setTraceLetterId] = useState<string | undefined>(undefined);
  const [huntChapter, setHuntChapter] = useState<number | 'all'>(1);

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

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FC] text-[#0F172A] overflow-x-clip">
      {/* Top Bar with Alif & MBA Title + Big Touch-Friendly Navigation Buttons */}
      <header className="bg-white border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-3 sm:px-5 min-h-[64px] py-2 flex items-center justify-between gap-2 lg:gap-5">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            onClick={() => handleNavigate('home')}
            className="font-display text-lg sm:text-xl lg:text-2xl font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 text-left min-h-[46px] px-1 flex items-center"
          >
            Alif &amp; MBA
          </button>

          {/* Zone 2: Big Readable Finger-Friendly Menu Buttons (Landscape Tablet & Desktop) */}
          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-1.5 lg:gap-2"
          >
            {NAV_ITEMS.map((link) => {
              const Icon = link.icon;
              const isCurrent = section === link.id && (!activeGame || link.id === 'games');
              return (
                <button
                  key={link.id}
                  onClick={() => handleNavigate(link.id)}
                  className={`min-h-[46px] px-3 lg:px-3.5 py-2 rounded-xl border text-sm lg:text-[15px] font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] ${
                    isCurrent
                      ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1]'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A] hover:bg-[#EEF2F6]'
                  }`}
                >
                  <Icon className="hidden lg:block w-4 h-4 shrink-0" />
                  <span>{link.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="shrink-0">
            <button
              onClick={() => handleStartGame('letter-hunt')}
              className="px-4 min-h-[46px] text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
            >
              Jouer un défi
            </button>
          </div>
        </div>

        {/* Portrait Tablet & Mobile Big 2-Row Touch Menu Buttons */}
        <nav
          aria-label="Navigation mobile"
          className="md:hidden grid grid-cols-6 gap-2 border-t border-[#E2E8F0] px-2.5 py-2 bg-[#F8FAFC]"
        >
          {NAV_ITEMS.map((link, idx) => {
            const Icon = link.icon;
            const isCurrent = section === link.id && (!activeGame || link.id === 'games');
            const spanClass = idx < 3 ? 'col-span-2' : 'col-span-3';
            return (
              <button
                key={link.id}
                onClick={() => handleNavigate(link.id)}
                className={`${spanClass} min-h-[48px] px-2.5 py-2 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap transition-colors active:scale-[0.98] ${
                  isCurrent
                    ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1] shadow-xs'
                    : 'bg-white border-[#CBD5E1] text-[#0F172A] hover:bg-[#EEF2F6]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{link.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Reward Notification Toast */}
      {rewardToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-50 sm:max-w-sm bg-white border border-[#FDE68A] shadow-lg rounded-2xl p-3.5 sm:p-4 flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-[#FFFBEB] flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 fill-[#F59E0B] text-[#D97706]" />
          </div>
          <div className="flex-1 min-w-0 text-sm">
            <p className="font-semibold text-[#0F172A] truncate">{rewardToast.message}</p>
            {rewardToast.starsDelta && (
              <p className="text-xs font-medium text-[#D97706] tabular-nums">
                +{rewardToast.starsDelta} étoiles ajoutées à ton coffre
              </p>
            )}
          </div>
          <button
            onClick={dismissToast}
            aria-label="Fermer la notification"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0">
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
        ) : section === 'home' ? (
          <HomeView
            onNavigate={handleNavigate}
            onStartGame={(g) => handleStartGame(g)}
          />
        ) : section === 'games' ? (
          <MiniGamesHub onStartGame={(g) => handleStartGame(g)} />
        ) : section === 'alphabet' ? (
          <AlphabetExplorer
            onPracticeTrace={(letterId) => handleStartGame('calligraphy', { letterId })}
            onPlayChapter={(chapter) => handleStartGame('letter-hunt', { chapter })}
          />
        ) : section === 'draw' ? (
          <DrawAnimalsView />
        ) : (
          <TreasureChestView />
        )}
      </main>

      <OfflineIndicator />

      {/* Clean Quiet Footer with Sound & Install Controls */}
      <footer className="border-t border-[#E2E8F0] bg-white mt-6 sm:mt-10">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
          <span>
            Alif &amp; MBA · Apprendre l’arabe par le jeu
          </span>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="tabular-nums font-medium text-[#D97706] inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D97706]" />
              {progress.stars} étoiles
            </span>
            <OfflineAudioPackControl variant="compact" />
            <PWAInstallButton variant="subtle" />
            <button
              onClick={() => {
                const nextEnabled = !progress.soundEnabled;
                toggleSound();
                if (nextEnabled) {
                  playSoundEffect('success', true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#EEF2F6] text-[#334155] font-medium transition-colors whitespace-nowrap"
            >
              {progress.soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#0284C7]" />
                  Son activé
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-[#64748B]" />
                  Son coupé
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default function App() {
  return (
    <ProgressProvider>
      <AppShell />
    </ProgressProvider>
  );
}
