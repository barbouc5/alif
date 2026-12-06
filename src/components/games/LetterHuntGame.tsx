import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Star,
  Volume2,
  XCircle,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter, CHAPTERS } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import {
  playSoundEffect,
  speakArabicText,
  speakFrenchAudio,
  speakFrenchRetry,
  stopSpeech,
} from '../../utils/soundEngine';
import { StoryIllustration } from '../StoryIllustration';
import { ActivityStage } from '../ui/ActivityStage';
import { SlidingPanel } from '../ui/SlidingPanel';
import { EdgePullHandle } from '../ui/EdgePullHandle';

type GamePhase = 'PLAYING' | 'ROUND_SUMMARY';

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
        heading: `Trouve « ${target.nameFr} »`,
        detail: `Forme isolée · Son [${target.phonetic}]`,
        spoken: target.arabicName,
        speechStyle: 'letter',
        getGlyph: (l) => l.letter,
      },
      {
        heading: `« ${target.nameFr} » + Fatha`,
        detail: 'Voyelle courte [a] au-dessus',
        spoken: target.vowels.fatha,
        speechStyle: 'vowel',
        getGlyph: (l) => l.vowels.fatha,
      },
      {
        heading: `« ${target.nameFr} » + Kasra`,
        detail: 'Voyelle courte [i] en dessous',
        spoken: target.vowels.kasra,
        speechStyle: 'vowel',
        getGlyph: (l) => l.vowels.kasra,
      },
      {
        heading: `« ${target.nameFr} » + Damma`,
        detail: 'Voyelle courte [ou] en boucle',
        spoken: target.vowels.damma,
        speechStyle: 'vowel',
        getGlyph: (l) => l.vowels.damma,
      },
      {
        heading: `« ${target.nameFr} » au début`,
        detail: 'Forme initiale du mot',
        spoken: target.arabicName,
        speechStyle: 'letter',
        getGlyph: (l) => l.forms.initial,
      },
      {
        heading: `« ${target.nameFr} » au milieu`,
        detail: 'Forme médiane du mot',
        spoken: target.arabicName,
        speechStyle: 'letter',
        getGlyph: (l) => l.forms.medial,
      },
      {
        heading: `« ${target.nameFr} » à la fin`,
        detail: 'Forme finale du mot',
        spoken: target.arabicName,
        speechStyle: 'letter',
        getGlyph: (l) => l.forms.final,
      },
      {
        heading: `Mot : ${target.exampleFr}`,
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
      promptDetail: `Son [${target.phonetic}] · ${target.exampleTranslit} (${target.exampleFr})`,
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
  const [chapterFilter, setChapterFilter] = useState<number | 'all'>(initialChapter);
  const [phase, setPhase] = useState<GamePhase>('PLAYING');
  const [questions, setQuestions] = useState<RoundQuestion[]>(() => buildQuestions(initialChapter));
  const [roundIdx, setRoundIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [roundStatus, setRoundStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [hadWrongAttempt, setHadWrongAttempt] = useState(false);
  const [earnedStarsInRun, setEarnedStarsInRun] = useState(0);
  const [isChapterDrawerOpen, setIsChapterDrawerOpen] = useState(false);
  const timerRef = useRef<number | null>(null);

  const launchRoundSet = (targetFilter: number | 'all', speakFirst: boolean) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const built = buildQuestions(targetFilter);
    setChapterFilter(targetFilter);
    setQuestions(built);
    setRoundIdx(0);
    setCorrectCount(0);
    setStreak(0);
    setSelectedId(null);
    setRoundStatus('idle');
    setHadWrongAttempt(false);
    setEarnedStarsInRun(0);
    setPhase('PLAYING');
    if (speakFirst && built[0]) {
      speakArabicText(built[0].spokenText, {
        enabled: progress.soundEnabled,
        style: built[0].speechStyle,
      });
    }
  };

  useEffect(() => {
    launchRoundSet(initialChapter, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialChapter]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      stopSpeech();
    };
  }, []);

  const currentQuestion = questions[roundIdx];

  const advanceRound = (nextCorrectCount: number, nextStars: number) => {
    if (roundIdx + 1 >= TOTAL_ROUNDS) {
      const bonus = nextCorrectCount >= 7 ? 3 : 1;
      const totalAward = nextStars + bonus;
      setEarnedStarsInRun(totalAward);
      awardStars(totalAward, `Chasse aux Lettres terminée (${nextCorrectCount}/${TOTAL_ROUNDS}) !`);
      incrementGamesPlayed();
      playSoundEffect('fanfare', progress.soundEnabled);
      speakFrenchAudio('enc_game_complete', { enabled: progress.soundEnabled });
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
      }, 1100);
    } else {
      playSoundEffect('tryAgain', progress.soundEnabled);
      speakFrenchRetry({ enabled: progress.soundEnabled });
      setRoundStatus('wrong');
      setHadWrongAttempt(true);
      setStreak(0);
    }
  };

  const chapterLabel = useMemo(() => {
    if (chapterFilter === 'all') return '28 chapitres';
    return CHAPTERS.find((c) => c.id === chapterFilter)?.title || `Chapitre ${chapterFilter}`;
  }, [chapterFilter]);

  const activeChapterGlyph =
    chapterFilter === 'all'
      ? 'أ-ي'
      : CHAPTERS.find((c) => c.id === chapterFilter)?.letter || 'أ';

  return (
    <ActivityStage
      title="Chasse aux Lettres"
      subtitle={
        phase === 'PLAYING'
          ? `${chapterLabel} · Manche ${roundIdx + 1}/${TOTAL_ROUNDS}`
          : chapterLabel
      }
      onBack={onBack}
      backLabel="Jeux"
      actions={
        <>
          <span className="min-h-[44px] px-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] inline-flex items-center gap-1 text-xs font-bold text-[#D97706] tabular-nums">
            <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#D97706]" />
            +{earnedStarsInRun}
          </span>

          <button
            type="button"
            onClick={() => setIsChapterDrawerOpen(true)}
            className="min-h-[44px] px-3 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] hover:bg-[#BAE6FD]/60 text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Chapitres</span>
          </button>

          <button
            type="button"
            onClick={() => launchRoundSet(chapterFilter, true)}
            aria-label="Recommencer la partie"
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Rejouer</span>
          </button>
        </>
      }
    >
      {phase === 'ROUND_SUMMARY' ? (
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <div className="w-full max-w-xl bg-white border border-[#E2E8F0] rounded-3xl p-5 sm:p-7 text-center space-y-4 shadow-xs">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#FEF3C7] flex items-center justify-center">
              <StoryIllustration id="star" className="w-12 h-12" />
            </div>

            <div>
              <p className="text-xs font-bold text-[#059669] mb-1">{chapterLabel}</p>
              <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A]">
                Bravo jeune explorateur !
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 max-w-sm mx-auto">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3">
                <div className="text-xs text-[#64748B]">Réussite</div>
                <div className="text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums">
                  {correctCount} / {TOTAL_ROUNDS}
                </div>
              </div>
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3">
                <div className="text-xs text-[#92400E]">Étoiles</div>
                <div className="text-xl sm:text-2xl font-bold text-[#D97706] tabular-nums flex items-center justify-center gap-1">
                  <Star className="w-5 h-5 fill-[#F59E0B] text-[#D97706]" />
                  +{earnedStarsInRun}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => launchRoundSet(chapterFilter, true)}
                className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                Rejouer
              </button>
              {typeof chapterFilter === 'number' && chapterFilter < 28 && (
                <button
                  type="button"
                  onClick={() => launchRoundSet(chapterFilter + 1, true)}
                  className="min-h-[48px] px-5 py-2.5 bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
                >
                  Chapitre {chapterFilter + 1}
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="min-h-[48px] px-5 py-2.5 bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-bold rounded-xl transition-colors whitespace-nowrap"
              >
                Mini-jeux
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col bg-white border border-[#E2E8F0] rounded-3xl p-3 sm:p-5 gap-3">
          {/* Thin Progress Strip */}
          <div className="shrink-0 flex items-center gap-3">
            <div className="flex-1 h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0284C7] transition-transform duration-200 origin-left"
                style={{
                  transform: `scaleX(${(roundIdx + (roundStatus === 'correct' ? 1 : 0)) / TOTAL_ROUNDS})`,
                }}
              />
            </div>
            <span className="text-xs font-bold text-[#475569] tabular-nums whitespace-nowrap">
              Série : {streak}
            </span>
          </div>

          {currentQuestion && (
            <>
              {/* Prompt + Audio CTA */}
              <div className="shrink-0 flex flex-col sm:flex-row items-center justify-between gap-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-4 py-3">
                <div className="text-center sm:text-left min-w-0">
                  <h2 className="text-lg sm:text-2xl font-bold text-[#0F172A] truncate">
                    {currentQuestion.promptHeading}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#475569] truncate">
                    {currentQuestion.promptDetail}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    speakArabicText(currentQuestion.spokenText, {
                      enabled: progress.soundEnabled,
                      style: currentQuestion.speechStyle,
                    })
                  }
                  className="min-h-[48px] px-5 py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold rounded-2xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
                >
                  <Volume2 className="w-5 h-5" />
                  Écouter
                </button>
              </div>

              {/* 4 Oversized Answer Tiles */}
              <div className="flex-1 min-h-0 grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 items-stretch">
                {currentQuestion.options.map((opt) => {
                  const isSelected = selectedId === opt.id;
                  const showCorrect = roundStatus === 'correct' && opt.isCorrect;
                  const showWrong = roundStatus === 'wrong' && isSelected && !opt.isCorrect;
                  const isWord = opt.displayGlyph.length > 3;

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleOptionClick(opt)}
                      disabled={roundStatus === 'correct'}
                      className={`rounded-2xl border-2 flex flex-col items-center justify-center p-3 transition-transform duration-150 active:scale-[0.97] ${
                        showCorrect
                          ? 'bg-[#ECFDF5] border-[#059669] text-[#065F46]'
                          : showWrong
                          ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
                          : 'bg-[#F8FAFC] border-[#CBD5E1] hover:border-[#0284C7] hover:bg-white text-[#0F172A]'
                      }`}
                    >
                      <span
                        className={`font-arabic leading-none mb-1.5 ${
                          isWord ? 'text-3xl sm:text-4xl' : 'text-5xl sm:text-6xl'
                        }`}
                        dir="rtl"
                      >
                        {opt.displayGlyph}
                      </span>
                      {showCorrect && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] mt-1">
                          <CheckCircle2 className="w-4 h-4" />
                          Exact !
                        </span>
                      )}
                      {showWrong && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#DC2626] mt-1">
                          <XCircle className="w-4 h-4" />
                          {opt.nameFr}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Fixed-Height Feedback Strip */}
              <div className="shrink-0 min-h-[44px] flex items-center justify-center">
                {roundStatus === 'correct' ? (
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-bold">
                    <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                    <span>
                      Bravo ! C’est {currentQuestion.target.nameFr} ({currentQuestion.target.letter}).
                    </span>
                  </div>
                ) : roundStatus === 'wrong' ? (
                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs sm:text-sm font-medium">
                    <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" />
                    <span className="truncate">{currentQuestion.target.tipFr}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      speakFrenchAudio('inst_letter_hunt', { enabled: progress.soundEnabled })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0369A1] transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>Touche la bonne tuile arabe</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <EdgePullHandle
        isVisible={!isChapterDrawerOpen}
        onOpen={() => setIsChapterDrawerOpen(true)}
        label="Chapitres"
        badgeGlyph={activeChapterGlyph}
        side="right"
      />

      <SlidingPanel
        isOpen={isChapterDrawerOpen}
        onClose={() => setIsChapterDrawerOpen(false)}
        title="Choisir un chapitre"
        subtitle="Une lettre ou les 28 ensemble"
        placement="bottom-md-right"
        widthClass="md:w-[420px]"
      >
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              launchRoundSet('all', true);
              setIsChapterDrawerOpen(false);
            }}
            className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border-2 text-sm font-bold transition-colors ${
              chapterFilter === 'all'
                ? 'bg-[#0284C7] text-white border-[#0369A1]'
                : 'bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1] hover:bg-[#EEF2F6]'
            }`}
          >
            Tous les 28 chapitres (Défi mélangé)
          </button>

          <div dir="rtl" className="grid grid-cols-4 gap-2">
            {CHAPTERS.map((ch) => {
              const active = chapterFilter === ch.id;
              const mastered = progress.masteredLetterIds.includes(ch.letterId);
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    launchRoundSet(ch.id, true);
                    setIsChapterDrawerOpen(false);
                  }}
                  className={`min-h-[60px] rounded-xl border flex flex-col items-center justify-center p-1.5 transition-colors active:scale-[0.97] ${
                    active
                      ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1]'
                      : mastered
                      ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
                      : 'bg-[#F8FAFC] text-[#0F172A] border-[#CBD5E1] hover:bg-[#EEF2F6]'
                  }`}
                >
                  <span className="font-arabic text-2xl font-bold leading-none mb-0.5">
                    {ch.letter}
                  </span>
                  <span className="text-[10px] font-semibold tabular-nums" dir="ltr">
                    Ch. {ch.id}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </SlidingPanel>
    </ActivityStage>
  );
};
