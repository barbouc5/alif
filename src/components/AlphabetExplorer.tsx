import { useUiLocale } from '../curriculum/UiLocaleContext';
import { useSupervisorSpeech } from './ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../curriculum/progressionService';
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
  VolumeX,
} from 'lucide-react';
import { ArabicLetter } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import {
  buildCurriculumEnrichmentContext,
  filterWordEntriesByAllowedLexicalIds,
  resolveAlphabetConfig,
  resolveToolInstanceConfig,
  type ResolvedAlphabetConfig,
} from '../curriculum/activityConfig';
import type { ActivityInstanceId } from '../curriculum/types';
import { normalizeAudioText } from '../utils/audioInventory';
import { buildLexicalId } from '../utils/lexicalCatalog';
import {
  AlifWordEntry,
  entryHasAudio,
} from '../utils/alifWordBank';
import {
  requestCloseLiveSession,
  useAudioConfig,
} from '../utils/audioModeConfig';
import { requestLetterEnrichment } from '../utils/dynamicEnrichmentService';
import {
  fetchNextPedagogicalWord,
  pickInitialLocalWordForLetter,
  playPedagogicalWord,
  resetLiveServiceCooldown,
} from '../utils/pedagogicalContentService';
import {
  preloadArabicSpeech,
  speakArabicText,
  stopSpeech,
} from '../utils/soundEngine';
import { WordVisual } from './WordVisual';
import { ActivityStage } from './ui/ActivityStage';
import { LetterPickerGrid } from './ui/LetterPickerGrid';
import { SlidingPanel } from './ui/SlidingPanel';

interface AlphabetExplorerProps {
  selection?: { letter?: string };
  activityId?: ActivityInstanceId;
  onPracticeTrace?: (letterId: string) => void;
  onPlayChapter?: (chapterNumber: number) => void;
  onBack?: () => void;
}

