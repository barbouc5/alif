import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  LayoutGrid,
  Loader2,
  PenTool,
  RefreshCw,
  Star,
  Volume2,
} from 'lucide-react';
import { ARABIC_LETTERS, ArabicLetter } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { AudioManifest } from '../utils/audioInventory';
import {
  AlifWordEntry,
  getLocalMp3WordsForLetter,
  normalizeArabicKey,
  parseVisualToken,
  pickNextLocalWord,
  putCachedLiveWord,
  splitArabicWordForHighlight,
  validateDynamicArabicWord,
} from '../utils/alifWordBank';
import {
  markLiveAvailable,
  markLiveFallbackToMp3,
  requestCloseLiveSession,
  resolveLiveApiUrl,
  useAudioConfig,
} from '../utils/audioModeConfig';
import {
  loadAudioManifest,
  playAudioMediaUrl,
  preloadArabicSpeech,
  speakArabicText,
  speakFrenchAudio,
  stopSpeech,
} from '../utils/soundEngine';
import { WordVisual } from './WordVisual';
import { ActivityStage } from './ui/ActivityStage';
import { EdgePullHandle } from './ui/EdgePullHandle';
import { LetterPickerGrid } from './ui/LetterPickerGrid';
import { SlidingPanel } from './ui/SlidingPanel';

interface AlphabetExplorerProps {
  onPracticeTrace: (letterId: string) => void;
  onPlayChapter?: (chapterNumber: number) => void;
}

const LIVE_CLIENT_TIMEOUT_MS = 14_000;
const LIVE_FALLBACK_COOLDOWN_MS = 15_000;

interface ServerLiveWordPayload {
  arabicWord?: unknown;
  french?: unknown;
  visual?: { type?: string; id?: string };
  audioBase64?: unknown;
  mimeType?: unknown;
}

