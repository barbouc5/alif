import React from 'react';
import { Gamepad2, PenTool, Shuffle, Sparkles, Trophy } from 'lucide-react';
import { GameId } from './HomeView';
import { SafeImage } from './SafeImage';
import { StoryIllustration } from './StoryIllustration';

interface MiniGamesHubProps {
  onStartGame: (
    game: GameId,
    options?: { letterId?: string; chapter?: number | 'all' }
  ) => void;
}

export const MiniGamesHub: React.FC<MiniGamesHubProps> = ({ onStartGame }) => {
  const games: Array<{
    key: string;
    id: GameId;
    title: string;
    meta: string;
    description: string;
    imageSrc?: string;
    buttonLabel?: string;
    options?: { letterId?: string; chapter?: number | 'all' };
  }> = [
    {
      key: 'challenge-all',
      id: 'letter-hunt',
      title: 'Grand Défi des 28 Lettres',
      meta: 'Défi mixte · Tous les chapitres · Étoiles bonus',
      description:
        'Relève une série de 8 questions tirées de tout l’alphabet arabe pour tester ton oreille et gagner un maximum d’étoiles.',
      imageSrc: '/src/assets/images/game_arabic_challenge_1796500468925.jpg',
      buttonLabel: 'Jouer un défi',
      options: { chapter: 'all' },
    },
    {
      key: 'letter-hunt',
      id: 'letter-hunt',
      title: 'La Chasse aux Lettres',
      meta: 'Écoute · Reconnaissance visuelle · 28 chapitres',
      description:
        'Écoute la lettre prononcée et sélectionne la bonne tuile arabe. Parfait pour mémoriser les 28 lettres sans stress.',
      imageSrc: '/src/assets/images/game_letter_hunt_1796453062443.jpg',
    },
    {
      key: 'word-builder',
      id: 'word-builder',
      title: 'Les Mots Mêlés du Désert',
      meta: 'Vocabulaire · Lecture de droite à gauche',
      description:
        'Reconstitue les mots arabes (Lion, Lune, Soleil, Maison...) en plaçant chaque lettre de droite à gauche.',
      imageSrc: '/src/assets/images/game_word_builder_1796453063457.jpg',
    },
    {
      key: 'calligraphy',
      id: 'calligraphy',
      title: 'L’Ardoise Magique',
      meta: 'Calligraphie · Tracé guidé au doigt ou souris',
      description:
        'Dessine chaque lettre arabe sur une ardoise interactive avec modèle animé et points de repère lumineux.',
      imageSrc: '/src/assets/images/game_calligraphy_trace_1796453063879.jpg',
    },
    {
      key: 'memory',
      id: 'memory',
      title: 'Mémo des Mots & Images',
      meta: 'Mémoire · Association image & son',
      description:
        'Retourne les cartes et associe chaque mot arabe prononcé à son dessin en français.',
    },
    {
      key: 'alphabet-order',
      id: 'alphabet-order',
      title: 'Le Tableau de l’Alphabet',
      meta: 'Ordre alphabétique · Mélanger & ranger · 28 lettres',
      description:
        'Affiche tout le tableau de l’alphabet arabe, mélange les lettres aléatoirement et replace-les dans le bon ordre de droite à gauche.',
    },
    {
      key: 'draw-word',
      id: 'draw-word',
      title: 'L’Ardoise des Mots',
      meta: 'Écriture à la main · Compléter un mot sur ardoise',
      description:
        'Choisis une lettre de l’alphabet arabe, découvre un mot généré avec cette lettre manquante et dessine-la à la main pour le compléter.',
    },
  ];

  return (
    <section className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-7">
      <div className="mb-5 sm:mb-7">
        <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-1">
          Salle de jeux éducatifs
        </p>
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A] mb-1.5">
          Tous les mini-jeux pour apprendre l’arabe
        </h1>
        <p className="text-sm sm:text-base text-[#475569]">
          Choisis une activité pour gagner des étoiles et débloquer de nouveaux trésors.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        {games.map((game) => (
          <div
            key={game.key}
            className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden flex flex-col justify-between"
          >
            <div>
              <div className="h-36 sm:h-44 lg:h-48 bg-[#F8FAFC] border-b border-[#E2E8F0] overflow-hidden flex items-center justify-center">
                {game.imageSrc ? (
                  <SafeImage
                    src={game.imageSrc}
                    alt={game.title}
                    className="w-full h-full object-cover"
                    fallbackLabel={game.title}
                  />
                ) : game.id === 'alphabet-order' ? (
                  <div className="flex flex-col items-center justify-center gap-2.5 px-4">
                    <div className="flex items-center gap-2" dir="rtl">
                      {[
                        { glyph: 'أ', label: '1', ok: true },
                        { glyph: 'ب', label: '2', ok: true },
                        { glyph: 'ث', label: '4', ok: false },
                        { glyph: 'ت', label: '3', ok: false },
                      ].map((item) => (
                        <div
                          key={item.glyph}
                          className={`w-12 h-14 sm:w-14 sm:h-16 rounded-xl border flex flex-col items-center justify-center ${
                            item.ok
                              ? 'bg-[#ECFDF5] border-[#10B981] text-[#047857]'
                              : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                          }`}
                        >
                          <span className="font-arabic text-xl sm:text-2xl font-bold leading-none">
                            {item.glyph}
                          </span>
                          <span className="text-[10px] font-semibold mt-1 text-[#64748B]">
                            #{item.label}
                          </span>
                        </div>
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7]">
                      <Shuffle className="w-3.5 h-3.5" />
                      Clique sur deux lettres pour les remettre en ordre
                    </span>
                  </div>
                ) : game.id === 'draw-word' ? (
                  <div className="flex flex-col items-center justify-center gap-2.5 px-4">
                    <div className="flex items-center gap-2.5" dir="rtl">
                      <span className="w-11 h-13 sm:w-12 sm:h-14 rounded-xl border-2 border-dashed border-[#0284C7] bg-[#E0F2FE]/60 flex items-center justify-center text-[#0284C7]">
                        <PenTool className="w-5 h-5" />
                      </span>
                      <span className="font-arabic text-3xl sm:text-4xl font-bold text-[#0F172A]">سَد</span>
                    </div>
                    <span className="text-xs font-semibold text-[#0284C7]">
                      Choisis « أ » et dessine la lettre manquante
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-5">
                    <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-2xl bg-white border border-[#CBD5E1] flex items-center justify-center font-arabic text-2xl sm:text-3xl font-bold text-[#0284C7]">
                      نَجْم
                    </div>
                    <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-2xl bg-white border border-[#CBD5E1] flex flex-col items-center justify-center">
                      <StoryIllustration id="star" className="w-12 h-12 sm:w-14 sm:h-14" />
                      <span className="text-xs font-semibold text-[#0F172A] mt-1">Étoile</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 sm:p-5">
                <p className="text-xs text-[#64748B] mb-1">{game.meta}</p>
                <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] mb-1.5">{game.title}</h2>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">{game.description}</p>
              </div>
            </div>

            <div className="px-4 sm:px-5 pb-4 sm:pb-5">
              <button
                onClick={() => onStartGame(game.id, game.options)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                {game.key === 'challenge-all' ? (
                  <Trophy className="w-4 h-4" />
                ) : game.id === 'calligraphy' || game.id === 'draw-word' ? (
                  <PenTool className="w-4 h-4" />
                ) : game.id === 'memory' ? (
                  <Sparkles className="w-4 h-4" />
                ) : game.id === 'alphabet-order' ? (
                  <Shuffle className="w-4 h-4" />
                ) : (
                  <Gamepad2 className="w-4 h-4" />
                )}
                {game.buttonLabel || `Lancer ${game.title}`}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
