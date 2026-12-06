import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, Delete, Lightbulb, RotateCcw, Star, Volume2, XCircle } from 'lucide-react';
import { ARABIC_LETTERS, ArabicWordChallenge, WORD_CHALLENGES } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { playSoundEffect, playVoiceCue, speakArabicText, stopAllAudioPlayback } from '../../utils/soundEngine';
import { SafeImage } from '../SafeImage';
import { StoryIllustration } from '../StoryIllustration';

type GamePhase = 'INTRO' | 'PLAYING' | 'ROUND_SUMMARY';

interface TileToken {
  uid: string;
  letter: string;
}

interface WordBuilderGameProps {
  onBack: () => void;
}

const TOTAL_WORDS = 6;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildBank(challenge: ArabicWordChallenge, addDistractors: boolean): TileToken[] {
  const base: TileToken[] = challenge.letters.map((letter, idx) => ({
    uid: `${challenge.id}_req_${idx}_${letter}`,
    letter,
  }));

  if (addDistractors) {
    const extras = shuffle(
      ARABIC_LETTERS.map((l) => l.letter).filter((ch) => !challenge.letters.includes(ch))
    ).slice(0, 2);
    extras.forEach((letter, idx) => {
      base.push({ uid: `${challenge.id}_dist_${idx}_${letter}`, letter });
    });
  }

  return shuffle(base);
}

