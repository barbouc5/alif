import { useUiLocale } from '../curriculum/UiLocaleContext';
import { PedagogicalFeedback, useSupervisorSpeech } from './ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../curriculum/progressionService';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  LayoutGrid,
  Loader2,
  PenTool,
  RefreshCw,
  SlidersHorizontal,
  Star,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ArabicLetter } from '../data/arabicCurriculum';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import {
  buildCurriculumEnrichmentContext,
  filterWordEntriesByAllowedLexicalIds,
  getCurriculumAnimalOccurrencesForLetter,
  resolveDrawAnimalsConfig,
  resolveToolInstanceConfig,
  type ResolvedDrawAnimalsConfig,
} from '../curriculum/activityConfig';
import type { ActivityInstanceId } from '../curriculum/types';
import { normalizeAudioText } from '../utils/audioInventory';
import { buildLexicalId } from '../utils/lexicalCatalog';
import { getUnifiedLexicalCatalog } from '../utils/staticResourceService';
import { useAudioConfig } from '../utils/audioModeConfig';
import { hasActiveCanvasBackingStore } from '../utils/canvasLifecycle';
import {
  AlifWordEntry,
  entryHasAudio,
} from '../utils/alifWordBank';
import { getLocalDottedOutlineForVisual } from '../utils/drawingOutlineShapes';
import { requestLetterEnrichment } from '../utils/dynamicEnrichmentService';
import {
  fetchNextPedagogicalWord,
  pickInitialLocalWordForLetter,
  playPedagogicalWord,
  resetLiveServiceCooldown,
} from '../utils/pedagogicalContentService';
import {
  playSoundEffect,
  speakArabicText,
  stopSpeech,
} from '../utils/soundEngine';
import { WordVisual } from './WordVisual';
import { DrawingSurface } from './ui/DrawingSurface';
import { drawStrokeOnContext, getCanvasCoordinates, type DrawingStroke } from './ui/drawingInk';
import { ActivityStage } from './ui/ActivityStage';
import { DrawingFrame } from './ui/DrawingFrame';
import { LetterPickerGrid } from './ui/LetterPickerGrid';
import { SlidingPanel } from './ui/SlidingPanel';

type DrawerPanelId = 'tools' | 'animal' | 'letters';

const CANVAS_WIDTH = 840;
const CANVAS_HEIGHT = 1188;

const COLOR_PALETTE = [
  { id: 'ink', label: 'Noir', hex: '#0F172A' },
  { id: 'blue', label: 'Bleu', hex: '#0284C7' },
  { id: 'red', label: 'Rouge', hex: '#DC2626' },
  { id: 'green', label: 'Vert', hex: '#059669' },
  { id: 'amber', label: 'Jaune', hex: '#D97706' },
  { id: 'orange', label: 'Orange', hex: '#EA580C' },
  { id: 'purple', label: 'Violet', hex: '#7C3AED' },
  { id: 'pink', label: 'Rose', hex: '#DB2777' },
];

const BRUSH_SIZES = [
  { id: 'thin', label: 'Fin', size: 6, dotPx: 6 },
  { id: 'medium', label: 'Moyen', size: 14, dotPx: 11 },
  { id: 'thick', label: 'Épais', size: 24, dotPx: 16 },
];


export interface DrawAnimalsViewProps {
  activityId?: ActivityInstanceId;
  onBack?: () => void;
}

