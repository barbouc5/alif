import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  LayoutGrid,
  PenTool,
  Star,
  Volume2,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import {
  preloadArabicSpeech,
  speakArabicText,
  speakFrenchAudio,
  stopSpeech,
} from '../utils/soundEngine';
import { StoryIllustration } from './StoryIllustration';
import { ActivityStage } from './ui/ActivityStage';
import { EdgePullHandle } from './ui/EdgePullHandle';
import { LetterPickerGrid } from './ui/LetterPickerGrid';
import { SlidingPanel } from './ui/SlidingPanel';

interface AlphabetExplorerProps {
  onPracticeTrace: (letterId: string) => void;
  onPlayChapter?: (chapterNumber: number) => void;
}

export const AlphabetExplorer: React.FC<AlphabetExplorerProps> = ({
  onPracticeTrace,
  onPlayChapter,
}) => {
  const { progress, markLetterMastered } = useProgress();
  const [selectedId, setSelectedId] = useState<string>(ARABIC_LETTERS[0].id);
  const [isChaptersOpen, setIsChaptersOpen] = useState(false);

  const selectedLetter: ArabicLetter =
    ARABIC_LETTERS.find((l) => l.id === selectedId) || ARABIC_LETTERS[0];
  const isMastered = progress.masteredLetterIds.includes(selectedLetter.id);

  useEffect(() => {
    void preloadArabicSpeech(selectedLetter.arabicName, 'letter');
  }, [selectedLetter.arabicName]);

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  const handleSelectLetter = (item: ArabicLetter, closeAfterSelect = false) => {
    setSelectedId(item.id);
    if (closeAfterSelect) {
      setIsChaptersOpen(false);
    }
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
    <ActivityStage
      title={`${selectedLetter.nameFr} · ${selectedLetter.letter}`}
      subtitle={`Chapitre ${selectedLetter.chapter}/28 · Son [${selectedLetter.phonetic}] · ${progress.masteredLetterIds.length}/28 acquis`}
      actions={
        <>
          <button
            type="button"
            onClick={() => stepChapter(-1)}
            aria-label="Chapitre précédent"
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">Précédent</span>
          </button>

          <button
            type="button"
            onClick={() => stepChapter(1)}
            aria-label="Chapitre suivant"
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1 transition-colors"
          >
            <span className="hidden lg:inline">Suivant</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() =>
              speakArabicText(selectedLetter.arabicName, {
                enabled: progress.soundEnabled,
                style: 'letter',
              })
            }
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Volume2 className="w-4 h-4 shrink-0" />
            <span>Écouter</span>
          </button>

          <button
            type="button"
            onClick={() => setIsChaptersOpen(true)}
            aria-expanded={isChaptersOpen}
            className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <LayoutGrid className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span className="hidden sm:inline">28 lettres</span>
            <span className="font-arabic text-base leading-none text-[#B45309]" dir="rtl">
              {selectedLetter.letter}
            </span>
          </button>
        </>
      }
    >
      {/* Maximized Central Chapter Stage */}
      <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-3 sm:p-5 overflow-y-auto md:overflow-hidden flex flex-col justify-between gap-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-5 items-stretch flex-1 min-h-0">
          {/* Left Zone: Big Letter + Example Word + Tip */}
          <div className="md:col-span-5 flex flex-col justify-between gap-2.5 sm:gap-3">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 flex-1">
              <button
                type="button"
                onClick={() =>
                  speakArabicText(selectedLetter.arabicName, {
                    enabled: progress.soundEnabled,
                    style: 'letter',
                  })
                }
                className="min-h-[120px] bg-[#E0F2FE]/45 border-2 border-[#BAE6FD] hover:border-[#0284C7] rounded-2xl p-3 flex flex-col items-center justify-center transition-colors active:scale-[0.98]"
              >
                <span
                  className="font-arabic text-6xl sm:text-7xl text-[#0F172A] leading-none mb-1.5"
                  dir="rtl"
                >
                  {selectedLetter.letter}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0369A1]">
                  <Volume2 className="w-3.5 h-3.5" />
                  Écouter
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  speakArabicText(selectedLetter.exampleWord, {
                    enabled: progress.soundEnabled,
                    style: 'word',
                  })
                }
                className="min-h-[120px] bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl p-3 flex flex-col items-center justify-center text-center transition-colors active:scale-[0.98]"
              >
                <StoryIllustration
                  id={selectedLetter.illustrationId}
                  className="w-10 h-10 sm:w-12 sm:h-12 mb-1"
                />
                <span
                  className="font-arabic text-2xl font-bold text-[#0369A1]"
                  dir="rtl"
                >
                  {selectedLetter.exampleWord}
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-[#334155] truncate max-w-full">
                  {selectedLetter.exampleFr}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                speakFrenchAudio('inst_alphabet_explorer', {
                  enabled: progress.soundEnabled,
                })
              }
              className="text-left text-xs sm:text-sm text-[#475569] leading-snug bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 transition-colors"
            >
              <span>{selectedLetter.tipFr}</span>
              <Volume2 className="w-4 h-4 text-[#0284C7] shrink-0" aria-hidden="true" />
            </button>
          </div>

          {/* Right Zone: Vowels + Forms + Direct Actions */}
          <div className="md:col-span-7 flex flex-col justify-between gap-2.5 sm:gap-3">
            <div>
              <p className="text-xs font-bold text-[#64748B] mb-1.5">
                Voyelles (touche pour écouter)
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'a · Fatha', glyph: selectedLetter.vowels.fatha },
                  { label: 'i · Kasra', glyph: selectedLetter.vowels.kasra },
                  { label: 'ou · Damma', glyph: selectedLetter.vowels.damma },
                ].map((v) => (
                  <button
                    key={v.label}
                    type="button"
                    onClick={() =>
                      speakArabicText(v.glyph, {
                        enabled: progress.soundEnabled,
                        style: 'vowel',
                      })
                    }
                    className="min-h-[68px] sm:min-h-[76px] py-2 px-2 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] text-center transition-colors active:scale-[0.98]"
                  >
                    <span
                      className="block font-arabic text-3xl text-[#0F172A] leading-tight"
                      dir="rtl"
                    >
                      {v.glyph}
                    </span>
                    <span className="block text-[11px] text-[#0369A1] font-semibold mt-0.5">
                      {v.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-bold text-[#64748B] mb-1.5">Formes dans un mot</p>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { label: 'Début', glyph: selectedLetter.forms.initial },
                  { label: 'Milieu', glyph: selectedLetter.forms.medial },
                  { label: 'Fin', glyph: selectedLetter.forms.final },
                ].map((f) => (
                  <div
                    key={f.label}
                    className="py-2 px-2 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]"
                  >
                    <span
                      className="block font-arabic text-2xl text-[#0F172A]"
                      dir="rtl"
                    >
                      {f.glyph}
                    </span>
                    <span className="block text-[11px] text-[#64748B] font-semibold">
                      {f.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Child-Friendly Color-Coded Action Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#E2E8F0]">
              {onPlayChapter && (
                <button
                  type="button"
                  onClick={() => onPlayChapter(selectedLetter.chapter)}
                  className="min-h-[48px] px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Gamepad2 className="w-4 h-4 shrink-0" />
                  <span>Jouer ({selectedLetter.chapter})</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onPracticeTrace(selectedLetter.id)}
                className="min-h-[48px] px-3 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <PenTool className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span>Tracer</span>
              </button>

              <button
                type="button"
                onClick={() => markLetterMastered(selectedLetter.id)}
                disabled={isMastered}
                className={`min-h-[48px] px-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  isMastered
                    ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] cursor-default'
                    : 'bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
                }`}
              >
                {isMastered ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                    <span>Acquise</span>
                  </>
                ) : (
                  <>
                    <Star className="w-4 h-4 text-[#D97706] shrink-0" />
                    <span>Valider (+2 ★)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      <EdgePullHandle
        isVisible={!isChaptersOpen}
        onOpen={() => setIsChaptersOpen(true)}
        label="28 lettres"
        badgeGlyph={selectedLetter.letter}
        ariaLabel="Ouvrir les 28 chapitres"
      />

      <SlidingPanel
        isOpen={isChaptersOpen}
        onClose={() => setIsChaptersOpen(false)}
        title="Les 28 chapitres"
        subtitle="De droite à gauche · Touche une lettre"
        placement="bottom-md-right"
        widthClass="md:w-[420px]"
      >
        <LetterPickerGrid
          selectedId={selectedLetter.id}
          completedIds={progress.masteredLetterIds}
          showFilterTabs
          onSelect={(letter) => handleSelectLetter(letter, true)}
        />
      </SlidingPanel>
    </ActivityStage>
  );
};
