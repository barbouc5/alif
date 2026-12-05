import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Star, Volume2, XCircle } from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter, CHAPTERS } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { playSoundEffect, speakArabicText } from '../../utils/soundEngine';
import { SafeImage } from '../SafeImage';
import { StoryIllustration } from '../StoryIllustration';

type GamePhase = 'INTRO' | 'PLAYING' | 'ROUND_SUMMARY';

interface RoundQuestion {
  target: ArabicLetter;
  options: ArabicLetter[];
}

interface LetterHuntGameProps {
  onBack: () => void;
}

const TOTAL_ROUNDS = 8;

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuestions(chapterFilter: number | 'all'): RoundQuestion[] {
  const pool =
    chapterFilter === 'all'
      ? ARABIC_LETTERS
      : ARABIC_LETTERS.filter((l) => l.chapter === chapterFilter);

  const shuffledPool = shuffleArray(pool);
  const selectedTargets: ArabicLetter[] = [];
  while (selectedTargets.length < TOTAL_ROUNDS) {
    selectedTargets.push(...shuffledPool);
  }

  return selectedTargets.slice(0, TOTAL_ROUNDS).map((target) => {
    const others = shuffleArray(pool.filter((l) => l.id !== target.id)).slice(0, 3);
    // Fallback if pool is somehow smaller than 4
    while (others.length < 3) {
      const extra = ARABIC_LETTERS.find(
        (l) => l.id !== target.id && !others.some((o) => o.id === l.id)
      );
      if (extra) others.push(extra);
      else break;
    }
    return {
      target,
      options: shuffleArray([target, ...others]),
    };
  });
}

