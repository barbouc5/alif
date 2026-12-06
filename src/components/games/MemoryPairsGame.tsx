import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Star } from 'lucide-react';
import { WORD_CHALLENGES, IllustrationId } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { playSoundEffect, playVoiceCue, speakArabicText, stopAllAudioPlayback } from '../../utils/soundEngine';
import { StoryIllustration } from '../StoryIllustration';

type GamePhase = 'INTRO' | 'PLAYING' | 'ROUND_SUMMARY';

interface MemoryCard {
  uid: string;
  pairId: string;
  kind: 'arabic' | 'french';
  arabicWord: string;
  french: string;
  translit: string;
  illustrationId: IllustrationId;
}

interface MemoryPairsGameProps {
  onBack: () => void;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function createDeck(): MemoryCard[] {
  const chosen = shuffle(WORD_CHALLENGES).slice(0, 6);
  const cards: MemoryCard[] = [];
  chosen.forEach((w) => {
    cards.push({
      uid: `${w.id}_ar`,
      pairId: w.id,
      kind: 'arabic',
      arabicWord: w.arabicWord,
      french: w.french,
      translit: w.translit,
      illustrationId: w.illustrationId,
    });
    cards.push({
      uid: `${w.id}_fr`,
      pairId: w.id,
      kind: 'french',
      arabicWord: w.arabicWord,
      french: w.french,
      translit: w.translit,
      illustrationId: w.illustrationId,
    });
  });
  return shuffle(cards);
}

export const MemoryPairsGame: React.FC<MemoryPairsGameProps> = ({ onBack }) => {
  const { progress, awardStars, incrementGamesPlayed } = useProgress();
  const [phase, setPhase] = useState<GamePhase>('INTRO');
  const [cards, setCards] = useState<MemoryCard[]>([]);
  const [flippedUids, setFlippedUids] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [earnedStars, setEarnedStars] = useState(0);
  const lockRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const startGame = () => {
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    lockRef.current = false;
    setCards(createDeck());
    setFlippedUids([]);
    setMatchedPairIds([]);
    setMoves(0);
    setEarnedStars(0);
    setPhase('PLAYING');
    playSoundEffect('pop', progress.soundEnabled);
    playVoiceCue('cue_memory_pairs', { enabled: progress.soundEnabled });
  };

  const handleCardClick = (card: MemoryCard) => {
    if (lockRef.current) return;
    if (flippedUids.includes(card.uid) || matchedPairIds.includes(card.pairId)) return;

    if (card.kind === 'arabic') {
      speakArabicText(card.arabicWord, {
        enabled: progress.soundEnabled,
        style: 'word',
      });
    } else {
      playSoundEffect('pop', progress.soundEnabled);
    }

    const nextFlipped = [...flippedUids, card.uid];
    setFlippedUids(nextFlipped);

    if (nextFlipped.length === 2) {
      lockRef.current = true;
      const nextMoves = moves + 1;
      setMoves(nextMoves);

      const first = cards.find((c) => c.uid === nextFlipped[0]);
      const second = cards.find((c) => c.uid === nextFlipped[1]);

      if (first && second && first.pairId === second.pairId) {
        const nextMatched = [...matchedPairIds, first.pairId];
        setMatchedPairIds(nextMatched);
        setFlippedUids([]);
        lockRef.current = false;
        playSoundEffect('success', progress.soundEnabled);

        if (nextMatched.length === 6) {
          const stars = nextMoves <= 10 ? 6 : 4;
          setEarnedStars(stars);
          awardStars(stars, `Mémo réussi en ${nextMoves} coups !`);
          incrementGamesPlayed();
          timeoutRef.current = window.setTimeout(() => {
            playSoundEffect('fanfare', progress.soundEnabled);
            playVoiceCue('enc_bravo_2', { enabled: progress.soundEnabled });
            setPhase('ROUND_SUMMARY');
          }, 700);
        }
      } else {
        timeoutRef.current = window.setTimeout(() => {
          setFlippedUids([]);
          lockRef.current = false;
        }, 900);
      }
    }
  };

  if (phase === 'INTRO') {
    return (
      <section className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
        <button
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] mb-3 sm:mb-4 py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux mini-jeux
        </button>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-7 grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-center">
          <div className="md:col-span-5 flex flex-col items-center justify-center bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div className="w-20 h-24 rounded-xl bg-white border border-[#CBD5E1] flex items-center justify-center font-arabic text-2xl font-bold text-[#0284C7]">
                قَمَر
              </div>
              <div className="w-20 h-24 rounded-xl bg-white border border-[#CBD5E1] flex flex-col items-center justify-center p-2">
                <StoryIllustration id="moon" className="w-11 h-11" />
                <span className="text-xs font-semibold text-[#0F172A] mt-1">Lune</span>
              </div>
            </div>
            <span className="text-xs text-[#64748B]">Associe chaque mot à son dessin</span>
          </div>

          <div className="md:col-span-7 space-y-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-1">
                Mini-jeu 04 · Mémoire sonore et visuelle
              </p>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A] mb-2">
                Mémo des Mots & Images
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                Retourne les cartes deux par deux pour associer chaque mot arabe à son illustration en français. Lorsque tu retournes une carte arabe, tu entends sa prononciation !
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
              <span className="text-xs sm:text-sm text-[#64748B]">6 paires · Jusqu’à 6 étoiles</span>
              <button
                onClick={startGame}
                className="min-h-[44px] px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                Mélanger les cartes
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
            <StoryIllustration id="crown" className="w-14 h-14" />
          </div>
          <p className="text-sm font-medium text-[#059669] mb-1">Mémo terminé</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] mb-3">
            Quelle mémoire incroyable !
          </h2>
          <p className="text-[#475569] mb-8">
            Tu as retrouvé les 6 paires en {moves} essais.
          </p>

          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-5 max-w-xs mx-auto mb-8">
            <div className="text-xs text-[#92400E] mb-1">Étoiles gagnées</div>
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
              Rejouer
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
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-[#E2E8F0]">
        <button
          onClick={() => {
            if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
            stopAllAudioPlayback();
            setPhase('INTRO');
          }}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Quitter
        </button>

        <div className="flex items-center gap-3 text-xs sm:text-sm font-medium text-[#334155] tabular-nums">
          <span>Paires : {matchedPairIds.length} / 6</span>
          <span aria-hidden="true">·</span>
          <span>Essais : {moves}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm:gap-3.5 max-w-3xl mx-auto">
        {cards.map((card) => {
          const isMatched = matchedPairIds.includes(card.pairId);
          const isRevealed = isMatched || flippedUids.includes(card.uid);

          return (
            <button
              key={card.uid}
              onClick={() => handleCardClick(card)}
              disabled={isRevealed}
              className={`min-h-[100px] sm:min-h-[114px] rounded-2xl border-2 p-2.5 flex flex-col items-center justify-center transition-transform duration-150 ${
                isMatched
                  ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                  : isRevealed
                  ? 'bg-white border-[#0284C7] text-[#0F172A]'
                  : 'bg-[#0284C7] border-[#0369A1] hover:bg-[#0369A1] text-white active:scale-95'
              }`}
            >
              {!isRevealed ? (
                <span className="font-arabic text-3xl opacity-85" aria-label="Carte cachée">
                  ؟
                </span>
              ) : card.kind === 'arabic' ? (
                <div className="flex flex-col items-center gap-1">
                  <span className="font-arabic text-2xl sm:text-3xl font-bold" dir="rtl">
                    {card.arabicWord}
                  </span>
                  <span className="text-[11px] sm:text-xs text-[#64748B]">{card.translit}</span>
                  {isMatched && <CheckCircle2 className="w-4 h-4 text-[#059669] mt-0.5" />}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1">
                  <StoryIllustration id={card.illustrationId} className="w-10 h-10 sm:w-12 sm:h-12" />
                  <span className="text-xs sm:text-sm font-semibold">{card.french}</span>
                  {isMatched && <CheckCircle2 className="w-4 h-4 text-[#059669]" />}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};
