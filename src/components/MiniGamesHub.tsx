import React, { useMemo } from 'react';
import {
  Calculator,
  Gamepad2,
  Gem,
  Mic,
  Palette,
  PenTool,
  Play,
  Shuffle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { AppSection, GameId } from './HomeView';
import { SafeImage } from './SafeImage';
import { StoryIllustration } from './StoryIllustration';
import { ActivityStage } from './ui/ActivityStage';
import { useCurriculum } from '../curriculum/CurriculumContext';
import {
  resolveAlphabetConfig,
  resolveAlphabetOrderConfig,
  resolveCalligraphyConfig,
  resolveDrawAnimalsConfig,
  resolveDrawMissingLetterConfig,
  resolveLetterHuntConfig,
  resolveMemoryConfig,
  resolveTreasureChestConfig,
  resolveVocalConfig,
  resolveWordBuilderConfig,
} from '../curriculum/activityConfig';
import {
  getEnabledImplementedActivityIds,
  resolveCurriculumNavEntries,
} from '../curriculum/navigationConfig';
import { resolveNumbersInstanceConfig } from '../curriculum/numbersConfig';
import { normalizeActivityToolBinding } from '../curriculum/toolRegistry';
import type { ActivityInstanceId } from '../curriculum/types';

interface MiniGamesHubProps {
  onStartGame: (
    game: GameId,
    options?: { letterId?: string; chapter?: number | 'all' }
  ) => void;
  onNavigate?: (section: AppSection) => void;
  onStartActivity?: (
    activityId: ActivityInstanceId,
    options?: { difficultyId?: string; chapter?: number | 'all'; letterId?: string }
  ) => void;
}

interface HubCard {
  key: string;
  kind: 'game' | 'section' | 'activity';
  gameId?: GameId;
  sectionId?: AppSection;
  activityId?: ActivityInstanceId;
  title: string;
  shortTag: string;
  rangeBadge?: string;
  arabicBadge?: string;
  imageSrc?: string;
  buttonLabel?: string;
  options?: { letterId?: string; chapter?: number | 'all' };
}

export const MiniGamesHub: React.FC<MiniGamesHubProps> = ({
  onStartGame,
  onNavigate,
  onStartActivity,
}) => {
  const { activeCurriculum, activeLanguage, activeResources } = useCurriculum();
  const fontClass = activeLanguage.typography.fontClass;
  const readingDir = activeLanguage.readingDirection;
  const writingDir = activeLanguage.writingDirection;

  const cards = useMemo<HubCard[]>(() => {
    const enabledIds = getEnabledImplementedActivityIds(activeCurriculum);
    const alphabetConfig = resolveAlphabetConfig(activeCurriculum);
    const letterHuntConfig = resolveLetterHuntConfig(activeCurriculum);
    const wordBuilderConfig = resolveWordBuilderConfig(activeCurriculum, activeResources);
    const calligraphyConfig = resolveCalligraphyConfig(activeCurriculum);
    const memoryConfig = resolveMemoryConfig(activeCurriculum, activeResources);
    const alphabetOrderConfig = resolveAlphabetOrderConfig(activeCurriculum);
    const drawMissingConfig = resolveDrawMissingLetterConfig(activeCurriculum, activeResources);
    const treasureConfig = resolveTreasureChestConfig(activeCurriculum, activeResources);
    const drawAnimalsConfig = resolveDrawAnimalsConfig(activeCurriculum);
    const vocalConfig = resolveVocalConfig(activeCurriculum);

    const readTag = (activityId: string, fallback: string): string => {
      const act = activeCurriculum.activities.find((a) => a.id === activityId);
      const raw = act?.params?.shortTagFr;
      return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : fallback;
    };

    const result: HubCard[] = [];

    if (enabledIds.has('letter-hunt')) {
      const challengeTag =
        letterHuntConfig.focusMode === 'syllables-and-forms'
          ? `${letterHuntConfig.questionsPerSession} manches · Syllabes & formes`
          : `${letterHuntConfig.letters.length} lettres · Étoiles bonus`;
      result.push({
        key: 'challenge-all',
        kind: 'game',
        gameId: 'letter-hunt',
        title:
          letterHuntConfig.focusMode === 'syllables-and-forms'
            ? `Grand Défi ${activeCurriculum.metadata.code}`
            : 'Grand Défi',
        shortTag: challengeTag,
        imageSrc: '/src/assets/images/game_arabic_challenge_1796500468925.jpg',
        buttonLabel: 'Jouer un défi',
        options: { chapter: 'all' },
      });

      result.push({
        key: 'letter-hunt',
        kind: 'game',
        gameId: 'letter-hunt',
        title: letterHuntConfig.labelFr,
        shortTag: readTag('letter-hunt', 'Écoute & trouve'),
        imageSrc: '/src/assets/images/game_letter_hunt_1796453062443.jpg',
      });
    }

    if (enabledIds.has('word-builder')) {
      result.push({
        key: 'word-builder',
        kind: 'game',
        gameId: 'word-builder',
        title: wordBuilderConfig.labelFr,
        shortTag: readTag('word-builder', 'Former des mots'),
        imageSrc: '/src/assets/images/game_word_builder_1796453063457.jpg',
      });
    }

    if (enabledIds.has('calligraphy')) {
      result.push({
        key: 'calligraphy',
        kind: 'game',
        gameId: 'calligraphy',
        title: calligraphyConfig.labelFr,
        shortTag: readTag('calligraphy', 'Tracer les lettres'),
        imageSrc: '/src/assets/images/game_calligraphy_trace_1796453063879.jpg',
      });
    }

    if (enabledIds.has('memory')) {
      result.push({
        key: 'memory',
        kind: 'game',
        gameId: 'memory',
        title: memoryConfig.labelFr,
        shortTag: readTag('memory', 'Cartes & sons'),
      });
    }

    if (enabledIds.has('alphabet-order')) {
      result.push({
        key: 'alphabet-order',
        kind: 'game',
        gameId: 'alphabet-order',
        title: alphabetOrderConfig.labelFr,
        shortTag: readTag(
          'alphabet-order',
          `Ranger les ${alphabetConfig.letters.length} lettres`
        ),
      });
    }

    if (enabledIds.has('draw-missing-letter')) {
      result.push({
        key: 'draw-word',
        kind: 'game',
        gameId: 'draw-word',
        title: drawMissingConfig.labelFr,
        shortTag: readTag('draw-missing-letter', 'Compléter un mot'),
      });
    }

    if (enabledIds.has('treasure-chest')) {
      result.push({
        key: 'treasure-chest',
        kind: 'game',
        gameId: 'treasure-chest',
        title: treasureConfig.labelFr,
        shortTag: readTag('treasure-chest', 'Associer mots & trésors'),
        imageSrc: '/src/assets/images/reward_treasure_chest_1796453063653.jpg',
      });
    }

    const dockEntries = resolveCurriculumNavEntries(
      activeCurriculum,
      alphabetConfig.letters.length,
      'dock'
    );
    const dockSections = new Set(
      dockEntries
        .filter((entry) => entry.kind === 'section' && entry.targetSection)
        .map((entry) => entry.targetSection!)
    );
    const dockActivityIds = new Set<string>(
      dockEntries
        .filter((entry) => entry.kind === 'activity' && entry.targetActivityId)
        .map((entry) => entry.targetActivityId!)
    );
    if (dockSections.has('draw')) dockActivityIds.add('draw-animals');
    if (dockSections.has('vocal')) dockActivityIds.add('vocal');
    if (dockSections.has('numbers')) dockActivityIds.add('numbers');

    const enabledNumberInstances = activeCurriculum.activities.filter((act) => {
      if (!act.enabled) return false;
      const binding = normalizeActivityToolBinding(act);
      return binding.valid && binding.toolId === 'number-explorer';
    });

    if (
      enabledNumberInstances.length > 1 ||
      (enabledNumberInstances.length === 1 &&
        !dockActivityIds.has(enabledNumberInstances[0].id) &&
        (onStartActivity || onNavigate))
    ) {
      for (const numAct of enabledNumberInstances) {
        const resolvedNum = resolveNumbersInstanceConfig(activeCurriculum, numAct.id);
        if (!resolvedNum.ok) continue;
        const primaryDiff =
          resolvedNum.config.difficulties.find(
            (d) => d.id === resolvedNum.config.defaultDifficultyId
          ) ?? resolvedNum.config.difficulties[0];
        const rangeSummary = primaryDiff
          ? `${primaryDiff.min}–${primaryDiff.max}`
          : '';
        const defaultTag = primaryDiff
          ? `${primaryDiff.rangeLabelFr} · ${primaryDiff.choicesCount} choix`
          : 'Explorer les nombres';
        result.push({
          key: `activity:${numAct.id}`,
          kind: 'activity',
          activityId: numAct.id,
          title: resolvedNum.config.labelFr,
          shortTag: readTag(numAct.id, defaultTag),
          rangeBadge: rangeSummary,
          arabicBadge: resolvedNum.config.labelAr || 'الأَرْقَام',
          buttonLabel: 'Explorer',
        });
      }
    }

    // Surface any enabled workshop sections (e.g. draw-animals, vocal) that are not pinned
    // directly in the active curriculum's bottom dock so every enabled activity remains reachable.
    if (onNavigate || onStartActivity) {
      if (enabledIds.has('draw-animals') && !dockActivityIds.has('draw-animals')) {
        result.push({
          key: 'section-draw',
          kind: 'section',
          sectionId: 'draw',
          title: drawAnimalsConfig.labelFr,
          shortTag: readTag('draw-animals', 'Dessin & vocabulaire'),
          buttonLabel: 'Ouvrir',
        });
      }

      if (enabledIds.has('vocal') && !dockActivityIds.has('vocal')) {
        result.push({
          key: 'section-vocal',
          kind: 'section',
          sectionId: 'vocal',
          title: vocalConfig.labelFr,
          shortTag: readTag('vocal', 'Prononciation au micro'),
          buttonLabel: 'Parler',
        });
      }
    }

    return result;
  }, [activeCurriculum, activeResources, onNavigate, onStartActivity]);

  const handleOpenCard = (card: HubCard) => {
    if (card.kind === 'activity' && card.activityId) {
      if (onStartActivity) {
        onStartActivity(card.activityId);
      } else if (card.sectionId && onNavigate) {
        onNavigate(card.sectionId);
      }
      return;
    }
    if (card.kind === 'section' && card.sectionId && onNavigate) {
      onNavigate(card.sectionId);
      return;
    }
    if (card.gameId) {
      onStartGame(card.gameId, card.options);
    }
  };

  return (
    <ActivityStage
      title="Salle de jeux"
      subtitle={`Choisis une activité (${activeCurriculum.metadata.labelFr}) pour gagner des étoiles`}
    >
      <div className="flex-1 min-h-0 overflow-y-auto pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {cards.map((game) => (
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
                  ) : game.gameId === 'alphabet-order' ? (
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
                  ) : game.gameId === 'draw-word' ? (
                    <div className="flex items-center gap-2 px-3" dir={writingDir}>
                      <span className="w-10 h-11 rounded-xl border-2 border-dashed border-[#0284C7] bg-[#E0F2FE]/60 flex items-center justify-center text-[#0284C7]">
                        <PenTool className="w-4 h-4" />
                      </span>
                      <span className={`${fontClass} text-3xl font-bold text-[#0F172A]`}>سَد</span>
                    </div>
                  ) : game.sectionId === 'draw' ? (
                    <div className="flex flex-col items-center gap-1.5 text-[#059669]">
                      <div className="w-12 h-12 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center">
                        <Palette className="w-6 h-6" />
                      </div>
                      <span className="text-[11px] font-bold text-[#047857]">Ardoise & modèles</span>
                    </div>
                  ) : game.sectionId === 'vocal' ? (
                    <div className="flex flex-col items-center gap-1.5 text-[#DC2626]">
                      <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center">
                        <Mic className="w-6 h-6" />
                      </div>
                      <span className="text-[11px] font-bold text-[#B91C1C]">Écoute & voix</span>
                    </div>
                  ) : game.kind === 'activity' && game.activityId ? (
                    <div className="flex flex-col items-center gap-1.5 text-[#B45309]">
                      <div className="px-3.5 py-1.5 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center gap-2">
                        <Calculator className="w-5 h-5 text-[#D97706]" />
                        {game.rangeBadge && (
                          <span dir="ltr" className="text-base font-extrabold text-[#92400E] tabular-nums">
                            {game.rangeBadge}
                          </span>
                        )}
                      </div>
                      {game.arabicBadge && (
                        <span dir={readingDir} className={`${fontClass} text-lg font-bold text-[#0F172A]`}>
                          {game.arabicBadge}
                        </span>
                      )}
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
                  onClick={() => handleOpenCard(game)}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 py-2 px-3 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold rounded-xl transition-transform active:scale-[0.98] whitespace-nowrap"
                >
                  {game.key === 'challenge-all' ? (
                    <Trophy className="w-4 h-4 shrink-0" />
                  ) : game.gameId === 'treasure-chest' ? (
                    <Gem className="w-4 h-4 shrink-0" />
                  ) : game.gameId === 'calligraphy' || game.gameId === 'draw-word' ? (
                    <PenTool className="w-4 h-4 shrink-0" />
                  ) : game.gameId === 'memory' ? (
                    <Sparkles className="w-4 h-4 shrink-0" />
                  ) : game.gameId === 'alphabet-order' ? (
                    <Shuffle className="w-4 h-4 shrink-0" />
                  ) : game.gameId === 'letter-hunt' ? (
                    <Gamepad2 className="w-4 h-4 shrink-0" />
                  ) : game.sectionId === 'draw' ? (
                    <Palette className="w-4 h-4 shrink-0" />
                  ) : game.sectionId === 'vocal' ? (
                    <Mic className="w-4 h-4 shrink-0" />
                  ) : game.kind === 'activity' ? (
                    <Calculator className="w-4 h-4 shrink-0" />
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
