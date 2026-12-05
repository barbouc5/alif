import React, { useMemo, useState } from 'react';
import { CheckCircle2, PenTool, Star, Volume2 } from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter, CHAPTERS } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { playSoundEffect, speakArabicText } from '../utils/soundEngine';
import { StoryIllustration } from './StoryIllustration';

interface AlphabetExplorerProps {
  onPracticeTrace: (letterId: string) => void;
}

export const AlphabetExplorer: React.FC<AlphabetExplorerProps> = ({ onPracticeTrace }) => {
  const { progress, markLetterMastered } = useProgress();
  const [chapterFilter, setChapterFilter] = useState<number | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>(ARABIC_LETTERS[0].id);

  const visibleLetters = useMemo(() => {
    if (chapterFilter === 'all') return ARABIC_LETTERS;
    return ARABIC_LETTERS.filter((l) => l.chapter === chapterFilter);
  }, [chapterFilter]);

  const selectedLetter: ArabicLetter =
    ARABIC_LETTERS.find((l) => l.id === selectedId) || visibleLetters[0] || ARABIC_LETTERS[0];

  const isMastered = progress.masteredLetterIds.includes(selectedLetter.id);

  const handleSelectLetter = (item: ArabicLetter) => {
    setSelectedId(item.id);
    playSoundEffect('pop', progress.soundEnabled);
    speakArabicText(item.vowels.fatha, progress.soundEnabled);
  };

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-sm font-medium text-[#0284C7] mb-1">
            Abécédaire sonore · {progress.masteredLetterIds.length} / 28 lettres apprises
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
            Les 28 lettres de l’alphabet arabe
          </h1>
        </div>

        {/* Interactive Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EEF2F6] rounded-xl">
          <button
            onClick={() => setChapterFilter('all')}
            className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              chapterFilter === 'all'
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-[#475569] hover:text-[#0F172A]'
            }`}
          >
            Toutes (28)
          </button>
          {CHAPTERS.map((ch) => (
            <button
              key={ch.id}
              onClick={() => {
                setChapterFilter(ch.id);
                const first = ARABIC_LETTERS.find((l) => l.chapter === ch.id);
                if (first) setSelectedId(first.id);
              }}
              className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                chapterFilter === ch.id
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Chap. {ch.id}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Interactive Detail Card */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-medium text-[#64748B] mb-1">
                Lettre n°{selectedLetter.order} · Son [{selectedLetter.phonetic}]
              </p>
              <h2 className="text-3xl font-bold text-[#0F172A]">{selectedLetter.nameFr}</h2>
            </div>
            <button
              onClick={() => speakArabicText(selectedLetter.vowels.fatha, progress.soundEnabled)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" />
              Écouter
            </button>
          </div>

          {/* Big Focal Glyph + Example */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            <button
              onClick={() => speakArabicText(selectedLetter.vowels.fatha, progress.soundEnabled)}
              className="bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl p-6 flex flex-col items-center justify-center transition-colors"
            >
              <span className="font-arabic text-7xl text-[#0F172A] leading-none mb-2" dir="rtl">
                {selectedLetter.letter}
              </span>
              <span className="text-xs text-[#64748B]">Touche pour écouter</span>
            </button>

            <button
              onClick={() => speakArabicText(selectedLetter.exampleWord, progress.soundEnabled)}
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

          <p className="text-sm text-[#475569] leading-relaxed mb-6">
            {selectedLetter.tipFr}
          </p>

          {/* Clickable Vowels (Harakat) */}
          <div className="mb-6">
            <h3 className="text-xs font-semibold text-[#64748B] mb-2.5">
              Voyelles courtes (clique pour entendre)
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: 'Fatha (a)', glyph: selectedLetter.vowels.fatha },
                { label: 'Kasra (i)', glyph: selectedLetter.vowels.kasra },
                { label: 'Damma (ou)', glyph: selectedLetter.vowels.damma },
              ].map((v) => (
                <button
                  key={v.label}
                  onClick={() => speakArabicText(v.glyph, progress.soundEnabled)}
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

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              onClick={() => onPracticeTrace(selectedLetter.id)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <PenTool className="w-4 h-4 text-[#0284C7]" />
              Tracer sur l’ardoise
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
                  Lettre apprise
                </>
              ) : (
                <>
                  <Star className="w-4 h-4 text-[#D97706]" />
                  Je connais (+2 ★)
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Grid of Arabic Letters (RTL natural reading flow) */}
        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Grille des lettres (lecture de droite à gauche)
            </h3>
            <span className="text-xs text-[#64748B]">
              Vert = lettre déjà apprise
            </span>
          </div>

          <div
            dir="rtl"
            className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-7 gap-2.5 sm:gap-3"
          >
            {visibleLetters.map((item) => {
              const active = item.id === selectedLetter.id;
              const mastered = progress.masteredLetterIds.includes(item.id);

              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectLetter(item)}
                  className={`min-h-[82px] rounded-xl border-2 p-2 flex flex-col items-center justify-center transition-transform duration-150 active:scale-95 ${
                    active
                      ? 'bg-[#0284C7] border-[#0369A1] text-white'
                      : mastered
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] hover:border-[#059669]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A] hover:border-[#0284C7] hover:bg-white'
                  }`}
                >
                  <span className="font-arabic text-3xl leading-none mb-1.5">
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
        </div>
      </div>
    </section>
  );
};
