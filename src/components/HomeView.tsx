import React from 'react';
import { Award, BookOpen, Compass, Gamepad2, PenTool, Shuffle, Sparkles, Star } from 'lucide-react';
import { getExplorerRank, TREASURE_STICKERS } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { SafeImage } from './SafeImage';
import { StoryIllustration } from './StoryIllustration';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineAudioPackControl } from './OfflineAudioPackControl';

export type GameId = 'letter-hunt' | 'word-builder' | 'calligraphy' | 'memory' | 'alphabet-order' | 'draw-word';
export type AppSection = 'home' | 'games' | 'alphabet' | 'draw' | 'vocal' | 'chest';

interface HomeViewProps {
  onNavigate: (section: AppSection) => void;
  onStartGame: (game: GameId) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate, onStartGame }) => {
  const { progress } = useProgress();
  const rank = getExplorerRank(progress.totalEarnedStars);
  const activeCompanion =
    TREASURE_STICKERS.find((s) => s.id === progress.activeCompanionId) || TREASURE_STICKERS[0];

  const miniGames: Array<{
    id: GameId;
    title: string;
    subtitle: string;
    description: string;
    imageSrc?: string;
    illustrationId?: 'moon' | 'star';
    rewardLabel: string;
  }> = [
    {
      id: 'letter-hunt',
      title: 'Chasse aux Lettres',
      subtitle: 'Écoute & reconnaissance',
      description: 'Écoute le son arabe et retrouve la bonne tuile parmi quatre propositions.',
      imageSrc: '/src/assets/images/game_letter_hunt_1796453062443.jpg',
      rewardLabel: 'Jusqu’à 19 étoiles',
    },
    {
      id: 'word-builder',
      title: 'Mots Mêlés du Désert',
      subtitle: 'Lecture droite à gauche',
      description: 'Assemble les lettres dans le bon sens pour former des mots illustrés.',
      imageSrc: '/src/assets/images/game_word_builder_1796453063457.jpg',
      rewardLabel: '+3 étoiles par mot',
    },
    {
      id: 'calligraphy',
      title: 'L’Ardoise Magique',
      subtitle: 'Calligraphie guidée',
      description: 'Trace les courbes des 28 lettres arabes en suivant les points lumineux.',
      imageSrc: '/src/assets/images/game_calligraphy_trace_1796453063879.jpg',
      rewardLabel: '+3 étoiles par tracé',
    },
    {
      id: 'memory',
      title: 'Mémo des Mots & Images',
      subtitle: 'Mémoire sonore',
      description: 'Retourne les cartes pour relier chaque mot arabe à son illustration.',
      illustrationId: 'moon',
      rewardLabel: 'Jusqu’à 6 étoiles',
    },
    {
      id: 'alphabet-order',
      title: 'Le Tableau de l’Alphabet',
      subtitle: 'Ordre alphabétique · 28 lettres',
      description: 'Mélange les lettres aléatoirement puis replace tout l’alphabet arabe de droite à gauche.',
      rewardLabel: 'Jusqu’à 12 étoiles',
    },
    {
      id: 'draw-word',
      title: 'L’Ardoise des Mots',
      subtitle: 'Écriture & mot à compléter',
      description: 'Choisis une lettre arabe, découvre un mot qui la contient et dessine la lettre manquante à la main.',
      rewardLabel: '+3 étoiles par mot',
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-6 lg:py-8 space-y-6 sm:space-y-8">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 xl:p-9 flex flex-col justify-between gap-4 sm:gap-5">
          <div>
            <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-2">
              Apprentissage ludique de l’arabe · {rank.title}
            </p>
            <h1 className="text-2xl sm:text-3xl xl:text-5xl font-bold text-[#0F172A] tracking-tight leading-[1.14] mb-3 max-w-xl">
              Apprends l’arabe comme une grande aventure
            </h1>
            <p className="text-sm sm:text-base xl:text-lg text-[#475569] leading-relaxed max-w-xl mb-4 sm:mb-5">
              Découvre les 28 lettres sonores, trace tes premiers mots de droite à gauche et remplis ton coffre aux trésors d’étoiles et d’autocollants.
            </p>

            {/* Companion Row (Clean unboxed inline metadata) */}
            <div className="flex items-center gap-3 py-2.5 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] w-full sm:w-fit mb-4">
              <StoryIllustration id={activeCompanion.illustrationId} className="w-9 h-9 sm:w-10 sm:h-10 shrink-0" />
              <div className="text-xs sm:text-sm min-w-0">
                <span className="font-semibold text-[#0F172A] block truncate">
                  Compagnon : {activeCompanion.title}
                </span>
                <span className="text-xs text-[#64748B] block truncate">
                  Prêt pour ton prochain défi · {progress.stars} étoiles en poche
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => onStartGame('letter-hunt')}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 min-h-[44px] py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5" />
              Commencer à jouer
            </button>
            <button
              onClick={() => onNavigate('alphabet')}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 min-h-[44px] py-2.5 bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm sm:text-base font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-[#0284C7]" />
              Explorer l’abécédaire
            </button>
            <PWAInstallButton variant="primary" />
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <SafeImage
            src="/src/assets/images/hero_arabic_mascot_1796453063479.jpg"
            alt="Le petit fennec explorateur lisant un livre d'arabe illustré"
            className="w-full h-44 sm:h-52 lg:h-full lg:max-h-[380px] xl:max-h-none object-cover"
            fallbackLabel="Alif & MBA"
          />
        </div>
      </section>

      {/* Full-Width 4-Column Progress Strip Below Hero */}
      <section aria-label="Progression du joueur" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 sm:p-5">
          <div className="text-xs font-medium text-[#64748B] mb-1">Étoiles récoltées</div>
          <div className="text-xl sm:text-2xl font-bold text-[#D97706] tabular-nums flex items-center gap-2">
            <Star className="w-5 h-5 fill-[#F59E0B] text-[#D97706]" />
            {progress.stars}
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 sm:p-5">
          <div className="text-xs font-medium text-[#64748B] mb-1">Lettres maîtrisées</div>
          <div className="text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#0284C7]" />
            {progress.masteredLetterIds.length} / 28
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-3.5 sm:p-5">
          <div className="text-xs font-medium text-[#64748B] mb-1">Parties jouées</div>
          <div className="text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#059669]" />
            {progress.gamesPlayed}
          </div>
        </div>

        <button
          onClick={() => onNavigate('chest')}
          className="bg-white border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl p-3.5 sm:p-5 text-left transition-colors min-h-[44px]"
        >
          <div className="text-xs font-medium text-[#64748B] mb-1">Trésors débloqués</div>
          <div className="text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums flex items-center gap-2">
            <Award className="w-5 h-5 text-[#D97706]" />
            {progress.unlockedStickerIds.length} / {TREASURE_STICKERS.length}
          </div>
        </button>
      </section>

      {/* Persistent Offline Audio Pack Banner */}
      <OfflineAudioPackControl variant="banner" />

      {/* Mini-Games Grid */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3 mb-4 sm:mb-5">
          <div>
            <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-0.5">
              6 activités interactives
            </p>
            <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A]">
              Choisis ton mini-jeu
            </h2>
          </div>
          <button
            onClick={() => onNavigate('games')}
            className="text-sm font-semibold text-[#0284C7] hover:text-[#0369A1] hover:underline whitespace-nowrap min-h-[40px] px-2"
          >
            Voir tous les défis
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {miniGames.map((game) => (
            <div
              key={game.id}
              className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden flex flex-col sm:flex-row items-stretch"
            >
              <div className="sm:w-36 lg:w-44 bg-[#F8FAFC] shrink-0 flex items-center justify-center">
                {game.imageSrc ? (
                  <SafeImage
                    src={game.imageSrc}
                    alt={game.title}
                    className="w-full h-36 sm:h-full object-cover"
                    fallbackLabel={game.title}
                  />
                ) : game.id === 'alphabet-order' ? (
                  <div className="p-3 sm:p-4 flex flex-col items-center justify-center gap-2">
                    <div className="grid grid-cols-3 gap-1.5" dir="rtl">
                      {['أ', 'ب', 'ت'].map((glyph, idx) => (
                        <span
                          key={glyph}
                          className={`w-9 h-10 rounded-lg border flex items-center justify-center font-arabic text-lg font-bold ${
                            idx === 0
                              ? 'bg-[#ECFDF5] border-[#10B981] text-[#047857]'
                              : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                          }`}
                        >
                          {glyph}
                        </span>
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0284C7]">
                      <Shuffle className="w-3.5 h-3.5" />
                      Mélanger &amp; ranger
                    </span>
                  </div>
                ) : game.id === 'draw-word' ? (
                  <div className="p-3 sm:p-4 flex flex-col items-center justify-center gap-2">
                    <div className="flex items-center gap-1.5" dir="rtl">
                      <span className="font-arabic text-2xl font-bold text-[#0F172A]">بَـ</span>
                      <span className="w-9 h-10 rounded-lg border-2 border-dashed border-[#0284C7] bg-[#E0F2FE]/60 flex items-center justify-center text-[#0284C7]">
                        <PenTool className="w-4 h-4" />
                      </span>
                      <span className="font-arabic text-2xl font-bold text-[#0F172A]">ـت</span>
                    </div>
                    <span className="text-[11px] font-semibold text-[#0284C7]">
                      Compléter à la main
                    </span>
                  </div>
                ) : (
                  <div className="p-4 sm:p-6 flex flex-col items-center justify-center gap-1.5">
                    <StoryIllustration id={game.illustrationId || 'moon'} className="w-14 h-14" />
                    <span className="font-arabic text-xl font-bold text-[#0284C7]" dir="rtl">
                      قَمَر
                    </span>
                  </div>
                )}
              </div>

              <div className="p-4 sm:p-5 flex flex-col justify-between flex-1 gap-3">
                <div>
                  <div className="text-xs text-[#64748B] mb-1">
                    {game.subtitle} · {game.rewardLabel}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-[#0F172A] mb-1">
                    {game.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                    {game.description}
                  </p>
                </div>

                <div>
                  <button
                    onClick={() => onStartGame(game.id)}
                    className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] py-2 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
                  >
                    {game.id === 'calligraphy' || game.id === 'draw-word' ? (
                      <PenTool className="w-4 h-4" />
                    ) : game.id === 'alphabet-order' ? (
                      <Shuffle className="w-4 h-4" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    Jouer
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