export const LetterHuntGame: React.FC<LetterHuntGameProps> = ({ onBack }) => {
  const { progress, awardStars, markLetterMastered, incrementGamesPlayed } = useProgress();
  const [phase, setPhase] = useState<GamePhase>('INTRO');
  const [chapterFilter, setChapterFilter] = useState<number | 'all'>(1);
  const [questions, setQuestions] = useState<RoundQuestion[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [roundStatus, setRoundStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [hadWrongAttempt, setHadWrongAttempt] = useState(false);
  const [earnedStarsInRun, setEarnedStarsInRun] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const currentQuestion = questions[roundIdx];

  const startGame = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const built = buildQuestions(chapterFilter);
    setQuestions(built);
    setRoundIdx(0);
    setCorrectCount(0);
    setStreak(0);
    setSelectedId(null);
    setRoundStatus('idle');
    setHadWrongAttempt(false);
    setEarnedStarsInRun(0);
    setPhase('PLAYING');
    playSoundEffect('pop', progress.soundEnabled);
    if (built[0]) {
      window.setTimeout(() => {
        speakArabicText(built[0].target.vowels.fatha, progress.soundEnabled);
      }, 250);
    }
  };

  const advanceRound = (nextCorrectCount: number, nextStars: number) => {
    if (roundIdx + 1 >= TOTAL_ROUNDS) {
      const bonus = nextCorrectCount >= 7 ? 3 : 1;
      const totalAward = nextStars + bonus;
      setEarnedStarsInRun(totalAward);
      awardStars(totalAward, `Chasse aux Lettres terminée (${nextCorrectCount}/${TOTAL_ROUNDS}) !`);
      incrementGamesPlayed();
      playSoundEffect('fanfare', progress.soundEnabled);
      setPhase('ROUND_SUMMARY');
    } else {
      const nextIdx = roundIdx + 1;
      setRoundIdx(nextIdx);
      setSelectedId(null);
      setRoundStatus('idle');
      setHadWrongAttempt(false);
      speakArabicText(questions[nextIdx].target.vowels.fatha, progress.soundEnabled);
    }
  };

  const handleOptionClick = (option: ArabicLetter) => {
    if (!currentQuestion || roundStatus === 'correct') return;
    setSelectedId(option.id);

    if (option.id === currentQuestion.target.id) {
      playSoundEffect('success', progress.soundEnabled);
      setRoundStatus('correct');
      const nextCorrect = hadWrongAttempt ? correctCount : correctCount + 1;
      const nextStreak = hadWrongAttempt ? 1 : streak + 1;
      const starsForHit = hadWrongAttempt ? 1 : 2;
      const nextStars = earnedStarsInRun + starsForHit;

      setCorrectCount(nextCorrect);
      setStreak(nextStreak);
      setEarnedStarsInRun(nextStars);
      markLetterMastered(currentQuestion.target.id);

      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        advanceRound(nextCorrect, nextStars);
      }, 1150);
    } else {
      playSoundEffect('tryAgain', progress.soundEnabled);
      setRoundStatus('wrong');
      setHadWrongAttempt(true);
      setStreak(0);
    }
  };

  const chapterLabel = useMemo(() => {
    if (chapterFilter === 'all') return 'Toutes les 28 lettres';
    return CHAPTERS.find((c) => c.id === chapterFilter)?.title || 'Chapitre';
  }, [chapterFilter]);

  if (phase === 'INTRO') {
    return (
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] mb-6 py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux mini-jeux
        </button>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 bg-[#EEF2F6]">
            <SafeImage
              src="/src/assets/images/game_letter_hunt_1796453062443.jpg"
              alt="Blocs en bois et tuiles de lettres arabes"
              className="w-full h-64 lg:h-full object-cover"
              fallbackLabel="Chasse aux Lettres"
            />
          </div>
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6">
            <div>
              <p className="text-sm font-medium text-[#0284C7] mb-2">
                Mini-jeu 01 · Écoute et reconnaissance
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A] mb-3">
                La Chasse aux Lettres
              </h1>
              <p className="text-[#475569] leading-relaxed mb-6">
                Écoute le son ou lis l’indice du fennec, puis touche la bonne tuile arabe parmi les quatre choix proposés. Plus tu enchaînes de bonnes réponses, plus tu récoltes d’étoiles !
              </p>

              <div className="space-y-3">
                <span className="block text-sm font-semibold text-[#0F172A]">
                  Choisis ton niveau de lettres
                </span>
                <div className="flex flex-wrap gap-2">
                  {[
                    { value: 1 as const, label: 'Chapitre 1 (Alif–Khâ)' },
                    { value: 2 as const, label: 'Chapitre 2 (Dâl–Sâd)' },
                    { value: 3 as const, label: 'Chapitre 3 (Dâd–Qâf)' },
                    { value: 4 as const, label: 'Chapitre 4 (Kâf–Yâ)' },
                    { value: 'all' as const, label: 'Toutes (28 lettres)' },
                  ].map((opt) => (
                    <button
                      key={String(opt.value)}
                      onClick={() => setChapterFilter(opt.value)}
                      className={`px-3.5 py-2.5 text-sm font-medium rounded-xl border transition-colors whitespace-nowrap ${
                        chapterFilter === opt.value
                          ? 'bg-[#0284C7] text-white border-[#0284C7]'
                          : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:bg-[#EEF2F6]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E2E8F0]">
              <div className="text-sm text-[#64748B]">
                8 manches · Jusqu’à 19 étoiles par partie
              </div>
              <button
                onClick={startGame}
                className="px-6 py-3 bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                Commencer la partie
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
          <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-[#FEF3C7] flex items-center justify-center">
            <StoryIllustration id="star" className="w-14 h-14" />
          </div>
          <p className="text-sm font-medium text-[#059669] mb-1">
            Mission accomplie · {chapterLabel}
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] mb-3">
            Bravo jeune explorateur !
          </h2>
          <p className="text-[#475569] mb-8">
            Tu as identifié {correctCount} lettres du premier coup sur {TOTAL_ROUNDS} manches.
          </p>

          <div className="grid grid-cols-2 gap-4 max-w-md mx-auto mb-8">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4">
              <div className="text-xs text-[#64748B] mb-1">Précision</div>
              <div className="text-2xl font-bold text-[#0F172A] tabular-nums">
                {correctCount} / {TOTAL_ROUNDS}
              </div>
            </div>
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4">
              <div className="text-xs text-[#92400E] mb-1">Étoiles gagnées</div>
              <div className="text-2xl font-bold text-[#D97706] tabular-nums flex items-center justify-center gap-1.5">
                <Star className="w-5 h-5 fill-[#F59E0B] text-[#D97706]" />
                +{earnedStarsInRun}
              </div>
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
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Compact Game HUD */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-4 border-b border-[#E2E8F0]">
        <button
          onClick={() => {
            if (timerRef.current) window.clearTimeout(timerRef.current);
            setPhase('INTRO');
          }}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Quitter
        </button>

        <div className="flex items-center gap-4 text-sm font-medium text-[#334155] tabular-nums">
          <span>
            Manche {roundIdx + 1} / {TOTAL_ROUNDS}
          </span>
          <span aria-hidden="true">·</span>
          <span>Série : {streak}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-[#D97706] font-semibold">
            <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706]" />
            +{earnedStarsInRun}
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden mb-8">
        <div
          className="h-full bg-[#0284C7] transition-transform duration-200 origin-left"
          style={{
            transform: `scaleX(${(roundIdx + (roundStatus === 'correct' ? 1 : 0)) / TOTAL_ROUNDS})`,
          }}
        />
      </div>

      {currentQuestion && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-10">
          {/* Prompt Zone */}
          <div className="text-center max-w-xl mx-auto mb-8">
            <p className="text-sm font-medium text-[#64748B] mb-2">
              Trouve la lettre arabe correspondante
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold text-[#0F172A] mb-2">
              « {currentQuestion.target.nameFr} »
            </h2>
            <p className="text-base text-[#475569] mb-5">
              Son phonétique : <strong className="text-[#0369A1]">[{currentQuestion.target.phonetic}]</strong>
              <span aria-hidden="true"> · </span>
              Comme dans {currentQuestion.target.exampleTranslit} ({currentQuestion.target.exampleFr})
            </p>

            <button
              onClick={() =>
                speakArabicText(currentQuestion.target.vowels.fatha, progress.soundEnabled)
              }
              className="inline-flex items-center gap-2.5 px-5 py-3 bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              <Volume2 className="w-5 h-5 text-[#0284C7]" />
              Écouter le son
            </button>
          </div>

          {/* 4 Large Letter Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto mb-6">
            {currentQuestion.options.map((opt) => {
              const isSelected = selectedId === opt.id;
              const isTarget = opt.id === currentQuestion.target.id;
              const showCorrect = roundStatus === 'correct' && isTarget;
              const showWrong = roundStatus === 'wrong' && isSelected && !isTarget;

              return (
                <button
                  key={opt.id}
                  onClick={() => handleOptionClick(opt)}
                  disabled={roundStatus === 'correct'}
                  className={`relative min-h-[136px] rounded-2xl border-2 flex flex-col items-center justify-center p-4 transition-transform duration-150 active:scale-95 ${
                    showCorrect
                      ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                      : showWrong
                      ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
                  }`}
                >
                  <span className="font-arabic text-6xl sm:text-7xl leading-none mb-2" dir="rtl">
                    {opt.letter}
                  </span>
                  {showCorrect && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#059669] mt-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Exact !
                    </span>
                  )}
                  {showWrong && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626] mt-1">
                      <XCircle className="w-4 h-4" />
                      {opt.nameFr}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Explicit Non-Hue Feedback Banner */}
          <div className="min-h-[56px] flex items-center justify-center">
            {roundStatus === 'correct' && (
              <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-sm font-semibold">
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                <span>
                  Bravo ! C’est bien la lettre {currentQuestion.target.nameFr} ({currentQuestion.target.letter}).
                </span>
              </div>
            )}
            {roundStatus === 'wrong' && (
              <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm font-medium">
                <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
                <span>Indice : {currentQuestion.target.tipFr}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
