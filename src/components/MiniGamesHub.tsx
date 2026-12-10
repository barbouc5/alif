import React from 'react';
import { Gamepad2, Gem, PenTool, Play, Shuffle, Sparkles, Trophy } from 'lucide-react';
import { GameId } from './HomeView';
import { SafeImage } from './SafeImage';
import { StoryIllustration } from './StoryIllustration';
import { ActivityStage } from './ui/ActivityStage';
import { useCurriculum } from '../curriculum/CurriculumContext';

interface MiniGamesHubProps {
  onStartGame: (
    game: GameId,
    options?: { letterId?: string; chapter?: number | 'all' }
  ) => void;
}

export const MiniGamesHub: React.FC<MiniGamesHubProps> = ({ onStartGame }) => {
  const { activeLanguage } = useCurriculum();
  const fontClass = activeLanguage.typography.fontClass;
  const readingDir = activeLanguage.readingDirection;
  const writingDir = activeLanguage.writingDirection;
  const games: Array<{
    key: string;
    id: GameId;
    title: string;
    shortTag: string;
    imageSrc?: string;
    buttonLabel?: string;
    options?: { letterId?: string; chapter?: number | 'all' };
  }> = [
    {
      key: 'challenge-all',
      id: 'letter-hunt',
      title: 'Grand Défi',
      shortTag: '28 lettres · Étoiles bonus',
      imageSrc: '/src/assets/images/game_arabic_challenge_1796500468925.jpg',
      buttonLabel: 'Jouer un défi',
      options: { chapter: 'all' },
    },
    {
      key: 'letter-hunt',
      id: 'letter-hunt',
      title: 'Chasse aux Lettres',
      shortTag: 'Écoute & trouve',
      imageSrc: '/src/assets/images/game_letter_hunt_1796453062443.jpg',
    },
    {
      key: 'word-builder',
      id: 'word-builder',
      title: 'Mots Mêlés',
      shortTag: 'Former des mots',
      imageSrc: '/src/assets/images/game_word_builder_1796453063457.jpg',
    },
    {
      key: 'calligraphy',
      id: 'calligraphy',
      title: 'Ardoise Magique',
      shortTag: 'Tracer les lettres',
      imageSrc: '/src/assets/images/game_calligraphy_trace_1796453063879.jpg',
    },
    {
      key: 'memory',
      id: 'memory',
      title: 'Mémo Images',
      shortTag: 'Cartes & sons',
    },
    {
      key: 'alphabet-order',
      id: 'alphabet-order',
      title: 'Tableau Alphabet',
      shortTag: 'Ranger les 28 lettres',
    },
    {
      key: 'draw-word',
      id: 'draw-word',
      title: 'Ardoise des Mots',
      shortTag: 'Compléter un mot',
    },
    {
      key: 'treasure-chest',
      id: 'treasure-chest',
      title: 'Coffre aux Trésors',
      shortTag: 'Associer mots & trésors',
      imageSrc: '/src/assets/images/reward_treasure_chest_1796453063653.jpg',
    },
  ];

  return (
    <ActivityStage
      title="Salle de jeux"
      subtitle="Choisis un mini-jeu pour gagner des étoiles"
    >
      <div className="flex-1 min-h-0 overflow-y-auto pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {games.map((game) => (
            <div
              key={game.key}
              className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <div className="h-28 sm:h-32 bg-[#F8FAFC] border-b border-[#E2E8F0] overflow-hidden flex items-center justify-center">
                  {game.imageSrc ? (
                    <SafeImage
                      src={game.imageSrc}
                      alt={game.title}
                      className="w-full h-full object-cover"
                      fallbackLabel={game.title}
                    />
                  ) : game.id === 'alphabet-order' ? (
                    <div className="flex items-center gap-1.5 px-3" dir={readingDir}>
                      {['أ', 'ب', 'ت', 'ث'].map((glyph, idx) => (
                        <span
                          key={glyph}
                          className={`w-10 h-11 rounded-xl border flex items-center justify-center ${fontClass} text-xl font-bold ${
                            idx < 2
                              ? 'bg-[#ECFDF5] border-[#10B981] text-[#047857]'
                              : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                          }`}
                        >
                          {glyph}
                        </span>
                      ))}
                    </div>
                  ) : game.id === 'draw-word' ? (
                    <div className="flex items-center gap-2 px-3" dir={writingDir}>
                      <span className="w-10 h-11 rounded-xl border-2 border-dashed border-[#0284C7] bg-[#E0F2FE]/60 flex items-center justify-center text-[#0284C7]">
                        <PenTool className="w-4 h-4" />
                      </span>
                      <span className={`${fontClass} text-3xl font-bold text-[#0F172A]`}>سَد</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div
                        dir={readingDir}
                        className={`w-16 h-20 rounded-xl bg-white border border-[#CBD5E1] flex items-center justify-center ${fontClass} text-2xl font-bold text-[#0284C7]`}
                      >
                        نَجْم
                      </div>
                      <div className="w-16 h-20 rounded-xl bg-white border border-[#CBD5E1] flex flex-col items-center justify-center">
                        <StoryIllustration id="star" className="w-9 h-9" />
                        <span className="text-[10px] font-bold text-[#0F172A]">Étoile</span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-3 sm:p-3.5">
                  <p className="text-[11px] font-medium text-[#64748B] truncate">{game.shortTag}</p>
                  <h2 className="text-base font-bold text-[#0F172A] truncate">{game.title}</h2>
                </div>
              </div>

              <div className="px-3 sm:px-3.5 pb-3 sm:pb-3.5">
                <button
                  type="button"
                  onClick={() => onStartGame(game.id, game.options)}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 py-2 px-3 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold rounded-xl transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  {game.key === 'challenge-all' ? (
                    <Trophy className="w-4 h-4 shrink-0" />
                  ) : game.id === 'treasure-chest' ? (
                    <Gem className="w-4 h-4 shrink-0" />
                  ) : game.id === 'calligraphy' || game.id === 'draw-word' ? (
                    <PenTool className="w-4 h-4 shrink-0" />
                  ) : game.id === 'memory' ? (
                    <Sparkles className="w-4 h-4 shrink-0" />
                  ) : game.id === 'alphabet-order' ? (
                    <Shuffle className="w-4 h-4 shrink-0" />
                  ) : game.id === 'letter-hunt' ? (
                    <Gamepad2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <Play className="w-4 h-4 shrink-0" />
                  )}
                  <span>{game.buttonLabel || 'Jouer'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ActivityStage>
  );
};
