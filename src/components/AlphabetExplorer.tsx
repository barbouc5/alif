import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  PenTool,
  Star,
  Volume2,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { speakArabicText } from '../utils/soundEngine';
import { StoryIllustration } from './StoryIllustration';

interface AlphabetExplorerProps {
  onPracticeTrace: (letterId: string) => void;
  onPlayChapter?: (chapterNumber: number) => void;
}

type ChapterStatusFilter = 'all' | 'todo' | 'done';

export const AlphabetExplorer: React.FC<AlphabetExplorerProps> = ({
  onPracticeTrace,
  onPlayChapter,
}) => {
  const { progress, markLetterMastered } = useProgress();
  const [statusFilter, setStatusFilter] = useState<ChapterStatusFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(ARABIC_LETTERS[0].id);

  const visibleLetters = useMemo(() => {
    if (statusFilter === 'todo') {
      return ARABIC_LETTERS.filter((l) => !progress.masteredLetterIds.includes(l.id));
    }
    if (statusFilter === 'done') {
      return ARABIC_LETTERS.filter((l) => progress.masteredLetterIds.includes(l.id));
    }
    return ARABIC_LETTERS;
  }, [statusFilter, progress.masteredLetterIds]);

  const selectedLetter: ArabicLetter =
    ARABIC_LETTERS.find((l) => l.id === selectedId) || visibleLetters[0] || ARABIC_LETTERS[0];

  const isMastered = progress.masteredLetterIds.includes(selectedLetter.id);

  const handleSelectLetter = (item: ArabicLetter) => {
    setSelectedId(item.id);
    speakArabicText(item.arabicName, {
      enabled: progress.soundEnabled,
      style: 'letter',
    });
  };

  const stepChapter = (delta: number) => {
    const idx = ARABIC_LETTERS.findIndex((l) => l.id === selectedLetter.id);
    const nextIdx = (idx + delta + ARABIC_LETTERS.length) % ARABIC_LETTERS.length;
    handleSelectLetter(ARABIC_LETTERS[nextIdx]);
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-sm font-medium text-[#0284C7] mb-1">
            Abécédaire en 28 chapitres · {progress.masteredLetterIds.length} / 28 chapitres validés
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
            Un chapitre pour chaque lettre arabe
          </h1>
        </div>

        {/* Interactive Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EEF2F6] rounded-xl">
          {[
            { id: 'all' as const, label: 'Tous (28)' },
            {
              id: 'todo' as const,
              label: `À apprendre (${28 - progress.masteredLetterIds.length})`,
            },
            { id: 'done' as const, label: `Appris (${progress.masteredLetterIds.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Interactive Chapter Card */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-7">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div>
              <p className="text-xs font-medium text-[#64748B] mb-1">
                Chapitre {selectedLetter.chapter} sur 28 · Son [{selectedLetter.phonetic}]
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
                {selectedLetter.nameFr}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => stepChapter(-1)}
                aria-label="Chapitre précédent"
                className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#EEF2F6] text-[#0F172A] transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => stepChapter(1)}
                aria-label="Chapitre suivant"
                className="p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#EEF2F6] text-[#0F172A] transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() =>
                  speakArabicText(selectedLetter.arabicName, {
                    enabled: progress.soundEnabled,
                    style: 'letter',
                  })
                }
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4" />
                Écouter
              </button>
            </div>
          </div>

          {/* Big Focal Glyph + Example */}
          <div className="grid grid-cols-2 gap-4 mb-5">
            <button
              onClick={() =>
                speakArabicText(selectedLetter.arabicName, {
                  enabled: progress.soundEnabled,
                  style: 'letter',
                })
              }
              className="bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl p-6 flex flex-col items-center justify-center transition-colors"
            >
              <span className="font-arabic text-7xl text-[#0F172A] leading-none mb-2" dir="rtl">
                {selectedLetter.letter}
              </span>
              <span className="text-xs text-[#64748B]">Touche pour écouter</span>
            </button>

            <button
              onClick={() =>
                speakArabicText(selectedLetter.exampleWord, {
                  enabled: progress.soundEnabled,
                  style: 'word',
                })
              }
              className="bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl p-4 flex flex-col items-center justify-center text-center transition-colors"
            >
              <StoryIllustration id={selectedLetter.illustrationId} className="w-12 h-12 mb-2" />
              <span className="font-arabic text-2xl font-bold text-[#0369A1]" dir="rtl">
                {selectedLetter.exampleWord}
              </span>
              <span className="text-xs font-medium text-[#334155]">
                {selectedLetter.exampleTranslit} · {selectedLetter.exampleFr}
              </span>
            </button>
          </div>

          <p className="text-sm text-[#475569] leading-relaxed mb-5">
            {selectedLetter.tipFr}
          </p>

          {/* Clickable Vowels (Harakat) */}
          <div className="mb-5">
            <h3 className="text-xs font-semibold text-[#64748B] mb-2.5">
              Voyelles du chapitre (clique pour entendre)
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Fatha (a)', glyph: selectedLetter.vowels.fatha },
                { label: 'Kasra (i)', glyph: selectedLetter.vowels.kasra },
                { label: 'Damma (ou)', glyph: selectedLetter.vowels.damma },
              ].map((v) => (
                <button
                  key={v.label}
                  onClick={() =>
                    speakArabicText(v.glyph, {
                      enabled: progress.soundEnabled,
                      style: 'vowel',
                    })
                  }
                  className="py-3 px-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] text-center transition-colors"
                >
                  <span className="block font-arabic text-3xl text-[#0F172A] leading-tight" dir="rtl">
                    {v.glyph}
                  </span>
                  <span className="block text-xs text-[#64748B] mt-1">{v.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Positional Forms */}
          <div className="mb-6">
            <h3 className="text-xs font-semibold text-[#64748B] mb-2.5">
              Formes dans un mot
            </h3>
            <div className="grid grid-cols-3 gap-2.5 text-center">
              {[
                { label: 'Début', glyph: selectedLetter.forms.initial },
                { label: 'Milieu', glyph: selectedLetter.forms.medial },
                { label: 'Fin', glyph: selectedLetter.forms.final },
              ].map((f) => (
                <div
                  key={f.label}
                  className="py-2.5 px-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                >
                  <span className="block font-arabic text-2xl text-[#0F172A]" dir="rtl">
                    {f.glyph}
                  </span>
                  <span className="block text-xs text-[#64748B] mt-0.5">{f.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Chapter Actions */}
          <div className="space-y-2.5 pt-4 border-t border-[#E2E8F0]">
            {onPlayChapter && (
              <button
                onClick={() => onPlayChapter(selectedLetter.chapter)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Gamepad2 className="w-4 h-4" />
                Jouer le défi du Chapitre {selectedLetter.chapter}
              </button>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => onPracticeTrace(selectedLetter.id)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <PenTool className="w-4 h-4 text-[#0284C7]" />
                Tracer
              </button>

              <button
                onClick={() => markLetterMastered(selectedLetter.id)}
                disabled={isMastered}
                className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                  isMastered
                    ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] cursor-default'
                    : 'bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
                }`}
              >
                {isMastered ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#059669]" />
                    Validé
                  </>
                ) : (
                  <>
                    <Star className="w-4 h-4 text-[#D97706]" />
                    Valider (+2 ★)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Right 28-Chapter Grid (RTL natural Arabic reading order) */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Les 28 chapitres (de droite à gauche)
            </h3>
            <span className="text-xs text-[#64748B]">
              Vert = chapitre maîtrisé
            </span>
          </div>

          {visibleLetters.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#64748B]">
              {statusFilter === 'todo'
                ? 'Bravo ! Tous les 28 chapitres ont été maîtrisés !'
                : 'Aucun chapitre validé pour le moment. Touche une lettre pour commencer !'}
            </div>
          ) : (
            <div
              dir="rtl"
              className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-2.5 sm:gap-3"
            >
              {visibleLetters.map((item) => {
                const active = item.id === selectedLetter.id;
                const mastered = progress.masteredLetterIds.includes(item.id);

                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectLetter(item)}
                    className={`min-h-[96px] rounded-xl border-2 p-2 flex flex-col items-center justify-between transition-transform duration-150 active:scale-95 ${
                      active
                        ? 'bg-[#0284C7] border-[#0369A1] text-white'
                        : mastered
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] hover:border-[#059669]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A] hover:border-[#0284C7] hover:bg-white'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-semibold tabular-nums ${
                        active ? 'text-white/90' : 'text-[#64748B]'
                      }`}
                    >
                      Ch. {item.chapter}
                    </span>
                    <span className="font-arabic text-3xl leading-none my-0.5">
                      {item.letter}
                    </span>
                    <span
                      className={`text-xs font-medium truncate max-w-full ${
                        active ? 'text-white/95' : 'text-[#475569]'
                      }`}
                    >
                      {item.nameFr}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
