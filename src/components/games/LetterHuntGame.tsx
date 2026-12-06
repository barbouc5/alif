import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Star, Volume2, XCircle } from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter, CHAPTERS } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { playSoundEffect, playVoiceCue, speakArabicText, stopAllAudioPlayback } from '../../utils/soundEngine';
import { SafeImage } from '../SafeImage';
import { StoryIllustration } from '../StoryIllustration';

type GamePhase = 'INTRO' | 'PLAYING' | 'ROUND_SUMMARY';

interface OptionTile {
  id: string;
  displayGlyph: string;
  nameFr: string;
  isCorrect: boolean;
}

interface RoundQuestion {
  target: ArabicLetter;
  promptHeading: string;
  promptDetail: string;
  spokenText: string;
  speechStyle: 'letter' | 'vowel' | 'word';
  options: OptionTile[];
}

interface LetterHuntGameProps {
  initialChapter?: number | 'all';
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
  // Single-chapter dedicated mastery mode (8 varied rounds on the chosen letter!)
  if (chapterFilter !== 'all') {
    const target =
      ARABIC_LETTERS.find((l) => l.chapter === chapterFilter) || ARABIC_LETTERS[0];
    const distractors = shuffleArray(ARABIC_LETTERS.filter((l) => l.id !== target.id));

    const pick3 = (offset: number) => [
      distractors[offset % distractors.length],
      distractors[(offset + 1) % distractors.length],
      distractors[(offset + 2) % distractors.length],
    ];

    const stages: Array<{
      heading: string;
      detail: string;
      spoken: string;
      speechStyle: 'letter' | 'vowel' | 'word';
      getGlyph: (l: ArabicLetter) => string;
    }> = [
      {
        heading: `Trouve la lettre « ${target.nameFr} »`,
        detail: `Forme isolée · Son [${target.phonetic}]`,
        spoken: target.arabicName,
        speechStyle: 'letter',
        getGlyph: (l) => l.letter,
      },
      {
        heading: `« ${target.nameFr} » avec Fatha`,
        detail: 'Voyelle courte [a] placée au-dessus',
        spoken: target.vowels.fatha,
        speechStyle: 'vowel',
        getGlyph: (l) => l.vowels.fatha,
      },
      {
        heading: `« ${target.nameFr} » avec Kasra`,
        detail: 'Voyelle courte [i] placée en dessous',
        spoken: target.vowels.kasra,
        speechStyle: 'vowel',
        getGlyph: (l) => l.vowels.kasra,
      },
      {
        heading: `« ${target.nameFr} » avec Damma`,
        detail: 'Voyelle courte [ou] en petite boucle',
        spoken: target.vowels.damma,
        speechStyle: 'vowel',
        getGlyph: (l) => l.vowels.damma,
      },
      {
        heading: `« ${target.nameFr} » au début d’un mot`,
        detail: 'Forme initiale prête à s’attacher à gauche',
        spoken: target.arabicName,
        speechStyle: 'letter',
        getGlyph: (l) => l.forms.initial,
      },
      {
        heading: `« ${target.nameFr} » au milieu d’un mot`,
        detail: 'Forme médiane attachée des deux côtés',
        spoken: target.arabicName,
        speechStyle: 'letter',
        getGlyph: (l) => l.forms.medial,
      },
      {
        heading: `« ${target.nameFr} » à la fin d’un mot`,
        detail: 'Forme finale qui ferme le mot',
        spoken: target.arabicName,
        speechStyle: 'letter',
        getGlyph: (l) => l.forms.final,
      },
      {
        heading: `Le mot du chapitre : ${target.exampleFr}`,
        detail: `Prononciation : ${target.exampleTranslit}`,
        spoken: target.exampleWord,
        speechStyle: 'word',
        getGlyph: (l) => l.exampleWord,
      },
    ];

    return stages.map((stage, idx) => {
      const others = pick3(idx * 3);
      const options: OptionTile[] = shuffleArray([
        {
          id: `${target.id}_${idx}`,
          displayGlyph: stage.getGlyph(target),
          nameFr: idx === 7 ? target.exampleFr : target.nameFr,
          isCorrect: true,
        },
        ...others.map((o) => ({
          id: `${o.id}_${idx}`,
          displayGlyph: stage.getGlyph(o),
          nameFr: idx === 7 ? o.exampleFr : o.nameFr,
          isCorrect: false,
        })),
      ]);

      return {
        target,
        promptHeading: stage.heading,
        promptDetail: stage.detail,
        spokenText: stage.spoken,
        speechStyle: stage.speechStyle,
        options,
      };
    });
  }

  // All 28 chapters mixed challenge
  const selectedTargets = shuffleArray(ARABIC_LETTERS).slice(0, TOTAL_ROUNDS);