export const DrawAnimalsView: React.FC<DrawAnimalsViewProps> = ({
  activityId,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy, word } = useUiLocale();
  const { speakFrenchAudio } = useSupervisorSpeech();
  const lastModel = useRef<Promise<void> | undefined>(undefined);
  const {
    progress,
    recordPedagogicalEvent,
  } = useProgress();
  const [progressSessionId] = useState(createPedagogicalSessionId);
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
            expectedToolId: 'creative-canvas',
            expectedMode: 'default',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedDrawAnimalsConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedDrawAnimalsConfig;
    }
    return resolveDrawAnimalsConfig(activeCurriculum, undefined, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);

  const enrichmentContext = useMemo(
    () =>
      buildCurriculumEnrichmentContext(activeCurriculum, {
        activityId: config.activityId,
      }),
    [activeCurriculum, config.activityId]
  );
  const scopePrefix = `${config.schoolLevelId}:${config.activityId}`;
  const letters = config.letters;
  const effectiveAudioMode =
    config.usesDynamicEnrichment || config.consumesDynamicCache
      ? audioConfig.mode
      : 'mp3';

  const [letterIdx, setLetterIdx] = useState(0);

  const resolveCurriculumAnimalBaseline = useCallback(
    (letter: ArabicLetter): AlifWordEntry[] | undefined => {
      const rawLocal = activeResources.getCompleteStaticWordsForLetter(letter);
      const lexFiltered = config.allowedLexicalIds
        ? filterWordEntriesByAllowedLexicalIds(
            rawLocal,
            config.allowedLexicalIds,
            activeResources.lexicalCatalog
          )
        : rawLocal;
      const allLocal = lexFiltered.length > 0 ? lexFiltered : rawLocal;
      if (!config.allowedAnimalIds) {
        return (activeResources.hasDeclaredPacks || Boolean(config.allowedLexicalIds)) &&
          allLocal.length > 0
          ? allLocal
          : undefined;
      }
      const catalog = getUnifiedLexicalCatalog(mergedManifest);
      const occs = getCurriculumAnimalOccurrencesForLetter(
        letter.id,
        config.allowedAnimalIds,
        catalog
      );
      if (occs.length === 0) {
        return (activeResources.hasDeclaredPacks || Boolean(config.allowedLexicalIds)) &&
          allLocal.length > 0
          ? allLocal
          : undefined;
      }
      return occs.map((occ) => {
        const existing = allLocal.find((w) => w.arabicWord === occ.arabicText);
        if (existing) return existing;
        return {
          id: occ.id,
          arabicWord: occ.arabicText,
          french: occ.translationFr ?? occ.arabicText,
          translit: occ.translit,
          visual: occ.visualRef?.visual ?? { type: 'story', id: letter.illustrationId },
          letterId: letter.id,
          startsWithLetter: occ.startsWithLetter ?? true,
          source: 'mp3',
        };
      });
    },
    [activeResources, config.allowedAnimalIds, config.allowedLexicalIds, mergedManifest]
  );

  const pickCurriculumLocalSuggestion = useCallback(
    (letter: ArabicLetter, excludeArabic?: string): AlifWordEntry => {
      const baseline = resolveCurriculumAnimalBaseline(letter);
      if (baseline && baseline.length > 0) {
        const filtered = excludeArabic
          ? baseline.filter((e) => e.arabicWord !== excludeArabic)
          : baseline;
        const pool = filtered.length > 0 ? filtered : baseline;
        return pool[Math.floor(Math.random() * pool.length)];
      }
      return pickInitialLocalWordForLetter({
        scope: `${scopePrefix}:${letter.id}`,
        letter,
        manifest: mergedManifest,
        purpose: 'drawing',
        preferAnimalShape: true,
        staticPoolOverride: activeResources.getCompleteStaticWordsForLetter(letter),
      });
    },
    [activeResources, mergedManifest, resolveCurriculumAnimalBaseline, scopePrefix]
  );

  const [currentSuggestion, setCurrentSuggestion] = useState<AlifWordEntry>(() =>
    pickCurriculumLocalSuggestion(letters[0])
  );
  const [isRefreshingSuggestion, setIsRefreshingSuggestion] = useState(false);

  const [openPanel, setOpenPanel] = useState<DrawerPanelId | null>(null);

  const [toolMode, setToolMode] = useState<'pen' | 'eraser'>('pen');
  const [activeColor, setActiveColor] = useState<string>(COLOR_PALETTE[1].hex);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[1].size);
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [finishedRewarded, setFinishedRewarded] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<DrawingStroke | null>(null);
  const isDrawingRef = useRef(false);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const selectionSeqRef = useRef(0);
  const contextEpochRef = useRef(contextEpoch);
  contextEpochRef.current = contextEpoch;
  const prevConfigSignatureRef = useRef<string>(config.configSignature);

  const selectedLetter: ArabicLetter = letters[letterIdx] || letters[0];
  const selectedIndex = Math.max(
    0,
    letters.findIndex((l) => l.id === selectedLetter.id)
  );
  const activeLetterIdRef = useRef<string>(selectedLetter.id);
  activeLetterIdRef.current = selectedLetter.id;

  const localWordsForLetter = useMemo(() => {
    const rawBase = activeResources.getCompleteStaticWordsForLetter(selectedLetter);
    const base = config.allowedLexicalIds
      ? (() => {
          const lex = filterWordEntriesByAllowedLexicalIds(
            rawBase,
            config.allowedLexicalIds,
            activeResources.lexicalCatalog
          );
          return lex.length > 0 ? lex : rawBase;
        })()
      : rawBase;
    if (!config.allowedAnimalIds) return base;
    const occs = getCurriculumAnimalOccurrencesForLetter(
      selectedLetter.id,
      config.allowedAnimalIds,
      getUnifiedLexicalCatalog(mergedManifest)
    );
    if (occs.length === 0) return base;
    const allowedTexts = new Set(occs.map((o) => o.arabicText));
    const filtered = base.filter((w) => allowedTexts.has(w.arabicWord));
    return filtered.length > 0 ? filtered : base;
  }, [activeResources, selectedLetter, mergedManifest, config.allowedAnimalIds, config.allowedLexicalIds]);

  const drawSessionNonceRef = useRef(1);
  useEffect(() => {
    if (isInstanceUnavailable) return;
    drawSessionNonceRef.current += 1;
    recordPedagogicalEvent({
      type: 'activity_started',
      activityId: config.activityId,
      toolId: 'creative-canvas',
      mode: 'default',
      measurable: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.configSignature, isInstanceUnavailable]);

  const shapeGeometry = useMemo(
    () =>
      currentSuggestion.hasExactVisual === false
        ? null
        : currentSuggestion.customOutline ?? getLocalDottedOutlineForVisual(currentSuggestion.visual),
    [currentSuggestion.hasExactVisual, currentSuggestion.customOutline, currentSuggestion.visual]
  );

  const drawingIdentityKey = useMemo(() => {
    const outlineSignature = currentSuggestion.customOutline
      ? `${currentSuggestion.customOutline.paths.join('|')}::${currentSuggestion.customOutline.circles?.length ?? 0}::${currentSuggestion.customOutline.ellipses?.length ?? 0}`
      : '';
    return `${selectedLetter.id}::${currentSuggestion.arabicWord}::${currentSuggestion.visual.type}:${currentSuggestion.visual.id}::${outlineSignature}`;
  }, [
    selectedLetter.id,
    currentSuggestion.arabicWord,
    currentSuggestion.visual,
    currentSuggestion.customOutline,
  ]);
  const prevDrawingKeyRef = useRef<string>(drawingIdentityKey);

  const highlightedClusters = useMemo(
    () => linguisticAdapter.segmentWord(currentSuggestion.arabicWord, selectedLetter.letter),
    [linguisticAdapter, currentSuggestion.arabicWord, selectedLetter.letter]
  );

  const startsWithLetter = Boolean(highlightedClusters[0]?.isTarget);

  const redrawAllStrokes = useCallback((allStrokes: DrawingStroke[]) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !hasActiveCanvasBackingStore(canvas)) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of allStrokes) {
      drawStrokeOnContext(ctx, s);
    }
  }, []);

  useEffect(() => {
    redrawAllStrokes(strokes);
  }, [strokes, redrawAllStrokes]);

  useEffect(() => {
    return () => {
      refreshAbortRef.current?.abort();
      stopSpeech();
    };
  }, []);

  // Switching to MP3 mode aborts any in-flight selection and reverts dynamic suggestions
  // atomically to a local static word (which automatically clears strokes if content changes).
  useEffect(() => {
    if (audioConfig.mode === 'gemini-live') {
      resetLiveServiceCooldown();
      return;
    }
    selectionSeqRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    setIsRefreshingSuggestion(false);
    setCurrentSuggestion((prev) => {
      if (prev.source !== 'gemini-live') return prev;
      stopSpeech();
      return localWordsForLetter[0] || prev;
    });
  }, [audioConfig.mode, localWordsForLetter]);

  const togglePanel = (panel: DrawerPanelId) => {
    setOpenPanel((prev) => (prev === panel ? null : panel));
  };

  const handleClearSheet = useCallback(() => {
    setStrokes([]);
    setFinishedRewarded(false);
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx && hasActiveCanvasBackingStore(canvas)) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  // Automatically clear strokes and undo history whenever the displayed word, letter,
  // or SVG illustration changes (static, cached, or dynamically generated),
  // while preserving active color, brush size, and selected tool.
  useEffect(() => {
    if (prevDrawingKeyRef.current !== drawingIdentityKey) {
      prevDrawingKeyRef.current = drawingIdentityKey;
      handleClearSheet();
    }
  }, [drawingIdentityKey, handleClearSheet]);

  // Clean reset whenever the active curriculum configuration changes
  useEffect(() => {
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    selectionSeqRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    setIsRefreshingSuggestion(false);
    stopSpeech();
    setLetterIdx(0);
    setCurrentSuggestion(pickCurriculumLocalSuggestion(letters[0]));
    handleClearSheet();
  }, [config.configSignature, letters, pickCurriculumLocalSuggestion, handleClearSheet]);

  // Trigger non-blocking background enrichment for ONLY the active letter when online.
  // Background arrivals ONLY enrich the cache for upcoming selections; they NEVER mutate
  // the currently displayed suggestion or clear the child's ongoing drawing.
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

  const playSuggestionAudio = useCallback(
    (entry: AlifWordEntry, onEnd?: () => void) => {
      if (!entryHasAudio(entry)) {
        onEnd?.();
        return;
      }
      playPedagogicalWord(entry, {
        enabled: progress.soundEnabled,
        fallbackPool: localWordsForLetter,
        onEnd,
      });
    },
    [progress.soundEnabled, localWordsForLetter]
  );

  const announceLetterAndSuggestion = useCallback(
    (letter: ArabicLetter, suggestion: AlifWordEntry) => {
      speakArabicText(letter.arabicName, {
        enabled: progress.soundEnabled,
        style: 'letter',
        onEnd: () => {
          if (entryHasAudio(suggestion)) {
            playPedagogicalWord(suggestion, {
              enabled: progress.soundEnabled,
              fallbackPool: activeResources.getCompleteStaticWordsForLetter(letter),
            });
          }
        },
      });
    },
    [activeResources, progress.soundEnabled]
  );

  const selectLetterByIndex = (nextIdx: number, closeAfter = false) => {
    selectionSeqRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
    setIsRefreshingSuggestion(false);
    stopSpeech();

    const normalized = (nextIdx + letters.length) % letters.length;
    const nextLetter = letters[normalized];
    activeLetterIdRef.current = nextLetter.id;
    const nextSuggestion = pickCurriculumLocalSuggestion(nextLetter);

    setLetterIdx(normalized);
    setCurrentSuggestion(nextSuggestion);
    handleClearSheet();
    if (closeAfter) {
      setOpenPanel(null);
    }
    if (nextSuggestion) {
      announceLetterAndSuggestion(nextLetter, nextSuggestion);
    }
  };

  /**
   * Atomically selects the next complete drawing suggestion (word + exact SVG + exact audio)
   * for the currently selected letter, stops any previous audio, and clears the canvas +
   * undo history while keeping brush/color/tool settings intact.
   * Never cancels ongoing background enrichment.
   */
  const handleRefreshSuggestion = useCallback(async () => {
    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    const requestSeq = selectionSeqRef.current + 1;
    selectionSeqRef.current = requestSeq;
    const letterIdAtRequest = selectedLetter.id;
    const epochAtRequest = contextEpochRef.current;
    setIsRefreshingSuggestion(true);

    try {
      const { word } = await fetchNextPedagogicalWord({
        scope: `${scopePrefix}:${selectedLetter.id}`,
        letter: selectedLetter,
        manifest: mergedManifest,
        currentArabicWord: currentSuggestion.arabicWord,
        purpose: 'drawing',
        staticPoolOverride: resolveCurriculumAnimalBaseline(selectedLetter),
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
        const isDifferentIllustration =
          word.id !== currentSuggestion.id ||
          word.arabicWord !== currentSuggestion.arabicWord ||
          word.visual !== currentSuggestion.visual ||
          word.customOutline !== currentSuggestion.customOutline;

        stopSpeech();
        if (isDifferentIllustration) {
          handleClearSheet();
        }
        setCurrentSuggestion(word);
        if (entryHasAudio(word)) {
          playPedagogicalWord(word, {
            enabled: progress.soundEnabled,
            fallbackPool: localWordsForLetter,
          });
        }
      } else {
        playSuggestionAudio(currentSuggestion);
      }
    } finally {
      if (refreshAbortRef.current === controller) {
        refreshAbortRef.current = null;
      }
      if (selectionSeqRef.current === requestSeq) {
        setIsRefreshingSuggestion(false);
      }
    }
  }, [
    selectedLetter,
    mergedManifest,
    currentSuggestion,
    effectiveAudioMode,
    config.allowedLetterIds,
    config.consumesDynamicCache,
    config.usesDynamicEnrichment,
    enrichmentContext,
    resolveCurriculumAnimalBaseline,
    progress.soundEnabled,
    localWordsForLetter,
    playSuggestionAudio,
    handleClearSheet,
    scopePrefix,
  ]);

  const handleUndo = () => {
    if (strokes.length === 0) return;
    playSoundEffect('pop', progress.soundEnabled);
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleFinishDrawing = () => {
    if (strokes.length === 0 || finishedRewarded) return;
    setFinishedRewarded(true);
    playSoundEffect('success', progress.soundEnabled);
    lastModel.current = new Promise(resolve => playSuggestionAudio(currentSuggestion, resolve));
    const resId = buildLexicalId(normalizeAudioText(currentSuggestion.arabicWord));
    recordPedagogicalEvent({
      type: 'exercise_completed',
      activityId: config.activityId,
      toolId: 'creative-canvas',
      mode: 'default',
      resourceId: resId || selectedLetter.id,
      contentType: 'word',
      measurable: false,
      dedupeKey: `${progressSessionId}:draw_done_${config.activityId}_${drawingIdentityKey}_${drawSessionNonceRef.current}`,
    }, config.schoolLevelId, { reward: { stars: config.rewardStars, reason: `Super dessin : ${currentSuggestion.french} !`, masteredLetterId: selectedLetter.id, countGame: true } });
  };

  const getCanvasPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoordinates(event);
    return coords && { x: coords.px, y: coords.py };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (!pt) return;

    isDrawingRef.current = true;
    const effectiveWidth = toolMode === 'eraser' ? Math.max(24, brushSize * 2) : brushSize;
    const stroke: DrawingStroke = {
      mode: toolMode,
      color: activeColor,
      width: effectiveWidth,
      points: [pt],
    };
    activeStrokeRef.current = stroke;

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      drawStrokeOnContext(ctx, stroke);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const pt = getCanvasPoint(e);
    if (!pt) return;

    const stroke = activeStrokeRef.current;
    const prevPt = stroke.points[stroke.points.length - 1];
    stroke.points.push(pt);

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx && prevPt) {
      drawStrokeOnContext(ctx, {
        mode: stroke.mode,
        color: stroke.color,
        width: stroke.width,
        points: [prevPt, pt],
      });
    }
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current || !activeStrokeRef.current) return;
    const completedStroke = activeStrokeRef.current;
    activeStrokeRef.current = null;
    isDrawingRef.current = false;
    setStrokes((prev) => [...prev, completedStroke]);
  };

  const activePanelTitle =
    openPanel === 'tools'
      ? `Outils & Lettre ${selectedLetter.nameFr}`
      : openPanel === 'animal'
      ? startsWithLetter
        ? 'Commence par cette lettre'
        : 'Contient cette lettre'
      : 'Choisir une lettre';

  const canRefresh =
    (effectiveAudioMode === 'gemini-live' && !config.allowedAnimalIds) ||
    localWordsForLetter.length > 1;

  useReportPedagogicalExercise({
    resourceId: buildLexicalId(normalizeAudioText(currentSuggestion.arabicWord)), contentType: 'word', outcome: finishedRewarded ? 'practiced' : undefined,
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
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.drawAnimalsView.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const stageTitle =
    config.activityId === 'draw-animals'
      ? uiTranslate("draw.title", { word: word(currentSuggestion.arabicWord, currentSuggestion.french) })
      : `${config.labelFr} · ${currentSuggestion.french}`;
  const baseSubtitle = `Lettre ${selectedLetter.nameFr} (${selectedLetter.letter}) · ${selectedIndex + 1}/${letters.length}`;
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
            onClick={() => togglePanel('tools')}
            aria-expanded={openPanel === 'tools'}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span
              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
              style={{ backgroundColor: toolMode === 'eraser' ? '#FFFFFF' : activeColor }}
              aria-hidden="true"
            />
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
            <span>{uiTranslate("screens.drawAnimalsView.text002")}</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('animal')}
            aria-label={uiTranslate("screens.drawAnimalsView.text014")}
            aria-expanded={openPanel === 'animal'}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#059669] shrink-0" />
            <span className="hidden sm:inline">{uiTranslate("screens.drawAnimalsView.text003")}</span>
          </button>

          <button
            type="button"
            onClick={() => togglePanel('letters')}
            aria-label={uiTranslate("screens.drawAnimalsView.text015")}
            aria-expanded={openPanel === 'letters'}
            className="min-h-[44px] px-2.5 sm:px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
            <span
              className={`${fontClass} text-base leading-none text-[#B45309]`}
              dir={readingDir}
            >
              {selectedLetter.letter}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleRefreshSuggestion()}
            disabled={isRefreshingSuggestion || !canRefresh}
            aria-label={uiTranslate("screens.drawAnimalsView.text016")}
            title={uiTranslate("screens.drawAnimalsView.text016")}
            className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F0F9FF] hover:border-[#7DD3FC] disabled:opacity-45 text-[#0369A1] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            {isRefreshingSuggestion ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <RefreshCw className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden md:inline">{uiTranslate("screens.drawAnimalsView.text004")}</span>
          </button>

          <button
            type="button"
            onClick={() => playSuggestionAudio(currentSuggestion)}
            disabled={!entryHasAudio(currentSuggestion)}
            aria-label={
              entryHasAudio(currentSuggestion)
                ? uiTranslate("screens.alphabetExplorer.text015", { p0: word(currentSuggestion.arabicWord, currentSuggestion.french) })
                : uiTranslate("screens.alphabetExplorer.text014", { p0: word(currentSuggestion.arabicWord, currentSuggestion.french) })
            }
            title={
              entryHasAudio(currentSuggestion)
                ? uiTranslate("screens.alphabetExplorer.text015", { p0: word(currentSuggestion.arabicWord, currentSuggestion.french) })
                : uiTranslate("screens.drawAnimalsView.text017")
            }
            className="min-h-[44px] px-3 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-[#94A3B8] disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {entryHasAudio(currentSuggestion) ? (
              <Volume2 className="w-4 h-4 shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {entryHasAudio(currentSuggestion) ? uiTranslate("actions.listen") : uiTranslate("screens.drawAnimalsView.text018")}
            </span>
          </button>
        </>
      }
      footer={
        <>
          <button
            type="button"
            onClick={handleUndo}
            disabled={strokes.length === 0}
            className="min-h-[44px] px-2.5 rounded-xl border border-[#CBD5E1] bg-white disabled:opacity-45 inline-flex items-center justify-center gap-2 text-xs font-bold text-[#0F172A]"
          >
            <Undo2 className="w-4 h-4" />{uiTranslate("actions.cancel")}</button>
          <button
            type="button"
            onClick={() => {
              playSoundEffect('pop', progress.soundEnabled);
              handleClearSheet();
            }}
            disabled={strokes.length === 0}
            className="min-h-[44px] px-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-45 inline-flex items-center justify-center gap-2 text-xs font-bold text-[#0F172A]"
          >
            <Trash2 className="w-4 h-4" />{uiTranslate("actions.clear")}</button>
          {finishedRewarded ? (
            <span role="status" className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#ECFDF5] px-2.5 text-xs font-bold text-[#065F46]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <PedagogicalFeedback kind="success" afterModel={lastModel.current} spokenKey="enc_draw_success"
                text={`Bravo ! +${config.rewardStars} étoiles.`} />
            </span>
          ) : (
            <button
              type="button"
              onClick={handleFinishDrawing}
              disabled={strokes.length === 0}
              className="min-h-[44px] px-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-2"
            >
              <Star className="w-4 h-4 fill-white" />{uiTranslate("screens.drawAnimalsView.text005", { p0: config.rewardStars })}</button>
          )}
        </>
      }
    >
      {/* Maximized Virtual A4 Sheet Workspace */}
      <div className="flex-1 min-h-0 bg-[#E2E8F0]/65 px-2 py-2 rounded-2xl sm:rounded-3xl border border-[#CBD5E1] flex flex-col">
        <DrawingFrame format="paper" className="rounded-xl border border-[#CBD5E1] bg-white shadow-sm">
          <div className="absolute top-2 inset-x-3 z-0 flex items-center justify-between gap-2 pointer-events-none">
            <span className="text-xs sm:text-sm font-bold text-[#475569] truncate">
              {word(currentSuggestion.arabicWord, currentSuggestion.french)}
            </span>
            <span
              className={`${fontClass} text-xl sm:text-2xl font-bold text-[#0F172A]/85 shrink-0`}
              dir={readingDir}
            >
              {highlightedClusters.map((part, idx) => (
                <span
                  key={idx}
                  className={
                    part.isTarget
                      ? 'text-[#D97706] underline decoration-2 underline-offset-4'
                      : undefined
                  }
                >
                  {part.cluster}
                </span>
              ))}
            </span>
          </div>

          {shapeGeometry ? (
            <svg
              viewBox="0 0 210 297"
              className="absolute inset-0 w-full h-full pointer-events-none z-0"
              aria-label={uiTranslate("screens.drawAnimalsView.text019", { p0: word(currentSuggestion.arabicWord, currentSuggestion.french) })}
            >
              <g
                fill="none"
                stroke="#64748B"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="2.2 5.4"
              >
                {shapeGeometry.paths.map((d, i) => (
                  <path key={`p-${i}`} d={d} />
                ))}
                {shapeGeometry.circles?.map((c, i) => (
                  <circle key={`c-${i}`} cx={c.cx} cy={c.cy} r={c.r} />
                ))}
                {shapeGeometry.ellipses?.map((el, i) => (
                  <ellipse key={`e-${i}`} cx={el.cx} cy={el.cy} rx={el.rx} ry={el.ry} />
                ))}
              </g>
            </svg>
          ) : (
            <>
              {/* Non-intrusive reference card in top-left for objects/fruits/nature */}
              <div
                className="absolute top-10 left-3 z-0 w-14 h-14 sm:w-16 sm:h-16 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/90 p-1.5 flex items-center justify-center pointer-events-none"
                aria-hidden="true"
              >
                <WordVisual visual={currentSuggestion.visual} className="w-full h-full" />
              </div>
              {/* Gentle centered tracing watermark */}
              <div
                className="absolute inset-0 z-0 flex items-center justify-center pointer-events-none opacity-[0.18] p-12"
                aria-label={uiTranslate("screens.drawAnimalsView.text020", { p0: word(currentSuggestion.arabicWord, currentSuggestion.french) })}
              >
                <WordVisual visual={currentSuggestion.visual} className="w-48 h-48 sm:w-64 sm:h-64" />
              </div>
            </>
          )}

          <DrawingSurface
            ref={canvasRef}
            width={CANVAS_WIDTH}
            height={CANVAS_HEIGHT}
            aria-label={uiTranslate("screens.drawAnimalsView.text021")}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerEnd={handlePointerUp}
            className={`absolute inset-0 h-full w-full ${
              toolMode === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
            }`}
          />
        </DrawingFrame>
      </div>

      <SlidingPanel
        isOpen={openPanel !== null}
        onClose={() => setOpenPanel(null)}
        title={activePanelTitle}
        placement="bottom-md-right"
        widthClass="md:w-[410px]"
      >
        <div className="space-y-4">
          {/* Quick Switcher inside Drawer */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F1F5F9]">
            {(
              [
                { id: 'tools', label: 'Outils' },
                { id: 'animal', label: 'Mot & Dessin' },
                { id: 'letters', label: `${letters.length} lettres` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setOpenPanel(tab.id);
                }}
                className={`min-h-[42px] px-2 rounded-lg text-xs font-bold transition-colors truncate ${
                  openPanel === tab.id
                    ? 'bg-white text-[#0284C7] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {uiLegacy(tab.label)}
              </button>
            ))}
          </div>

          {openPanel === 'tools' && (
            <div className="space-y-4">
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      speakArabicText(selectedLetter.arabicName, {
                        enabled: progress.soundEnabled,
                        style: 'letter',
                      })
                    }
                    className={`w-12 h-12 rounded-xl bg-white border-2 border-[#F59E0B] flex items-center justify-center ${fontClass} text-3xl font-bold text-[#B45309] shrink-0`}
                    dir={readingDir}
                  >
                    {selectedLetter.letter}
                  </button>
                  <div>
                    <div className="text-sm font-bold text-[#0F172A]">
                      {uiLegacy(selectedLetter.nameFr)}
                    </div>
                    <div className="text-xs text-[#92400E]">{uiTranslate("screens.drawAnimalsView.text006", { p0: selectedLetter.phonetic })}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    speakArabicText(selectedLetter.arabicName, {
                      enabled: progress.soundEnabled,
                      style: 'letter',
                    })
                  }
                  className="min-h-[44px] px-3 rounded-xl bg-white border border-[#FDE68A] text-[#92400E] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4" />{uiTranslate("actions.listen")}</button>
              </div>

              <div>
                <p className="text-xs font-bold text-[#64748B] mb-2">{uiTranslate("screens.drawAnimalsView.text007")}</p>
                <div className="grid grid-cols-4 gap-2">
                  {COLOR_PALETTE.map((c) => {
                    const isActive = toolMode === 'pen' && activeColor === c.hex;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setActiveColor(c.hex);
                          setToolMode('pen');
                        }}
                        className={`min-h-[46px] px-2 rounded-xl border-2 flex items-center justify-center gap-1.5 text-xs font-bold transition-transform ${
                          isActive
                            ? 'border-[#0F172A] scale-[1.03] bg-[#F8FAFC] text-[#0F172A]'
                            : 'border-[#E2E8F0] text-[#475569]'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span className="truncate">{uiLegacy(c.label)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-[#64748B] mb-2">{uiTranslate("screens.drawAnimalsView.text008")}</p>
                <div className="grid grid-cols-3 gap-2">
                  {BRUSH_SIZES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBrushSize(b.size)}
                      className={`min-h-[44px] px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold ${
                        brushSize === b.size
                          ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]'
                      }`}
                    >
                      <span
                        className="rounded-full bg-current shrink-0"
                        style={{ width: b.dotPx, height: b.dotPx }}
                      />
                      <span>{uiLegacy(b.label)}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setToolMode('pen')}
                  className={`min-h-[46px] px-3 rounded-xl border inline-flex items-center justify-center gap-2 text-sm font-bold ${
                    toolMode === 'pen'
                      ? 'bg-[#0284C7] border-[#0284C7] text-white'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A]'
                  }`}
                >
                  <PenTool className="w-4 h-4" />{uiTranslate("screens.drawAnimalsView.text009")}</button>
                <button
                  type="button"
                  onClick={() => setToolMode('eraser')}
                  className={`min-h-[46px] px-3 rounded-xl border inline-flex items-center justify-center gap-2 text-sm font-bold ${
                    toolMode === 'eraser'
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#0F172A]'
                  }`}
                >
                  <Eraser className="w-4 h-4" />{uiTranslate("screens.drawAnimalsView.text010")}</button>
              </div>

              {!finishedRewarded && (
                <button
                  type="button"
                  onClick={handleFinishDrawing}
                  disabled={strokes.length === 0}
                  className="w-full min-h-[50px] px-4 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-45 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
                >
                  <Star className="w-4 h-4 fill-white" />{uiTranslate("screens.drawAnimalsView.text005", { p0: config.rewardStars })}</button>
              )}

              <button
                type="button"
                onClick={() =>
                  speakFrenchAudio('inst_draw_animals', { enabled: progress.soundEnabled })
                }
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                <span>{uiTranslate("screens.drawAnimalsView.text011")}</span>
              </button>
            </div>
          )}

          {openPanel === 'animal' && (
            <div className="space-y-4">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 flex items-center gap-3">
                <div className="w-16 h-16 rounded-xl bg-white border border-[#E2E8F0] p-1.5 flex items-center justify-center shrink-0">
                  <WordVisual
                    visual={currentSuggestion.visual}
                    customOutline={currentSuggestion.customOutline}
                    className="w-full h-full"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-lg font-bold text-[#0F172A] truncate">
                    {word(currentSuggestion.arabicWord, currentSuggestion.french)}
                  </div>
                  {currentSuggestion.translit ? (
                    <div className="text-xs font-medium text-[#64748B]">
                      {currentSuggestion.translit}
                    </div>
                  ) : currentSuggestion.customOutline ? (
                    <div className="text-[11px] font-semibold text-[#0284C7]">
                      {entryHasAudio(currentSuggestion)
                        ? uiTranslate("screens.drawAnimalsView.text022")
                        : uiTranslate("screens.drawAnimalsView.text023")}
                    </div>
                  ) : currentSuggestion.source === 'gemini-live' ? (
                    <div className="text-[11px] font-semibold text-[#0284C7]">
                      {entryHasAudio(currentSuggestion)
                        ? uiTranslate("screens.drawAnimalsView.text024")
                        : uiTranslate("screens.drawAnimalsView.text025")}
                    </div>
                  ) : null}
                </div>
                <div
                  className={`${fontClass} text-3xl sm:text-4xl font-bold text-[#0F172A] shrink-0`}
                  dir={readingDir}
                >
                  {highlightedClusters.map((part, idx) => (
                    <span
                      key={idx}
                      className={
                        part.isTarget
                          ? 'text-[#D97706] underline decoration-2 underline-offset-8'
                          : undefined
                      }
                    >
                      {part.cluster}
                    </span>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => playSuggestionAudio(currentSuggestion)}
                disabled={!entryHasAudio(currentSuggestion)}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-[#94A3B8] disabled:cursor-not-allowed text-white text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                {entryHasAudio(currentSuggestion) ? (
                  <>
                    <Volume2 className="w-5 h-5" />
                    {uiTranslate("draw.listenWord", { word: word(currentSuggestion.arabicWord, currentSuggestion.french) })}
                  </>
                ) : (
                  <>
                    <VolumeX className="w-5 h-5" />
                    {uiTranslate("draw.pendingAudio", { word: word(currentSuggestion.arabicWord, currentSuggestion.french) })}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleRefreshSuggestion()}
                disabled={isRefreshingSuggestion || !canRefresh}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] disabled:opacity-50 text-[#0F172A] text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                {isRefreshingSuggestion ? (
                  <Loader2 className="w-4 h-4 text-[#0284C7] animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 text-[#0284C7]" />
                )}
                <span>{uiTranslate("screens.drawAnimalsView.text012")}</span>
              </button>
              <p className="text-[11px] text-[#64748B] text-center">{uiTranslate("screens.drawAnimalsView.text013", { p0: selectedLetter.nameFr })}</p>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => selectLetterByIndex(letterIdx - 1)}
                  className="min-h-[46px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" />{uiTranslate("actions.previousFeminine")}</button>
                <button
                  type="button"
                  onClick={() => selectLetterByIndex(letterIdx + 1)}
                  className="min-h-[46px] px-3 rounded-xl bg-white border border-[#CBD5E1] text-xs font-bold text-[#0F172A] inline-flex items-center justify-center gap-1"
                >{uiTranslate("actions.nextFeminine")}<ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {openPanel === 'letters' && (
            <LetterPickerGrid
              selectedId={selectedLetter.id}
              completedIds={progress.masteredLetterIds}
              letters={letters}
              onSelect={(_, idx) => selectLetterByIndex(idx, true)}
            />
          )}
        </div>
      </SlidingPanel>
    </ActivityStage>
  );
};
