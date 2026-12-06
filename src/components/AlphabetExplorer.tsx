import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  GripHorizontal,
  GripVertical,
  LayoutGrid,
  PenTool,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { preloadArabicSpeech, speakArabicText } from '../utils/soundEngine';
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
  // Sliding contextual chapters drawer is closed by default so the chapter card fills the full page width
  const [isChaptersOpen, setIsChaptersOpen] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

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

  useEffect(() => {
    void preloadArabicSpeech(selectedLetter.arabicName, 'letter');
  }, [selectedLetter.arabicName]);

  useEffect(() => {
    if (!isChaptersOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsChaptersOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isChaptersOpen]);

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

  const handleEdgePointerDown = (e: React.PointerEvent) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleEdgePointerUp = (e: React.PointerEvent, action: 'open' | 'close') => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const isSwipeLeft = dx < -32 && Math.abs(dx) > Math.abs(dy);
    const isSwipeRight = dx > 36 && Math.abs(dx) > Math.abs(dy);
    const isSwipeUp = dy < -32 && Math.abs(dy) > Math.abs(dx);
    const isSwipeDown = dy > 36 && Math.abs(dy) > Math.abs(dx);

    if (action === 'open' && (isSwipeLeft || isSwipeUp)) {
      setIsChaptersOpen(true);
    } else if (action === 'close' && (isSwipeRight || isSwipeDown)) {
      setIsChaptersOpen(false);
    }
  };

  return (
    <section className="relative max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-14 sm:pb-8">
      {/* Top Bar: Title + Contextual Sliding Drawer Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-5">
        <div>
          <p className="text-xs sm:text-sm font-medium text-[#0284C7] mb-0.5">
            Abécédaire en 28 chapitres · {progress.masteredLetterIds.length} / 28 chapitres validés
          </p>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0F172A]">
            Un chapitre pour chaque lettre arabe
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setIsChaptersOpen((prev) => !prev)}
          aria-expanded={isChaptersOpen}
          className={`min-h-[46px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto active:scale-[0.98] ${
            isChaptersOpen
              ? 'bg-[#E0F2FE] border-2 border-[#0284C7] text-[#0369A1]'
              : 'bg-white border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#0F172A] shadow-xs'
          }`}
        >
          <LayoutGrid className="w-4 h-4 text-[#0284C7] shrink-0" />
          <span>Les 28 chapitres (de droite à gauche)</span>
          <span className="font-arabic text-base leading-none text-[#B45309]" dir="rtl">
            {selectedLetter.letter}
          </span>
        </button>
      </div>

      {/* Full-Width Interactive Chapter Card */}
      <div className="w-full bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-4 sm:p-6">
        {/* Card Header: Active Letter & Quick Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 sm:mb-5 border-b border-[#E2E8F0]">
          <div>
            <p className="text-xs sm:text-sm font-medium text-[#64748B] mb-0.5">
              Chapitre {selectedLetter.chapter} sur 28 · Son [{selectedLetter.phonetic}]
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#0F172A]">
              {selectedLetter.nameFr}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => stepChapter(-1)}
              aria-label="Chapitre précédent"
              className="min-w-[46px] min-h-[46px] px-3 flex items-center justify-center gap-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs sm:text-sm font-semibold text-[#0F172A] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Précédent</span>
            </button>
            <button
              type="button"
              onClick={() => stepChapter(1)}
              aria-label="Chapitre suivant"
              className="min-w-[46px] min-h-[46px] px-3 flex items-center justify-center gap-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs sm:text-sm font-semibold text-[#0F172A] transition-colors"
            >
              <span className="hidden sm:inline">Suivant</span>
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                speakArabicText(selectedLetter.arabicName, {
                  enabled: progress.soundEnabled,
                  style: 'letter',
                })
              }
              className="min-h-[46px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-bold transition-colors whitespace-nowrap"
            >
              <Volume2 className="w-4 h-4" />
              Écouter
            </button>
          </div>
        </div>

        {/* Full-Page Responsive 2-Column Content Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Left Side inside Full-Width Card: Focal Letter + Example Word + Tip */}
          <div className="md:col-span-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  speakArabicText(selectedLetter.arabicName, {
                    enabled: progress.soundEnabled,
                    style: 'letter',
                  })
                }
                className="min-h-[140px] sm:min-h-[164px] bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center transition-colors"
              >
                <span
                  className="font-arabic text-6xl sm:text-7xl lg:text-8xl text-[#0F172A] leading-none mb-2"
                  dir="rtl"
                >
                  {selectedLetter.letter}
                </span>
                <span className="text-xs text-[#64748B] font-medium">
                  Touche pour écouter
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
                className="min-h-[140px] sm:min-h-[164px] bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl p-4 flex flex-col items-center justify-center text-center transition-colors"
              >
                <StoryIllustration
                  id={selectedLetter.illustrationId}
                  className="w-12 h-12 sm:w-14 sm:h-14 mb-2"
                />
                <span
                  className="font-arabic text-2xl sm:text-3xl font-bold text-[#0369A1]"
                  dir="rtl"
                >
                  {selectedLetter.exampleWord}
                </span>
                <span className="text-xs sm:text-sm font-medium text-[#334155] mt-0.5">
                  {selectedLetter.exampleTranslit} · {selectedLetter.exampleFr}
                </span>
              </button>
            </div>

            <p className="text-sm sm:text-base text-[#475569] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4">
              {selectedLetter.tipFr}
            </p>
          </div>

          {/* Right Side inside Full-Width Card: Vowels, Positional Forms, and Actions */}
          <div className="md:col-span-7 space-y-4 sm:space-y-5">
            {/* Clickable Vowels (Harakat) */}
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-[#64748B] mb-2">
                Voyelles du chapitre (touche pour entendre)
              </h3>
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                {[
                  { label: 'Fatha (a)', glyph: selectedLetter.vowels.fatha },
                  { label: 'Kasra (i)', glyph: selectedLetter.vowels.kasra },
                  { label: 'Damma (ou)', glyph: selectedLetter.vowels.damma },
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
                    className="min-h-[76px] sm:min-h-[86px] py-2.5 px-2 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] text-center transition-colors"
                  >
                    <span
                      className="block font-arabic text-3xl sm:text-4xl text-[#0F172A] leading-tight"
                      dir="rtl"
                    >
                      {v.glyph}
                    </span>
                    <span className="block text-xs text-[#64748B] font-medium mt-1">
                      {v.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Positional Forms */}
            <div>
              <h3 className="text-xs sm:text-sm font-semibold text-[#64748B] mb-2">
                Formes dans un mot
              </h3>
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center">
                {[
                  { label: 'Début', glyph: selectedLetter.forms.initial },
                  { label: 'Milieu', glyph: selectedLetter.forms.medial },
                  { label: 'Fin', glyph: selectedLetter.forms.final },
                ].map((f) => (
                  <div
                    key={f.label}
                    className="py-2.5 sm:py-3 px-2 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]"
                  >
                    <span
                      className="block font-arabic text-2xl sm:text-3xl text-[#0F172A]"
                      dir="rtl"
                    >
                      {f.glyph}
                    </span>
                    <span className="block text-xs text-[#64748B] font-medium mt-1">
                      {f.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Chapter Actions */}
            <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0]">
              {onPlayChapter && (
                <button
                  type="button"
                  onClick={() => onPlayChapter(selectedLetter.chapter)}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm sm:text-base font-bold transition-colors whitespace-nowrap"
                >
                  <Gamepad2 className="w-5 h-5" />
                  Jouer le défi du Chapitre {selectedLetter.chapter}
                </button>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onPracticeTrace(selectedLetter.id)}
                  className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-sm font-bold transition-colors whitespace-nowrap"
                >
                  <PenTool className="w-4 h-4 text-[#0284C7]" />
                  Tracer
                </button>

                <button
                  type="button"
                  onClick={() => markLetterMastered(selectedLetter.id)}
                  disabled={isMastered}
                  className={`flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors whitespace-nowrap ${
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
        </div>
      </div>

      {/* Visible Pull-Handle Tabs when Drawer is Collapsed */}
      {!isChaptersOpen && (
        <>
          <button
            type="button"
            onClick={() => setIsChaptersOpen(true)}
            onPointerDown={handleEdgePointerDown}
            onPointerUp={(e) => handleEdgePointerUp(e, 'open')}
            aria-label="Ouvrir la liste des 28 chapitres"
            className="hidden md:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 min-h-[124px] px-2.5 py-3 rounded-l-2xl bg-white border border-r-0 border-[#CBD5E1] shadow-md hover:bg-[#F8FAFC] flex-col items-center justify-center gap-2 text-[#334155] touch-none"
          >
            <GripVertical className="w-4 h-4 text-[#0284C7]" />
            <span className="font-arabic text-lg font-bold text-[#B45309] leading-none">
              {selectedLetter.letter}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsChaptersOpen(true)}
            onPointerDown={handleEdgePointerDown}
            onPointerUp={(e) => handleEdgePointerUp(e, 'open')}
            aria-label="Ouvrir la liste des 28 chapitres"
            className="md:hidden fixed bottom-2 left-1/2 -translate-x-1/2 z-30 min-h-[44px] px-5 py-2 rounded-full bg-white border border-[#CBD5E1] shadow-md flex items-center gap-2 text-xs font-bold text-[#0F172A] touch-none whitespace-nowrap"
          >
            <GripHorizontal className="w-4 h-4 text-[#0284C7]" />
            <span>Les 28 chapitres</span>
          </button>
        </>
      )}

      {/* Light Backdrop when Drawer is Open */}
      {isChaptersOpen && (
        <div
          aria-hidden="true"
          onClick={() => setIsChaptersOpen(false)}
          className="fixed inset-0 z-40 bg-[#0F172A]/25 transition-opacity duration-200"
        />
      )}

      {/* Contextual Sliding Drawer: "Les 28 chapitres (de droite à gauche)" */}
      <aside
        aria-label="Les 28 chapitres (de droite à gauche)"
        aria-hidden={!isChaptersOpen}
        className={`fixed z-50 bg-white border-[#CBD5E1] shadow-2xl transition-transform duration-200 ease-out flex flex-col
          inset-x-0 bottom-0 max-h-[84dvh] rounded-t-3xl border-t
          md:inset-y-0 md:left-auto md:right-0 md:w-[540px] md:max-w-[92vw] md:max-h-none md:rounded-t-none md:rounded-l-3xl md:border-t-0 md:border-l
          ${
            isChaptersOpen
              ? 'translate-y-0 md:translate-x-0 pointer-events-auto'
              : 'translate-y-full md:translate-y-0 md:translate-x-full pointer-events-none'
          }`}
      >
        {/* Drawer Header with Swipe-to-Close */}
        <div
          onPointerDown={handleEdgePointerDown}
          onPointerUp={(e) => handleEdgePointerUp(e, 'close')}
          className="px-4 sm:px-5 pt-2.5 pb-3 border-b border-[#E2E8F0] shrink-0 touch-none"
        >
          <div className="md:hidden w-12 h-1.5 rounded-full bg-[#CBD5E1] mx-auto mb-2.5" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
                Les 28 chapitres (de droite à gauche)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Vert = chapitre maîtrisé · Touche une lettre pour l’ouvrir
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsChaptersOpen(false)}
              aria-label="Fermer les 28 chapitres"
              className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] hover:bg-[#EEF2F6] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <X className="w-4 h-4" />
              <span>Fermer</span>
            </button>
          </div>

          {/* Contextual Filter Tabs inside the Chapters Drawer */}
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#EEF2F6] rounded-xl w-fit mt-3">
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
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`min-h-[40px] px-3 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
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

        {/* Scrollable 28-Chapter RTL Grid */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4">
          {visibleLetters.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#64748B]">
              {statusFilter === 'todo'
                ? 'Bravo ! Tous les 28 chapitres ont été maîtrisés !'
                : 'Aucun chapitre validé pour le moment. Touche une lettre pour commencer !'}
            </div>
          ) : (
            <div dir="rtl" className="grid grid-cols-4 min-[520px]:grid-cols-7 gap-2">
              {visibleLetters.map((item) => {
                const active = item.id === selectedLetter.id;
                const mastered = progress.masteredLetterIds.includes(item.id);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectLetter(item, true)}
                    className={`min-h-[72px] sm:min-h-[80px] rounded-xl border-2 p-1.5 flex flex-col items-center justify-between transition-transform duration-150 active:scale-95 ${
                      active
                        ? 'bg-[#0284C7] border-[#0369A1] text-white'
                        : mastered
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] hover:border-[#059669]'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A] hover:border-[#0284C7] hover:bg-white'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-semibold tabular-nums ${
                        active ? 'text-white/90' : 'text-[#64748B]'
                      }`}
                    >
                      Ch. {item.chapter}
                    </span>
                    <span className="font-arabic text-2xl sm:text-3xl leading-none">
                      {item.letter}
                    </span>
                    <span
                      className={`text-[11px] font-medium truncate max-w-full ${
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

        {/* Drawer Bottom Close Bar */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] shrink-0">
          <button
            type="button"
            onClick={() => setIsChaptersOpen(false)}
            className="w-full min-h-[46px] rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-bold transition-colors"
          >
            Revenir au chapitre
          </button>
        </div>
      </aside>
    </section>
  );
};