  return selectedTargets.map((target, idx) => {
    const others = shuffleArray(ARABIC_LETTERS.filter((l) => l.id !== target.id)).slice(0, 3);
    const options: OptionTile[] = shuffleArray([
      {
        id: `${target.id}_${idx}`,
        displayGlyph: target.letter,
        nameFr: target.nameFr,
        isCorrect: true,
      },
      ...others.map((o) => ({
        id: `${o.id}_${idx}`,
        displayGlyph: o.letter,
        nameFr: o.nameFr,
        isCorrect: false,
      })),
    ]);

    return {
      target,
      promptHeading: `« ${target.nameFr} »`,
      promptDetail: `Chapitre ${target.chapter} · Son [${target.phonetic}] · Comme dans ${target.exampleTranslit} (${target.exampleFr})`,
      spokenText: target.arabicName,
      speechStyle: 'letter',
      options,
    };
  });
}

export const LetterHuntGame: React.FC<LetterHuntGameProps> = ({
  initialChapter = 1,
  onBack,
}) => {
  const { progress, awardStars, markLetterMastered, incrementGamesPlayed } = useProgress();
  const [phase, setPhase] = useState<GamePhase>('INTRO');
  const [chapterFilter, setChapterFilter] = useState<number | 'all'>(initialChapter);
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
    setChapterFilter(initialChapter);
  }, [initialChapter]);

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
    if (built[0]) {
      playVoiceCue('cue_find_letter', {
        enabled: progress.soundEnabled,
        onEnd: () =>
          speakArabicText(built[0].spokenText, {
            enabled: progress.soundEnabled,
            style: built[0].speechStyle,
          }),
      });
    } else {
      playSoundEffect('pop', progress.soundEnabled);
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
      playVoiceCue('enc_bravo_2', { enabled: progress.soundEnabled });
      setPhase('ROUND_SUMMARY');
    } else {
      const nextIdx = roundIdx + 1;
      setRoundIdx(nextIdx);
      setSelectedId(null);
      setRoundStatus('idle');
      setHadWrongAttempt(false);
      speakArabicText(questions[nextIdx].spokenText, {
        enabled: progress.soundEnabled,
        style: questions[nextIdx].speechStyle,
      });
    }
  };

  const handleOptionClick = (option: OptionTile) => {
    if (!currentQuestion || roundStatus === 'correct') return;
    setSelectedId(option.id);

    if (option.isCorrect) {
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
    if (chapterFilter === 'all') return 'Tous les 28 chapitres';
    return CHAPTERS.find((c) => c.id === chapterFilter)?.title || `Chapitre ${chapterFilter}`;
  }, [chapterFilter]);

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
              src="/src/assets/images/game_letter_hunt_1796453062443.jpg"
              alt="Blocs en bois et tuiles de lettres arabes"
              className="w-full h-40 sm:h-48 lg:h-full object-cover"
              fallbackLabel="Chasse aux Lettres"
            />
          </div>
          <div className="lg:col-span-7 p-4 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-1">
                Mini-jeu 01 · 28 chapitres progressifs
              </p>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A] mb-2">
                La Chasse aux Lettres
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed mb-4">
                Choisis un chapitre précis pour maîtriser une lettre sous toutes ses formes (voyelles et positions dans le mot), ou lance le grand défi des 28 chapitres !
              </p>

              {/* Mode Switcher */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-[#0F172A]">
                    Sélection : {chapterLabel}
                  </span>
                  <button
                    onClick={() => setChapterFilter('all')}
                    className={`min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                      chapterFilter === 'all'
                        ? 'bg-[#0284C7] text-white border-[#0284C7]'
                        : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:bg-[#EEF2F6]'
                    }`}
                  >
                    Tous les 28 chapitres
                  </button>
                </div>

                {/* Compact 28-Chapter RTL Picker */}
                <div
                  dir="rtl"
                  className="grid grid-cols-7 gap-1.5 p-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                >
                  {CHAPTERS.map((ch) => {
                    const active = chapterFilter === ch.id;
                    const mastered = progress.masteredLetterIds.includes(ch.letterId);
                    return (
                      <button
                        key={ch.id}
                        onClick={() => setChapterFilter(ch.id)}
                        title={ch.title}
                        className={`h-10 sm:h-11 rounded-lg border flex flex-col items-center justify-center transition-colors ${
                          active
                            ? 'bg-[#0284C7] text-white border-[#0369A1]'
                            : mastered
                            ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] hover:border-[#059669]'
                            : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#0284C7]'
                        }`}
                      >
                        <span className="text-[9px] sm:text-[10px] leading-none opacity-75 tabular-nums">
                          {ch.id}
                        </span>
                        <span className="font-arabic text-base sm:text-lg leading-tight">{ch.letter}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E2E8F0]">
              <div className="text-xs sm:text-sm text-[#64748B]">
                8 manches · Jusqu’à 19 étoiles par partie
              </div>
              <button
                onClick={startGame}
                className="min-h-[44px] px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                Commencer le chapitre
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
            Tu as identifié {correctCount} réponses du premier coup sur {TOTAL_ROUNDS} manches.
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
            {typeof chapterFilter === 'number' && chapterFilter < 28 && (
              <button
                onClick={() => {
                  const next = chapterFilter + 1;
                  setChapterFilter(next);
                  const built = buildQuestions(next);
                  setQuestions(built);
                  setRoundIdx(0);
                  setCorrectCount(0);
                  setStreak(0);
                  setSelectedId(null);
                  setRoundStatus('idle');
                  setHadWrongAttempt(false);
                  setEarnedStarsInRun(0);
                  setPhase('PLAYING');
                  if (built[0]) {
                    speakArabicText(built[0].spokenText, {
                      enabled: progress.soundEnabled,
                      style: built[0].speechStyle,
                    });
                  }
                }}
                className="px-6 py-3 bg-[#059669] hover:bg-[#047857] text-white font-semibold rounded-xl transition-colors whitespace-nowrap"
              >
                Chapitre suivant ({chapterFilter + 1})
              </button>
            )}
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
      {/* Compact Game HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 sm:mb-4 pb-3 border-b border-[#E2E8F0]">
        <button
          onClick={() => {
            if (timerRef.current) window.clearTimeout(timerRef.current);
            stopAllAudioPlayback();
            setPhase('INTRO');
          }}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] py-2 px-3 rounded-lg hover:bg-[#EEF2F6] transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Quitter
        </button>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm font-medium text-[#334155] tabular-nums">
          <span>{chapterLabel}</span>
          <span aria-hidden="true">·</span>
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
      <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden mb-4 sm:mb-6">
        <div
          className="h-full bg-[#0284C7] transition-transform duration-200 origin-left"
          style={{
            transform: `scaleX(${(roundIdx + (roundStatus === 'correct' ? 1 : 0)) / TOTAL_ROUNDS})`,
          }}
        />
      </div>

      {currentQuestion && (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-7">
          {/* Prompt Zone */}
          <div className="text-center max-w-xl mx-auto mb-5 sm:mb-6">
            <p className="text-xs sm:text-sm font-medium text-[#64748B] mb-1">
              {chapterFilter === 'all'
                ? 'Trouve la lettre arabe correspondante'
                : `Chapitre ${currentQuestion.target.chapter} · Maîtrise de la lettre`}
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A] mb-1.5">
              {currentQuestion.promptHeading}
            </h2>
            <p className="text-xs sm:text-sm text-[#475569] mb-3.5">{currentQuestion.promptDetail}</p>

            <button
              onClick={() =>
                speakArabicText(currentQuestion.spokenText, {
                  enabled: progress.soundEnabled,
                  style: currentQuestion.speechStyle,
                })
              }
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold rounded-xl transition-colors whitespace-nowrap"
            >
              <Volume2 className="w-5 h-5 text-[#0284C7]" />
              Écouter le son
            </button>
          </div>

          {/* 4 Large Letter Tiles */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 max-w-3xl mx-auto mb-4">
            {currentQuestion.options.map((opt) => {
              const isSelected = selectedId === opt.id;
              const showCorrect = roundStatus === 'correct' && opt.isCorrect;
              const showWrong = roundStatus === 'wrong' && isSelected && !opt.isCorrect;
              const isWord = opt.displayGlyph.length > 3;

              return (
                <button
                  key={opt.id}
                  onClick={() => handleOptionClick(opt)}
                  disabled={roundStatus === 'correct'}
                  className={`relative min-h-[104px] sm:min-h-[124px] rounded-2xl border-2 flex flex-col items-center justify-center p-3 transition-transform duration-150 active:scale-95 ${
                    showCorrect
                      ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                      : showWrong
                      ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
                  }`}
                >
                  <span
                    className={`font-arabic leading-none mb-1.5 ${
                      isWord ? 'text-2xl sm:text-3xl' : 'text-4xl sm:text-5xl'
                    }`}
                    dir="rtl"
                  >
                    {opt.displayGlyph}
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
          <div className="min-h-[48px] flex items-center justify-center">
            {roundStatus === 'correct' && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-semibold">
                <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                <span>
                  Bravo ! C’est bien la lettre {currentQuestion.target.nameFr} ({currentQuestion.target.letter}).
                </span>
              </div>
            )}
            {roundStatus === 'wrong' && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs sm:text-sm font-medium">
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