export const AlphabetExplorer: React.FC<AlphabetExplorerProps> = ({
  activityId,
  selection,
  onPracticeTrace,
  onPlayChapter,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy, word } = useUiLocale();
  const { speakFrenchAudio } = useSupervisorSpeech();
  const [progressSessionId] = useState(createPedagogicalSessionId);
  const { progress, markLetterMastered, recordPedagogicalEvent } = useProgress();
  const {
    activeCurriculum,
    activeLanguage,
    linguisticAdapter,
    activeResources,
    mergedManifest,
    contextEpoch,
  } = useCurriculum();
  const fontClass = activeLanguage.typography.fontClass;
  const readingDir = activeLanguage.readingDirection;
  const audioConfig = useAudioConfig();

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveToolInstanceConfig(activeCurriculum, activityId, {
            resources: activeResources,
            expectedToolId: 'lexical-explorer',
            expectedMode: 'default',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedAlphabetConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedAlphabetConfig;
    }
    return resolveAlphabetConfig(activeCurriculum, undefined, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);

  const enrichmentContext = useMemo(
    () =>
      buildCurriculumEnrichmentContext(activeCurriculum, {
        activityId: config.activityId,
      }),
    [activeCurriculum, config.activityId]
  );
  const letters = config.letters;
  const effectiveAudioMode =
    config.usesDynamicEnrichment || config.consumesDynamicCache
      ? audioConfig.mode
      : 'mp3';

  const [selectedId, setSelectedId] = useState<string>(() => letters.find(item => item.id === selection?.letter)?.id ?? letters[0].id);
  const [isChaptersOpen, setIsChaptersOpen] = useState(false);
  const [isRefreshingWord, setIsRefreshingWord] = useState(false);

  const selectedLetter: ArabicLetter =
    letters.find((l) => l.id === selectedId) || letters[0];
  const selectedIndex = Math.max(
    0,
    letters.findIndex((l) => l.id === selectedLetter.id)
  );
  const masteredCountInScope = useMemo(
    () => letters.filter((l) => progress.masteredLetterIds.includes(l.id)).length,
    [letters, progress.masteredLetterIds]
  );
  const isMastered = progress.masteredLetterIds.includes(selectedLetter.id);

  const activeFetchAbortRef = useRef<AbortController | null>(null);
  const selectionSeqRef = useRef(0);
  const activeLetterIdRef = useRef<string>(selectedLetter.id);
  activeLetterIdRef.current = selectedLetter.id;
  const contextEpochRef = useRef<number>(contextEpoch);
  contextEpochRef.current = contextEpoch;
  const prevConfigSignatureRef = useRef<string>(config.configSignature);

  const localWordPool = useMemo(() => {
    const base = activeResources.getCompleteStaticWordsForLetter(selectedLetter);
    if (!config.allowedLexicalIds) return base;
    const filtered = filterWordEntriesByAllowedLexicalIds(
      base,
      config.allowedLexicalIds,
      activeResources.lexicalCatalog
    );
    return filtered.length > 0 ? filtered : base;
  }, [activeResources, config.allowedLexicalIds, selectedLetter]);

  const scopePrefix = `${config.schoolLevelId}:${config.activityId}`;
  const [activeWord, setActiveWord] = useState<AlifWordEntry>(() => {
    const firstBase = activeResources.getCompleteStaticWordsForLetter(letters[0]);
    const firstFiltered = config.allowedLexicalIds
      ? filterWordEntriesByAllowedLexicalIds(
          firstBase,
          config.allowedLexicalIds,
          activeResources.lexicalCatalog
        )
      : firstBase;
    return pickInitialLocalWordForLetter({
      scope: `${scopePrefix}:${letters[0].id}`,
      letter: letters[0],
      manifest: mergedManifest,
      purpose: 'vocabulary',
      staticPoolOverride: firstFiltered.length > 0 ? firstFiltered : firstBase,
    });
  });

  const sessionNonceRef = useRef(1);
  useEffect(() => {
    if (isInstanceUnavailable) return;
    sessionNonceRef.current += 1;
    recordPedagogicalEvent({
      type: 'activity_started',
      activityId: config.activityId,
      toolId: 'lexical-explorer',
      mode: 'default',
      measurable: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.configSignature, isInstanceUnavailable]);

  // Clean reset whenever the active curriculum configuration changes
  useEffect(() => {
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    selectionSeqRef.current += 1;
    if (activeFetchAbortRef.current) {
      activeFetchAbortRef.current.abort();
      activeFetchAbortRef.current = null;
    }
    stopSpeech();
    setIsRefreshingWord(false);
    setSelectedId(letters[0].id);
  }, [config.configSignature, letters]);

  // Keep activeWord aligned whenever the selected letter or curriculum resources change
  useEffect(() => {
    selectionSeqRef.current += 1;
    if (activeFetchAbortRef.current) {
      activeFetchAbortRef.current.abort();
      activeFetchAbortRef.current = null;
    }
    setIsRefreshingWord(false);

    const picked = pickInitialLocalWordForLetter({
      scope: `${scopePrefix}:${selectedLetter.id}`,
      letter: selectedLetter,
      manifest: mergedManifest,
      purpose: 'vocabulary',
      staticPoolOverride: localWordPool,
    });
    if (picked) {
      setActiveWord(picked);
    }
  }, [selectedLetter, mergedManifest, localWordPool, scopePrefix]);

  // Immediate clean reversion to MP3 mode when user switches back in Settings
  useEffect(() => {
    if (audioConfig.mode === 'gemini-live') {
      resetLiveServiceCooldown();
      return;
    }

    selectionSeqRef.current += 1;
    if (activeFetchAbortRef.current) {
      activeFetchAbortRef.current.abort();
      activeFetchAbortRef.current = null;
    }
    setIsRefreshingWord(false);
    resetLiveServiceCooldown();

    setActiveWord((current) => {
      if (current.source !== 'gemini-live') return current;
      stopSpeech();
      return pickInitialLocalWordForLetter({
        scope: `${scopePrefix}:${selectedLetter.id}`,
        letter: selectedLetter,
        manifest: mergedManifest,
        purpose: 'vocabulary',
        staticPoolOverride: localWordPool,
      });
    });
  }, [audioConfig.mode, selectedLetter, mergedManifest, localWordPool, scopePrefix]);

  // Trigger non-blocking background enrichment for ONLY the active letter when online.
  // Late background arrivals enrich the cache ONLY and never mutate currently displayed content.
  useEffect(() => {
    if (!isInstanceUnavailable && effectiveAudioMode === 'gemini-live' && config.usesDynamicEnrichment) {
      requestLetterEnrichment(selectedLetter, mergedManifest, {
        curriculumContext: enrichmentContext,
      });
    }
  }, [
    isInstanceUnavailable,
    effectiveAudioMode,
    config.usesDynamicEnrichment,
    selectedLetter,
    mergedManifest,
    enrichmentContext,
  ]);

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
      if (!entryHasAudio(entry)) return;
      playPedagogicalWord(entry, {
        enabled: progress.soundEnabled,
        fallbackPool: localWordPool,
      });
    },
    [localWordPool, progress.soundEnabled]
  );

  const handleRefreshWord = useCallback(async () => {
    if (activeFetchAbortRef.current) {
      activeFetchAbortRef.current.abort();
    }
    const controller = new AbortController();
    activeFetchAbortRef.current = controller;
    const requestSeq = selectionSeqRef.current + 1;
    selectionSeqRef.current = requestSeq;
    const letterIdAtRequest = selectedLetter.id;
    const epochAtRequest = contextEpochRef.current;
    setIsRefreshingWord(true);

    try {
      const { word } = await fetchNextPedagogicalWord({
        scope: `${scopePrefix}:${selectedLetter.id}`,
        letter: selectedLetter,
        manifest: mergedManifest,
        currentArabicWord: activeWord.arabicWord,
        purpose: 'vocabulary',
        staticPoolOverride: localWordPool,
        allowedLetterIds: config.allowedLetterIds,
        consumeDynamicCache: config.consumesDynamicCache,
        enableEnrichment: config.usesDynamicEnrichment,
        curriculumContext: enrichmentContext,
        mode: effectiveAudioMode,
        signal: controller.signal,
      });

      if (
        controller.signal.aborted ||
        selectionSeqRef.current !== requestSeq ||
        activeLetterIdRef.current !== letterIdAtRequest ||
        contextEpochRef.current !== epochAtRequest
      ) {
        return;
      }

      if (word) {
        stopSpeech();
        setActiveWord(word);
        playWordEntry(word);
      } else {
        playWordEntry(activeWord);
      }
    } finally {
      if (activeFetchAbortRef.current === controller) {
        activeFetchAbortRef.current = null;
      }
      if (selectionSeqRef.current === requestSeq) {
        setIsRefreshingWord(false);
      }
    }
  }, [
    activeWord,
    config.allowedLetterIds,
    config.consumesDynamicCache,
    config.usesDynamicEnrichment,
    effectiveAudioMode,
    enrichmentContext,
    localWordPool,
    mergedManifest,
    playWordEntry,
    scopePrefix,
    selectedLetter,
  ]);

  const handleSelectLetter = (item: ArabicLetter, closeAfterSelect = false) => {
    selectionSeqRef.current += 1;
    activeLetterIdRef.current = item.id;
    stopSpeech();
    if (selection) selection.letter = item.id;
    setSelectedId(item.id);
    if (closeAfterSelect) {
      setIsChaptersOpen(false);
    }
    recordPedagogicalEvent({
      type: 'question_presented',
      activityId: config.activityId,
      toolId: 'lexical-explorer',
      mode: 'default',
      resourceId: item.id,
      contentType: 'letter',
      measurable: false,
    });
    speakArabicText(item.arabicName, {
      enabled: progress.soundEnabled,
      style: 'letter',
    });
  };

  const stepChapter = (delta: number) => {
    const idx = letters.findIndex((l) => l.id === selectedLetter.id);
    const nextIdx = (idx + delta + letters.length) % letters.length;
    handleSelectLetter(letters[nextIdx]);
  };

  const wordParts = useMemo(
    () => linguisticAdapter.segmentWord(activeWord.arabicWord, selectedLetter.letter),
    [linguisticAdapter, activeWord.arabicWord, selectedLetter.letter]
  );

  // In MP3 mode, disable Refresh if strictly no other local word exists for this letter
  const canRefreshWord =
    effectiveAudioMode === 'gemini-live' ? true : localWordPool.length > 1;

  useReportPedagogicalExercise({
    resourceId: selectedLetter.id, contentType: 'letter',
  });

  if (isInstanceUnavailable) {
    const errorMessage =
      instanceResolution && !instanceResolution.ok
        ? instanceResolution.message
        : `L'instance « ${activityId} » est désactivée ou indisponible dans ce programme.`;
    return (
      <ActivityStage
        title={uiTranslate("screens.alphabetExplorer.text009")}
        subtitle={uiLegacy(errorMessage)}
        onBack={onBack}
      >
        <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-6 flex flex-col items-center justify-center text-center gap-3">
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.alphabetExplorer.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const stageTitle =
    config.activityId === 'alphabet'
      ? `${selectedLetter.nameFr} · ${selectedLetter.letter}`
      : `${config.labelFr} · ${selectedLetter.nameFr} ${selectedLetter.letter}`;
  const baseSubtitle = `Chapitre ${selectedIndex + 1}/${letters.length} · Son [${selectedLetter.phonetic}] · ${masteredCountInScope}/${letters.length} acquis`;
  const stageSubtitle = config.descriptionFr
    ? `${config.descriptionFr} · ${baseSubtitle}`
    : baseSubtitle;

  return (
    <ActivityStage
      title={stageTitle}
      subtitle={stageSubtitle}
      onBack={onBack}
      actions={
        <>
          <button
            type="button"
            onClick={() => stepChapter(-1)}
            aria-label={uiTranslate("screens.alphabetExplorer.text010")}
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1 transition-colors"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span className="hidden lg:inline">{uiTranslate("actions.previous")}</span>
          </button>

          <button
            type="button"
            onClick={() => stepChapter(1)}
            aria-label={uiTranslate("screens.alphabetExplorer.text011")}
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1 transition-colors"
          >
            <span className="hidden lg:inline">{uiTranslate("actions.next")}</span>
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
            <span>{uiTranslate("actions.listen")}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsChaptersOpen(true)}
            aria-label={uiTranslate("screens.alphabetExplorer.text012", { p0: letters.length })}
            aria-haspopup="dialog"
            aria-expanded={isChaptersOpen}
            className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <LayoutGrid className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span className="hidden sm:inline">{uiTranslate("screens.alphabetExplorer.text002", { p0: letters.length })}</span>
            <span
              className={`${fontClass} text-base leading-none text-[#B45309]`}
              dir={readingDir}
            >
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
                  className={`${fontClass} text-6xl sm:text-7xl text-[#0F172A] leading-none mb-1.5`}
                  dir={readingDir}
                >
                  {selectedLetter.letter}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0369A1]">
                  <Volume2 className="w-3.5 h-3.5" />{uiTranslate("actions.listen")}</span>
              </button>

              {/* Dynamic Associated Word Card with Letter Highlight & Refresh Button */}
              <div className="relative min-h-[120px] bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0284C7] rounded-2xl transition-colors flex flex-col">
                <button
                  type="button"
                  onClick={() => playWordEntry(activeWord)}
                  disabled={!entryHasAudio(activeWord)}
                  aria-label={
                    entryHasAudio(activeWord)
                      ? uiTranslate("screens.alphabetExplorer.text013", { p0: word(activeWord.arabicWord, activeWord.french) })
                      : uiTranslate("screens.alphabetExplorer.text014", { p0: word(activeWord.arabicWord, activeWord.french) })
                  }
                  title={
                    entryHasAudio(activeWord)
                      ? uiTranslate("screens.alphabetExplorer.text015", { p0: word(activeWord.arabicWord, activeWord.french) })
                      : uiTranslate("screens.alphabetExplorer.text016")
                  }
                  className="flex-1 w-full p-3 pt-4 flex flex-col items-center justify-center text-center rounded-2xl active:scale-[0.98] disabled:active:scale-100 disabled:cursor-default transition-transform"
                >
                  <WordVisual
                    visual={activeWord.visual}
                    customOutline={activeWord.customOutline}
                    className="w-11 h-11 sm:w-12 sm:h-12 mb-1.5 shrink-0"
                  />
                  <span
                    className={`${fontClass} text-2xl sm:text-[26px] font-bold text-[#0F172A] leading-snug`}
                    dir={readingDir}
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
                    {entryHasAudio(activeWord) ? (
                      <Volume2 className="w-3 h-3 text-[#0284C7] shrink-0" aria-hidden="true" />
                    ) : (
                      <VolumeX className="w-3 h-3 text-[#94A3B8] shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{word(activeWord.arabicWord, activeWord.french)}</span>
                  </span>
                </button>

                {/* Refresh word icon button */}
                <button
                  type="button"
                  onClick={() => void handleRefreshWord()}
                  disabled={!canRefreshWord || isRefreshingWord}
                  aria-label={uiTranslate("screens.alphabetExplorer.text017")}
                  title={
                    canRefreshWord
                      ? uiTranslate("screens.alphabetExplorer.text018")
                      : uiTranslate("screens.alphabetExplorer.text019")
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
              <span>{uiLegacy(selectedLetter.tipFr)}</span>
              <Volume2 className="w-4 h-4 text-[#0284C7] shrink-0" aria-hidden="true" />
            </button>
          </div>

          {/* Right Zone: Vowels + Forms + Direct Actions */}
          <div className="md:col-span-7 flex flex-col justify-between gap-2.5 sm:gap-3">
            {activeLanguage.capabilities.shortVowelDiacritics && (
              <div>
                <p className="text-xs font-bold text-[#64748B] mb-1.5">{uiTranslate("screens.alphabetExplorer.text003")}</p>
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
                        className={`block ${fontClass} text-3xl text-[#0F172A] leading-tight`}
                        dir={readingDir}
                      >
                        {v.glyph}
                      </span>
                      <span className="block text-[11px] text-[#0369A1] font-semibold mt-0.5">
                        {uiLegacy(v.label)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeLanguage.capabilities.contextualForms && (
              <div>
                <p className="text-xs font-bold text-[#64748B] mb-1.5">{uiTranslate("screens.alphabetExplorer.text004")}</p>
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
                        className={`block ${fontClass} text-2xl text-[#0F172A]`}
                        dir={readingDir}
                      >
                        {f.glyph}
                      </span>
                      <span className="block text-[11px] text-[#64748B] font-semibold">
                        {uiLegacy(f.label)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Child-Friendly Color-Coded Action Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#E2E8F0]">
              {onPlayChapter && (
                <button
                  type="button"
                  onClick={() => onPlayChapter(selectedLetter.chapter)}
                  className="min-h-[48px] px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Gamepad2 className="w-4 h-4 shrink-0" />
                  <span>{uiTranslate("screens.alphabetExplorer.text005", { p0: selectedLetter.chapter })}</span>
                </button>
              )}

              {onPracticeTrace && <button
                type="button"
                onClick={() => onPracticeTrace(selectedLetter.id)}
                className="min-h-[48px] px-3 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <PenTool className="w-4 h-4 text-[#0284C7] shrink-0" />
                <span>{uiTranslate("screens.alphabetExplorer.text006")}</span>
              </button>}

              <button
                type="button"
                onClick={() => {
                  markLetterMastered(selectedLetter.id);
                  const wordResId = buildLexicalId(normalizeAudioText(activeWord.arabicWord));
                  recordPedagogicalEvent({
                    type: 'exercise_completed',
                    activityId: config.activityId,
                    toolId: 'lexical-explorer',
                    mode: 'default',
                    resourceId: wordResId || selectedLetter.id,
                    contentType: wordResId ? 'word' : 'letter',
                    measurable: false,
                    dedupeKey: `${progressSessionId}:alpha_val_${config.activityId}_${selectedLetter.id}_${sessionNonceRef.current}`,
                  });
                }}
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
                    <span>{uiTranslate("screens.alphabetExplorer.text007")}</span>
                  </>
                ) : (
                  <>
                    <Star className="w-4 h-4 text-[#D97706] shrink-0" />
                    <span>{uiTranslate("screens.alphabetExplorer.text008")}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      <SlidingPanel
        isOpen={isChaptersOpen}
        onClose={() => setIsChaptersOpen(false)}
        title={uiTranslate("screens.alphabetExplorer.text020", { p0: letters.length })}
        subtitle={uiTranslate("screens.alphabetExplorer.text021")}
        placement="bottom-md-right"
        widthClass="md:w-[420px]"
      >
        <LetterPickerGrid
          selectedId={selectedLetter.id}
          completedIds={progress.masteredLetterIds}
          showFilterTabs
          letters={letters}
          onSelect={(letter) => handleSelectLetter(letter, true)}
        />
      </SlidingPanel>
    </ActivityStage>
  );
};
