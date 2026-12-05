import React from 'react';
import { Gamepad2, PenTool, Sparkles } from 'lucide-react';
import { GameId } from './HomeView';
import { SafeImage } from './SafeImage';
import { StoryIllustration } from './StoryIllustration';

interface MiniGamesHubProps {
  onStartGame: (game: GameId) => void;
}

export const MiniGamesHub: React.FC<MiniGamesHubProps> = ({ onStartGame }) => {
  const games: Array<{
    id: GameId;
    title: string;
    meta: string;
    description: string;
    imageSrc?: string;
  }> = [
    {
      id: 'letter-hunt',
      title: 'La Chasse aux Lettres',
      meta: 'Écoute · Reconnaissance visuelle · 4 chapitres',
      description:
        'Écoute la lettre prononcée et sélectionne la bonne tuile arabe. Parfait pour mémoriser les 28 lettres sans stress.',
      imageSrc: '/src/assets/images/game_letter_hunt_1796453062443.jpg',
    },
    {
      id: 'word-builder',
      title: 'Les Mots Mêlés du Désert',
      meta: 'Vocabulaire · Lecture de droite à gauche',
      description:
        'Reconstitue les mots arabes (Lion, Lune, Soleil, Maison...) en plaçant chaque lettre de droite à gauche.',
      imageSrc: '/src/assets/images/game_word_builder_1796453063457.jpg',
    },
    {
      id: 'calligraphy',
      title: 'L’Ardoise Magique',
      meta: 'Calligraphie · Tracé guidé au doigt ou souris',
      description:
        'Dessine chaque lettre arabe sur une ardoise interactive avec modèle animé et points de repère lumineux.',
      imageSrc: '/src/assets/images/game_calligraphy_trace_1796453063879.jpg',
    },
    {
      id: 'memory',
      title: 'Mémo des Mots & Images',
      meta: 'Mémoire · Association image & son',
      description:
        'Retourne les cartes et associe chaque mot arabe prononcé à son dessin en français.',
    },
  ];

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-8">
        <p className="text-sm font-medium text-[#0284C7] mb-1">
          Salle de jeux éducatifs
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] mb-2">
          Tous les mini-jeux pour apprendre l’arabe
        </h1>
        <p className="text-[#475569]">
          Choisis une activité pour gagner des étoiles et débloquer de nouveaux trésors.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {games.map((game) => (
          <div
            key={game.id}
            className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden flex flex-col justify-between"
          >
            <div>
              <div className="h-52 bg-[#F8FAFC] border-b border-[#E2E8F0] overflow-hidden flex items-center justify-center">
                {game.imageSrc ? (
                  <SafeImage
                    src={game.imageSrc}
                    alt={game.title}
                    className="w-full h-full object-cover"
                    fallbackLabel={game.title}
                  />
                ) : (
                  <div className="flex items-center gap-6">
                    <div className="w-24 h-28 rounded-2xl bg-white border border-[#CBD5E1] flex items-center justify-center font-arabic text-3xl font-bold text-[#0284C7]">
                      نَجْم
                    </div>
                    <div className="w-24 h-28 rounded-2xl bg-white border border-[#CBD5E1] flex flex-col items-center justify-center">
                      <StoryIllustration id="star" className="w-14 h-14" />
                      <span className="text-xs font-semibold text-[#0F172A] mt-1">Étoile</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-6">
                <p className="text-xs text-[#64748B] mb-1.5">{game.meta}</p>
                <h2 className="text-xl font-bold text-[#0F172A] mb-2">{game.title}</h2>
                <p className="text-sm text-[#475569] leading-relaxed">{game.description}</p>
              </div>
            </div>

            <div className="px-6 pb-6">
              <button
                onClick={() => onStartGame(game.id)}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                {game.id === 'calligraphy' ? (
                  <PenTool className="w-4 h-4" />
                ) : game.id === 'memory' ? (
                  <Sparkles className="w-4 h-4" />
                ) : (
                  <Gamepad2 className="w-4 h-4" />
                )}
                Lancer {game.title}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