export const AlphabetExplorer: React.FC<AlphabetExplorerProps> = ({
  onPracticeTrace,
  onPlayChapter,
}) => {
  const { progress, markLetterMastered } = useProgress();
  const audioConfig = useAudioConfig();

  const [selectedId, setSelectedId] = useState<string>(ARABIC_LETTERS[0].id);
  const [isChaptersOpen, setIsChaptersOpen] = useState(false);
  const [manifest, setManifest] = useState<AudioManifest | null>(null);
  const [isRefreshingWord, setIsRefreshingWord] = useState(false);

  const selectedLetter: ArabicLetter =
    ARABIC_LETTERS.find((l) => l.id === selectedId) || ARABIC_LETTERS[0];
  const isMastered = progress.masteredLetterIds.includes(selectedLetter.id);

  // Per-letter session history of displayed words to avoid repetitions
  const seenWordsByLetterRef = useRef<Map<string, Set<string>>>(new Map());
  const activeFetchAbortRef = useRef<AbortController | null>(null);
  const liveCooldownUntilRef = useRef<number>(0);

  const getSeenSet = useCallback((letterId: string): Set<string> => {
    let set = seenWordsByLetterRef.current.get(letterId);
    if (!set) {
      set = new Set<string>();
      seenWordsByLetterRef.current.set(letterId, set);
    }
    return set;
  }, []);

  // Load static production manifest once so local MP3 pool is 100% verified
  useEffect(() => {
    let active = true;
    void loadAudioManifest()
      .then((m) => {
        if (active) setManifest(m);
      })
      .catch(() => {
        // Fallback pool still works from built-in curriculum
      });
    return () => {
      active = false;
    };
  }, []);

  const localWordPool = useMemo(
    () => getLocalMp3WordsForLetter(selectedLetter, manifest),
    [selectedLetter, manifest]
  );

  const [activeWord, setActiveWord] = useState<AlifWordEntry>(() => {
    const initialPool = getLocalMp3WordsForLetter(ARABIC_LETTERS[0], null);
    return initialPool[Math.floor(Math.random() * initialPool.length)] || initialPool[0];
  });

  // Keep activeWord aligned whenever the selected letter changes
  useEffect(() => {
    if (activeFetchAbortRef.current) {
      activeFetchAbortRef.current.abort();
      activeFetchAbortRef.current = null;
    }
    setIsRefreshingWord(false);

    const seen = getSeenSet(selectedLetter.id);
    const pool = getLocalMp3WordsForLetter(selectedLetter, manifest);
    const picked =
      pickNextLocalWord(pool, null, seen) ||
      pool[Math.floor(Math.random() * pool.length)] ||
      pool[0];

    if (picked) {
      seen.add(normalizeArabicKey(picked.arabicWord));
      setActiveWord(picked);
    }
  }, [selectedLetter.id, manifest, getSeenSet]);

  // Immediate clean reversion to MP3 mode when user switches back in Settings
  useEffect(() => {
    if (audioConfig.mode !== 'mp3') return;

    if (activeFetchAbortRef.current) {
      activeFetchAbortRef.current.abort();
      activeFetchAbortRef.current = null;
    }
    setIsRefreshingWord(false);
    liveCooldownUntilRef.current = 0;

    setActiveWord((current) => {
      if (current.source !== 'gemini-live') return current;
      const pool = getLocalMp3WordsForLetter(selectedLetter, manifest);
      const seen = getSeenSet(selectedLetter.id);
      const fallback = pickNextLocalWord(pool, null, seen) || pool[0];
      if (fallback) {
        seen.add(normalizeArabicKey(fallback.arabicWord));
        return fallback;
      }
      return current;
    });
  }, [audioConfig.mode, selectedLetter, manifest, getSeenSet]);

  useEffect(() => {
    void preloadArabicSpeech(selectedLetter.arabicName, 'letter');
  }, [selectedLetter.arabicName]);

  const audioModeRef = useRef(audioConfig.mode);
  audioModeRef.current = audioConfig.mode;

  useEffect(() => {
    return () => {
      if (activeFetchAbortRef.current) {
        activeFetchAbortRef.current.abort();
        activeFetchAbortRef.current = null;
      }
      stopSpeech();
      if (audioModeRef.current === 'gemini-live') {
        requestCloseLiveSession();
      }
    };
  }, []);

  const playWordEntry = useCallback(
    (entry: AlifWordEntry) => {
      if (entry.source === 'gemini-live' && entry.audioUrl) {
        void playAudioMediaUrl(entry.audioUrl, entry.id, {
          enabled: progress.soundEnabled,
          onError: () => {
            // Silent automatic fallback to local MP3 word if cached Live audio fails
            markLiveFallbackToMp3('Lecture audio Live impossible');
            const fallback =
              localWordPool.find(
                (w) => normalizeArabicKey(w.arabicWord) === normalizeArabicKey(entry.arabicWord)
              ) || localWordPool[0];
            if (fallback) {
              setActiveWord(fallback);
              speakArabicText(fallback.arabicWord, {
                enabled: progress.soundEnabled,
                style: 'word',
              });
            }
          },
        });
        return;
      }

      speakArabicText(entry.arabicWord, {
        enabled: progress.soundEnabled,
        style: 'word',
      });
    },
    [localWordPool, progress.soundEnabled]
  );

  const fallbackToLocalMp3Word = useCallback(
    (reason: string | null) => {
      if (reason && audioConfig.mode === 'gemini-live') {
        markLiveFallbackToMp3(reason);
      }
      const seen = getSeenSet(selectedLetter.id);
      const nextLocal = pickNextLocalWord(localWordPool, activeWord.arabicWord, seen);
      if (nextLocal) {
        seen.add(normalizeArabicKey(nextLocal.arabicWord));
        setActiveWord(nextLocal);
        playWordEntry(nextLocal);
      } else {
        playWordEntry(activeWord);
      }
    },
    [activeWord, audioConfig.mode, getSeenSet, localWordPool, playWordEntry, selectedLetter.id]
  );

  const handleRefreshWord = useCallback(async () => {
    if (isRefreshingWord) return;

    const seen = getSeenSet(selectedLetter.id);

    // Strictly offline local MP3 mode: zero Gemini calls
    if (audioConfig.mode === 'mp3') {
      const nextLocal = pickNextLocalWord(localWordPool, activeWord.arabicWord, seen);
      if (!nextLocal) return;
      seen.add(normalizeArabicKey(nextLocal.arabicWord));
      setActiveWord(nextLocal);
      playWordEntry(nextLocal);
      return;
    }

    // Gemini Live (Kore) mode: verify connectivity & cooldown before network call
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      fallbackToLocalMp3Word('Appareil hors connexion');
      return;
    }

    if (Date.now() < liveCooldownUntilRef.current) {
      fallbackToLocalMp3Word('Repli temporaire actif');
      return;
    }

    if (activeFetchAbortRef.current) {
      activeFetchAbortRef.current.abort();
    }

    const controller = new AbortController();
    activeFetchAbortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), LIVE_CLIENT_TIMEOUT_MS);

    setIsRefreshingWord(true);
    const requestLetterId = selectedLetter.id;
    const requestTargetChar = selectedLetter.letter;
    const requestFallbackIllustration = selectedLetter.illustrationId;

    try {
      const excludeList = Array.from(seen);
      excludeList.push(activeWord.arabicWord);

      const res = await fetch(resolveLiveApiUrl('/api/alif-live/word'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          letterId: requestLetterId,
          excludeWords: excludeList.slice(-40),
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        liveCooldownUntilRef.current = Date.now() + LIVE_FALLBACK_COOLDOWN_MS;
        throw new Error(`HTTP ${res.status}`);
      }

      const payload = (await res.json()) as ServerLiveWordPayload;
      if (controller.signal.aborted) return;

      const validation = validateDynamicArabicWord(
        payload.arabicWord,
        payload.french,
        requestTargetChar
      );
      if (!validation.valid) {
        throw new Error(validation.reason);
      }

      if (typeof payload.audioBase64 !== 'string' || payload.audioBase64.length < 100) {
        throw new Error('Audio Live vide');
      }

      const visualToken =
        payload.visual?.type && payload.visual?.id
          ? `${payload.visual.type}:${payload.visual.id}`
          : undefined;
      const visual = parseVisualToken(visualToken, requestFallbackIllustration);

      const cachedEntry = putCachedLiveWord(
        requestLetterId,
        validation.arabicWord,
        validation.french,
        visual,
        payload.audioBase64,
        typeof payload.mimeType === 'string' ? payload.mimeType : 'audio/wav'
      );

      if (!cachedEntry) {
        throw new Error('Décodage audio Live invalide');
      }

      markLiveAvailable();
      seen.add(normalizeArabicKey(cachedEntry.arabicWord));
      setActiveWord(cachedEntry);
      playWordEntry(cachedEntry);
    } catch (err) {
      if (controller.signal.aborted) {
        // User switched letter or mode to MP3 while request was running
        if (audioConfig.mode === 'gemini-live') {
          liveCooldownUntilRef.current = Date.now() + LIVE_FALLBACK_COOLDOWN_MS;
          fallbackToLocalMp3Word('Délai dépassé');
        }
        return;
      }
      liveCooldownUntilRef.current = Date.now() + LIVE_FALLBACK_COOLDOWN_MS;
      const reason =
        err instanceof Error && err.message.includes('429')
          ? 'Quota temporairement atteint'
          : 'Service Live indisponible';
      fallbackToLocalMp3Word(reason);
    } finally {
      window.clearTimeout(timeoutId);
      if (activeFetchAbortRef.current === controller) {
        activeFetchAbortRef.current = null;
      }
      setIsRefreshingWord(false);
    }
  }, [
    activeWord,
    audioConfig.mode,
    fallbackToLocalMp3Word,
    getSeenSet,
    isRefreshingWord,
    localWordPool,
    playWordEntry,
    selectedLetter.id,
    selectedLetter.illustrationId,
    selectedLetter.letter,
  ]);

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

  const wordParts = useMemo(
    () => splitArabicWordForHighlight(activeWord.arabicWord, selectedLetter.letter),
    [activeWord.arabicWord, selectedLetter.letter]
  );

  // In MP3 mode, disable Refresh if strictly no other local word exists for this letter
  const canRefreshWord =
    audioConfig.mode === 'gemini-live' ? true : localWordPool.length > 1;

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
          {/* Left Zone: Big Letter + Dynamic Word Card + Tip */}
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

              {/* Dynamic Associated Word Card with Letter Highlight & Refresh Button */}
              <div className="relative min-h-[120px] bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl transition-colors flex flex-col">
                <button
                  type="button"
                  onClick={() => playWordEntry(activeWord)}
                  aria-label={`Écouter le mot ${activeWord.french}`}
                  className="flex-1 w-full p-3 pt-4 flex flex-col items-center justify-center text-center rounded-2xl active:scale-[0.98] transition-transform"
                >
                  <WordVisual
                    visual={activeWord.visual}
                    className="w-11 h-11 sm:w-12 sm:h-12 mb-1.5 shrink-0"
                  />
                  <span
                    className="font-arabic text-2xl sm:text-[26px] font-bold text-[#0F172A] leading-snug"
                    dir="rtl"
                  >
                    {wordParts.map((part, idx) =>
                      part.isTarget ? (
                        <span
                          key={idx}
                          className="text-[#D97706] underline decoration-[#F59E0B] decoration-2 underline-offset-4"
                        >
                          {part.cluster}
                        </span>
                      ) : (
                        <React.Fragment key={idx}>{part.cluster}</React.Fragment>
                      )
                    )}
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[#334155] max-w-full">
                    <Volume2 className="w-3 h-3 text-[#0284C7] shrink-0" aria-hidden="true" />
                    <span className="truncate">{activeWord.french}</span>
                  </span>
                </button>

                {/* Refresh word icon button */}
                <button
                  type="button"
                  onClick={() => void handleRefreshWord()}
                  disabled={!canRefreshWord || isRefreshingWord}
                  aria-label="Afficher un autre mot avec cette lettre"
                  title={
                    canRefreshWord
                      ? 'Autre mot'
                      : 'Un seul mot disponible pour cette lettre'
                  }
                  className="absolute top-1.5 right-1.5 w-9 h-9 rounded-xl bg-white/95 border border-[#CBD5E1] hover:border-[#0284C7] hover:text-[#0284C7] disabled:opacity-40 disabled:cursor-not-allowed text-[#475569] inline-flex items-center justify-center shadow-xs transition-colors active:scale-95"
                >
                  {isRefreshingWord ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                </button>
              </div>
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
