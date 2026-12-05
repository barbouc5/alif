import React, { useState } from 'react';
import { Star, Volume2, VolumeX, X } from 'lucide-react';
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
    <div className="min-h-screen flex flex-col bg-[#F7F9FC] text-[#0F172A]">
      {/* Strict 3-Zone Top Bar */}
      <header className="bg-white border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            onClick={() => handleNavigate('home')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 text-left"
          >
            Alif &amp; Compagnie
          </button>

          {/* Zone 2: 4 Single-line Text Navigation Links */}
          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {[
              { id: 'home' as const, label: 'Accueil' },
              { id: 'games' as const, label: 'Mini-jeux' },
              { id: 'alphabet' as const, label: 'Abécédaire' },
              { id: 'draw' as const, label: 'Dessiner' },
              { id: 'chest' as const, label: 'Trésors' },
            ].map((link) => {
              const isCurrent = section === link.id && (!activeGame || link.id === 'games');
              return (
                <button
                  key={link.id}
                  onClick={() => handleNavigate(link.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    isCurrent
                      ? 'text-[#0284C7] border-[#0284C7] font-semibold'
                      : 'text-[#475569] border-transparent hover:text-[#0F172A] hover:border-[#CBD5E1]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="shrink-0">
            <button
              onClick={() => handleStartGame('letter-hunt')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Jouer un défi
            </button>
          </div>
        </div>

        {/* Mobile Compact Nav Row */}
        <nav
          aria-label="Navigation mobile"
          className="md:hidden flex items-center justify-around border-t border-[#E2E8F0] px-2 py-2 bg-[#F8FAFC]"
        >
          {[
            { id: 'home' as const, label: 'Accueil' },
            { id: 'games' as const, label: 'Mini-jeux' },
            { id: 'alphabet' as const, label: 'Abécédaire' },
            { id: 'draw' as const, label: 'Dessiner' },
            { id: 'chest' as const, label: 'Trésors' },
          ].map((link) => {
            const isCurrent = section === link.id;
            return (
              <button
                key={link.id}
                onClick={() => handleNavigate(link.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                  isCurrent ? 'text-[#0284C7] bg-white' : 'text-[#475569]'
                }`}
              >
                {link.label}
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
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-white border border-[#FDE68A] shadow-lg rounded-2xl p-4 flex items-center gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-[#FFFBEB] flex items-center justify-center shrink-0">
            <Star className="w-5 h-5 fill-[#F59E0B] text-[#D97706]" />
          </div>
          <div className="flex-1 text-sm">
            <p className="font-semibold text-[#0F172A]">{rewardToast.message}</p>
            {rewardToast.starsDelta && (
              <p className="text-xs font-medium text-[#D97706] tabular-nums">
                +{rewardToast.starsDelta} étoiles ajoutées à ton coffre
              </p>
            )}
          </div>
          <button
            onClick={dismissToast}
            aria-label="Fermer la notification"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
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
      <footer className="border-t border-[#E2E8F0] bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#64748B]">
          <span>
            Alif &amp; Compagnie · Apprendre l’arabe par le jeu
          </span>
          <div className="flex flex-wrap items-center gap-3">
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#EEF2F6] text-[#334155] font-medium transition-colors"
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