export const WordBuilderGame: React.FC<WordBuilderGameProps> = ({ onBack }) => {
  const { progress, awardStars, incrementGamesPlayed } = useProgress();
  const [phase, setPhase] = useState<GamePhase>('INTRO');
  const [includeDistractors, setIncludeDistractors] = useState(false);
  const [deck, setDeck] = useState<ArabicWordChallenge[]>([]);
  const [idx, setIdx] = useState(0);
  const [bank, setBank] = useState<TileToken[]>([]);
  const [placed, setPlaced] = useState<TileToken[]>([]);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [earnedStars, setEarnedStars] = useState(0);
  const [solvedCount, setSolvedCount] = useState(0);

  const currentWord = deck[idx];

  const startRound = (word: ArabicWordChallenge, distractors: boolean) => {
    setBank(buildBank(word, distractors));
    setPlaced([]);
    setStatus('idle');
    speakArabicText(word.arabicWord, {
      enabled: progress.soundEnabled,
      style: 'word',
    });
  };

  const startGame = () => {
    const chosen = shuffle(WORD_CHALLENGES).slice(0, TOTAL_WORDS);
    setDeck(chosen);
    setIdx(0);
    setEarnedStars(0);
    setSolvedCount(0);
    setPhase('PLAYING');
    setBank(buildBank(chosen[0], includeDistractors));
    setPlaced([]);
    setStatus('idle');
    playVoiceCue('cue_build_word', {
      enabled: progress.soundEnabled,
      onEnd: () => {
        speakArabicText(chosen[0].arabicWord, {
          enabled: progress.soundEnabled,
          style: 'word',
        });
      },
    });
  };

  const usedUids = useMemo(() => new Set(placed.map((p) => p.uid)), [placed]);

  const verifyAttempt = (nextPlaced: TileToken[], word: ArabicWordChallenge) => {
    if (nextPlaced.length < word.letters.length) return;
    const isMatch = nextPlaced.every((tile, pos) => tile.letter === word.letters[pos]);
    if (isMatch) {
      playSoundEffect('success', progress.soundEnabled);
      speakArabicText(word.arabicWord, {
        enabled: progress.soundEnabled,
        style: 'word',
      });
      setStatus('correct');
      setEarnedStars((s) => s + 3);
      setSolvedCount((c) => c + 1);
    } else {
      playSoundEffect('tryAgain', progress.soundEnabled);
      setStatus('wrong');
    }
  };

  const handleSelectTile = (tile: TileToken) => {
    if (!currentWord || status === 'correct' || usedUids.has(tile.uid)) return;
    if (placed.length >= currentWord.letters.length) return;

    playSoundEffect('pop', progress.soundEnabled);
    const nextPlaced = [...placed, tile];
    setPlaced(nextPlaced);
    setStatus('idle');
    verifyAttempt(nextPlaced, currentWord);
  };

  const handleRemoveLast = () => {
    if (placed.length === 0 || status === 'correct') return;
    playSoundEffect('pop', progress.soundEnabled);
    setPlaced((prev) => prev.slice(0, -1));
    setStatus('idle');
  };

  const handleHint = () => {
    if (!currentWord || status === 'correct') return;
    const nextPos = placed.length;
    if (nextPos >= currentWord.letters.length) return;
    const expectedLetter = currentWord.letters[nextPos];
    const matchToken = bank.find((t) => t.letter === expectedLetter && !usedUids.has(t.uid));
    if (matchToken) {
      handleSelectTile(matchToken);
    }
  };

  const handleNextWord = () => {
    if (idx + 1 >= deck.length) {
      const total = earnedStars + 2;
      setEarnedStars(total);
      awardStars(total, `Atelier des Mots terminé (${solvedCount}/${deck.length}) !`);
      incrementGamesPlayed();
      playSoundEffect('fanfare', progress.soundEnabled);
      playVoiceCue('enc_bravo_2', { enabled: progress.soundEnabled });
      setPhase('ROUND_SUMMARY');
    } else {
      const nextIdx = idx + 1;
      setIdx(nextIdx);
      startRound(deck[nextIdx], includeDistractors);
    }
  };

  if (phase === 'INTRO') {
    return (
      <section className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
        <button
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] mb-3 sm:mb-4 py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux mini-jeux
        </button>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 bg-[#EEF2F6]">
            <SafeImage
              src="/src/assets/images/game_word_builder_1796453063457.jpg"
              alt="Pièces de puzzle en bois illustrant des mots arabes"
              className="w-full h-40 sm:h-48 lg:h-full object-cover"
              fallbackLabel="Mots Mêlés du Désert"
            />
          </div>
          <div className="lg:col-span-7 p-4 sm:p-6 lg:p-8 flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-1">
                Mini-jeu 02 · Lecture de droite à gauche
              </p>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A] mb-2">
                Les Mots Mêlés du Désert
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed mb-4">
                Observe l’image, écoute le mot en arabe, puis assemble les lettres dans le bon ordre — de droite à gauche ! Parfait pour comprendre comment les lettres forment de vrais mots.
              </p>

              <div className="space-y-2.5">
                <span className="block text-xs sm:text-sm font-semibold text-[#0F172A]">
                  Niveau de défi
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setIncludeDistractors(false)}
                    className={`min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border transition-colors whitespace-nowrap ${
                      !includeDistractors
                        ? 'bg-[#0284C7] text-white border-[#0284C7]'
                        : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:bg-[#EEF2F6]'
                    }`}
                  >
                    Mode Découverte (lettres exactes)
                  </button>
                  <button
                    onClick={() => setIncludeDistractors(true)}
                    className={`min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border transition-colors whitespace-nowrap ${
                      includeDistractors
                        ? 'bg-[#0284C7] text-white border-[#0284C7]'
                        : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:bg-[#EEF2F6]'
                    }`}
                  >
                    Mode Explorateur (+2 lettres pièges)
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
              <div className="text-xs sm:text-sm text-[#64748B]">
                6 mots illustrés · +3 étoiles par mot réussi
              </div>
              <button
                onClick={startGame}
                className="min-h-[44px] px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                Assembler les mots
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (phase === 'ROUND_SUMMARY') {
    return (
      <section className="max-w-2xl mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center">
          <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-[#ECFDF5] flex items-center justify-center">
            <StoryIllustration id="book" className="w-14 h-14" />
          </div>
          <p className="text-sm font-medium text-[#059669] mb-1">
            Atelier terminé
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] mb-3">
            Super constructeur de mots !
          </h2>
          <p className="text-[#475569] mb-8">
            Tu as reconstruit {solvedCount} mots arabes complets et lu de droite à gauche comme un champion.
          </p>

          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-5 max-w-xs mx-auto mb-8">
            <div className="text-xs text-[#92400E] mb-1">Étoiles remportées</div>
            <div className="text-3xl font-bold text-[#D97706] tabular-nums flex items-center justify-center gap-2">
              <Star className="w-6 h-6 fill-[#F59E0B] text-[#D97706]" />
              +{earnedStars}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={startGame}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              Nouvelle série
            </button>
            <button
              onClick={onBack}
              className="px-6 py-3 bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              Autres mini-jeux
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-4xl mx-auto px-3 sm:px-6 py-3 sm:py-6">
      {/* Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 sm:mb-4 pb-3 border-b border-[#E2E8F0]">
        <button
          onClick={() => {
            stopAllAudioPlayback();
            setPhase('INTRO');
          }}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Quitter
        </button>

        <div className="flex items-center gap-3 text-xs sm:text-sm font-medium text-[#334155] tabular-nums">
          <span>
            Mot {idx + 1} / {deck.length}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-[#D97706] font-semibold">
            <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706]" />
            +{earnedStars}
          </span>
        </div>
      </div>

      {currentWord && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-6">
          {/* Illustration + Word Target */}
          <div className="flex flex-row items-center justify-center gap-4 sm:gap-6 mb-5 pb-4 border-b border-[#E2E8F0]">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center shrink-0">
              <StoryIllustration id={currentWord.illustrationId} className="w-14 h-14 sm:w-18 sm:h-18" />
            </div>
            <div className="text-left min-w-0">
              <p className="text-xs sm:text-sm text-[#64748B] mb-0.5 truncate">
                {currentWord.category} · {currentWord.translit}
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] mb-2">
                {currentWord.french}
              </h2>
              <button
                onClick={() =>
                  speakArabicText(currentWord.arabicWord, {
                    enabled: progress.soundEnabled,
                    style: 'word',
                  })
                }
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs sm:text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4 text-[#0284C7]" />
                Écouter le mot
              </button>
            </div>
          </div>

          {/* RTL Assembly Slots */}
          <div className="mb-5">
            <p className="text-center text-xs font-medium text-[#64748B] mb-2.5">
              Sens d’écriture arabe : de droite à gauche (1er bloc à droite ←)
            </p>
            <div
              dir="rtl"
              className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5"
            >
              {currentWord.letters.map((_, slotIndex) => {
                const token = placed[slotIndex];
                return (
                  <div
                    key={slotIndex}
                    className={`w-16 h-20 sm:w-20 sm:h-24 rounded-2xl border-2 flex flex-col items-center justify-center transition-colors ${
                      status === 'correct'
                        ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                        : status === 'wrong'
                        ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
                        : token
                        ? 'bg-white border-[#0284C7] text-[#0F172A]'
                        : 'bg-[#F8FAFC] border-dashed border-[#CBD5E1] text-[#94A3B8]'
                    }`}
                  >
                    {token ? (
                      <span className="font-arabic text-3xl sm:text-4xl leading-none">
                        {token.letter}
                      </span>
                    ) : (
                      <span className="text-sm font-semibold tabular-nums">
                        {slotIndex + 1}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Scrambled Bank */}
          <div className="mb-5">
            <p className="text-center text-xs sm:text-sm font-medium text-[#475569] mb-3">
              Touche les lettres dans l’ordre pour former le mot :
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              {bank.map((tile) => {
                const isUsed = usedUids.has(tile.uid);
                return (
                  <button
                    key={tile.uid}
                    onClick={() => handleSelectTile(tile)}
                    disabled={isUsed || status === 'correct'}
                    className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 flex items-center justify-center transition-transform duration-150 ${
                      isUsed
                        ? 'bg-[#F1F5F9] border-[#E2E8F0] text-[#CBD5E1] opacity-40 cursor-not-allowed'
                        : 'bg-white border-[#CBD5E1] hover:border-[#0284C7] hover:-translate-y-0.5 text-[#0F172A] active:scale-95'
                    }`}
                  >
                    <span className="font-arabic text-3xl sm:text-4xl leading-none">{tile.letter}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controls & Status */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              <button
                onClick={handleRemoveLast}
                disabled={placed.length === 0 || status === 'correct'}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] disabled:opacity-40 text-xs sm:text-sm font-medium text-[#0F172A] transition-colors whitespace-nowrap"
              >
                <Delete className="w-4 h-4" />
                Effacer dernière
              </button>
              <button
                onClick={handleHint}
                disabled={status === 'correct' || placed.length >= currentWord.letters.length}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] disabled:opacity-40 text-xs sm:text-sm font-medium text-[#92400E] border border-[#FDE68A] transition-colors whitespace-nowrap"
              >
                <Lightbulb className="w-4 h-4 text-[#D97706]" />
                Indice
              </button>
            </div>

            {status === 'correct' ? (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#059669]">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="font-arabic text-xl">{currentWord.arabicWord}</span> — Parfait !
                </span>
                <button
                  onClick={handleNextWord}
                  className="min-h-[44px] px-5 py-2 bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
                >
                  {idx + 1 >= deck.length ? 'Voir la récompense' : 'Mot suivant'}
                </button>
              </div>
            ) : status === 'wrong' ? (
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#DC2626]">
                <XCircle className="w-5 h-5" />
                Ordre incorrect ! Efface ou réessaie de droite à gauche.
              </div>
            ) : (
              <span className="text-xs sm:text-sm text-[#64748B]">
                Complète les {currentWord.letters.length} cases
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
