import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { PedagogicalFeedback, useSupervisorSpeech } from '../ui/SupervisorContext';
import { useReportPedagogicalExercise } from '../../curriculum/ActivePedagogyContext';
import { createPedagogicalSessionId } from '../../curriculum/progressionService';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Grid2x2,
  Play,
  Star,
  Volume2,
} from 'lucide-react';
import { ArabicLetter } from '../../data/arabicCurriculum';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import {
  resolveCalligraphyConfig,
  resolveToolInstanceConfig,
  type ResolvedCalligraphyConfig,
} from '../../curriculum/activityConfig';
import type { ActivityInstanceId } from '../../curriculum/types';
import {
  playSoundEffect,
  speakArabicText,
  stopSpeech,
} from '../../utils/soundEngine';
import { DrawingSurface } from '../ui/DrawingSurface';
import { useGuidedTrace } from '../ui/useGuidedTrace';
import { drawStrokeOnContext, getCanvasCoordinates } from '../ui/drawingInk';
import { ActivityStage } from '../ui/ActivityStage';
import { SlidingPanel } from '../ui/SlidingPanel';
import { DrawingFrame } from '../ui/DrawingFrame';
import { DrawingOptions } from '../ui/DrawingOptions';
import { LetterPickerGrid } from '../ui/LetterPickerGrid';
import {
  createManagedTimerGroup,
  hasActiveCanvasBackingStore,
  type ManagedTimerGroup,
} from '../../utils/canvasLifecycle';

interface CalligraphyTraceGameProps {
  activityId?: ActivityInstanceId;
  initialLetterId?: string;
  onBack: () => void;
}

const INK_COLORS = [
  { id: 'cobalt', label: 'Bleu Cobalt', hex: '#0284C7' },
  { id: 'amber', label: 'Or Solaire', hex: '#D97706' },
  { id: 'emerald', label: 'Émeraude', hex: '#059669' },
];

export const CalligraphyTraceGame: React.FC<CalligraphyTraceGameProps> = ({
  activityId,
  initialLetterId,
  onBack,
}) => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { speakFrenchAudio } = useSupervisorSpeech();
  const {
    progress,
    recordPedagogicalEvent,
  } = useProgress();
  const [progressSessionId] = useState(createPedagogicalSessionId);
  const { activeCurriculum, activeLanguage, activeResources } = useCurriculum();

  const instanceResolution = useMemo(
    () =>
      activityId
        ? resolveToolInstanceConfig(activeCurriculum, activityId, {
            resources: activeResources,
            expectedToolId: 'writing-slate',
            expectedMode: 'isolated-trace',
          })
        : null,
    [activeCurriculum, activeResources, activityId]
  );

  const isInstanceUnavailable =
    Boolean(activityId) &&
    (!instanceResolution || !instanceResolution.ok || !instanceResolution.config.enabled);

  const config: ResolvedCalligraphyConfig = useMemo(() => {
    if (instanceResolution?.ok) {
      return instanceResolution.config as ResolvedCalligraphyConfig;
    }
    return resolveCalligraphyConfig(activeCurriculum, undefined, activeResources);
  }, [instanceResolution, activeCurriculum, activeResources]);
  const letters = config.letters;

  const initialIdx = Math.max(
    0,
    letters.findIndex((l) => l.id === initialLetterId)
  );
  const [letterIdx, setLetterIdx] = useState(initialIdx);
  const [inkHex, setInkHex] = useState(INK_COLORS[0].hex);
  const [completed, setCompleted] = useState(false);
  const [isAnimatingDemo, setIsAnimatingDemo] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const demoTimersRef = useRef<ManagedTimerGroup | null>(null);
  const completedRef = useRef(false);
  const lastModel = useRef<Promise<void> | undefined>(undefined);
  const prevConfigSignatureRef = useRef<string>(config.configSignature);
  const calNonceRef = useRef(1);

  const currentLetter: ArabicLetter = letters[letterIdx] || letters[0];
  const selectedIndex = Math.max(
    0,
    letters.findIndex((l) => l.id === currentLetter.id)
  );

  const trace = useGuidedTrace(currentLetter.tracePoints, currentLetter.traceDots, 13);
  const { hitWaypoints, reset: resetTrace } = trace;
  const allTargets = [
    ...currentLetter.tracePoints,
    ...(currentLetter.traceDots || []),
  ];

  const clearSlate = useCallback(() => {
    calNonceRef.current += 1;
    const canvas = canvasRef.current;
    if (canvas && hasActiveCanvasBackingStore(canvas)) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    resetTrace();
    demoTimersRef.current?.clearAll();
    setIsAnimatingDemo(false);
    setCompleted(false);
    completedRef.current = false;
    isDrawingRef.current = false;
    lastPointRef.current = null;
  }, [resetTrace]);

  useLayoutEffect(() => {
    clearSlate();
  }, [letterIdx, clearSlate]);

  useEffect(() => {
    if (isInstanceUnavailable) return;
    recordPedagogicalEvent({
      type: 'activity_started',
      activityId: config.activityId,
      toolId: 'writing-slate',
      mode: 'isolated-trace',
      measurable: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.configSignature, isInstanceUnavailable]);

  // Clean reset whenever active curriculum configuration changes
  useEffect(() => {
    if (prevConfigSignatureRef.current === config.configSignature) return;
    prevConfigSignatureRef.current = config.configSignature;
    demoTimersRef.current?.clearAll();
    setIsAnimatingDemo(false);
    stopSpeech();
    const targetIdx = initialLetterId
      ? Math.max(0, letters.findIndex((l) => l.id === initialLetterId))
      : 0;
    setLetterIdx(targetIdx);
    clearSlate();
  }, [config.configSignature, clearSlate, initialLetterId, letters]);

  useEffect(() => {
    if (!initialLetterId) return;
    const foundIdx = letters.findIndex((l) => l.id === initialLetterId);
    if (foundIdx >= 0) {
      setLetterIdx(foundIdx);
    }
  }, [initialLetterId, letters]);

  useEffect(() => {
    const timers = createManagedTimerGroup();
    demoTimersRef.current = timers;
    return () => {
      timers.dispose();
      if (demoTimersRef.current === timers) {
        demoTimersRef.current = null;
      }
      stopSpeech();
    };
  }, []);

  const triggerCompletion = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setCompleted(true);
    playSoundEffect('success', progress.soundEnabled);
    lastModel.current = new Promise(resolve => speakArabicText(currentLetter.arabicName, {
      enabled: progress.soundEnabled, style: 'letter', onEnd: resolve, onError: () => resolve(),
    }));
    recordPedagogicalEvent({
      type: 'exercise_completed',
      activityId: config.activityId,
      toolId: 'writing-slate',
      mode: 'isolated-trace',
      resourceId: currentLetter.id,
      contentType: 'letter',
      measurable: false,
      dedupeKey: `${progressSessionId}:cal_ex_${config.activityId}_${currentLetter.id}_${calNonceRef.current}`,
    }, config.schoolLevelId, { reward: { stars: config.rewardStars, reason: `Tracé réussi pour ${currentLetter.nameFr} !`, masteredLetterId: currentLetter.id, countGame: true } });
  };


  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = getCanvasCoordinates(e);
    if (isAnimatingDemo || completedRef.current) return;
    if (!coords) return;
    isDrawingRef.current = true;
    lastPointRef.current = { x: coords.px, y: coords.py };

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      drawStrokeOnContext(ctx, { mode: 'pen', color: inkHex, width: 20, points: [{ x: coords.px, y: coords.py }] });
    }
    trace.begin(coords.normX, coords.normY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const coords = getCanvasCoordinates(e);
    if (!coords) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && lastPointRef.current) {
      drawStrokeOnContext(ctx, {
        mode: 'pen', color: inkHex, width: 20, points: [lastPointRef.current, { x: coords.px, y: coords.py }],
      });
    }

    lastPointRef.current = { x: coords.px, y: coords.py };
    trace.move(coords.normX, coords.normY);
  };

  const finishPointer = (cancelled: boolean) => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
    if (trace.finish(cancelled)) triggerCompletion();
  };

  const playDemoStroke = () => {
    if (isAnimatingDemo) return;
    clearSlate();
    setIsAnimatingDemo(true);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const timers = demoTimersRef.current;
    if (!canvas || !ctx || !hasActiveCanvasBackingStore(canvas) || !timers || timers.isDisposed()) {
      setIsAnimatingDemo(false);
      return;
    }

    const pts = currentLetter.tracePoints;
    let step = 0;

    let intervalId: number | null = null;
    intervalId = timers.setInterval(() => {
      if (!hasActiveCanvasBackingStore(canvas)) {
        timers.clearAll();
        setIsAnimatingDemo(false);
        return;
      }
      if (step >= pts.length - 1) {
        if (currentLetter.traceDots) {
          currentLetter.traceDots.forEach((d) => {
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.arc((d.x / 100) * canvas.width, (d.y / 100) * canvas.height, 10, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        timers.clearInterval(intervalId);
        timers.setTimeout(() => {
          setIsAnimatingDemo(false);
        }, 700);
        return;
      }

      const p1 = pts[step];
      const p2 = pts[step + 1];
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo((p1.x / 100) * canvas.width, (p1.y / 100) * canvas.height);
      ctx.lineTo((p2.x / 100) * canvas.width, (p2.y / 100) * canvas.height);
      ctx.stroke();
      step += 1;
    }, 240);
  };

  const hitCount = hitWaypoints.filter(Boolean).length;
  const percentDone =
    allTargets.length > 0 ? Math.min(trace.complete() ? 100 : 99, Math.round((hitCount / allTargets.length) * 100)) : 0;

  useReportPedagogicalExercise({
    resourceId: currentLetter.id, contentType: 'letter', interaction: 'isolated-trace', outcome: completed ? 'practiced' : undefined,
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
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">{uiTranslate("screens.calligraphyTraceGame.text001")}</p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{uiLegacy(errorMessage)}</p>
        </div>
      </ActivityStage>
    );
  }

  const baseSubtitle = `${currentLetter.nameFr} (${selectedIndex + 1}/${letters.length})`;
  const stageSubtitle = config.descriptionFr
    ? `${config.descriptionFr} · ${baseSubtitle}`
    : baseSubtitle;

  return (
    <ActivityStage
      title={uiLegacy(config.labelFr)}
      subtitle={stageSubtitle}
      onBack={onBack}
      actions={
        <>
          <button
            type="button"
            onClick={() => setLetterIdx((i) => (i - 1 + letters.length) % letters.length)}
            aria-label={uiTranslate("screens.calligraphyTraceGame.text006")}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] active:scale-[0.97]"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setIsPickerOpen(true)}
            className="min-h-[44px] px-3 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] hover:bg-[#BAE6FD]/60 text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98]"
          >
            <Grid2x2 className="w-4 h-4 shrink-0" />
            <span>{uiTranslate("screens.alphabetExplorer.text002", { p0: letters.length })}</span>
          </button>

          <button
            type="button"
            onClick={() => setLetterIdx((i) => (i + 1) % letters.length)}
            aria-label={uiTranslate("screens.calligraphyTraceGame.text007")}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] active:scale-[0.97]"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      }
      footer={
        <>
          <DrawingOptions>
            {INK_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setInkHex(c.hex)}
                title={uiLegacy(c.label)}
                aria-label={uiLegacy(c.label)}
                aria-pressed={inkHex === c.hex}
                className={`h-11 w-11 rounded-xl border-2 ${
                  inkHex === c.hex ? 'border-[#0F172A]' : 'border-white'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </DrawingOptions>
          <button
            type="button"
            onClick={playDemoStroke}
            disabled={isAnimatingDemo}
            className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Play className="w-4 h-4 text-[#D97706]" />
            <span>{uiTranslate("screens.calligraphyTraceGame.text002")}</span>
          </button>
          <button
            type="button"
            onClick={clearSlate}
            className="min-h-[44px] inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Eraser className="w-4 h-4" />
            <span>{uiTranslate("actions.clear")}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              speakArabicText(currentLetter.arabicName, {
                enabled: progress.soundEnabled,
                style: 'letter',
              })
            }
            className="min-h-[44px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-bold active:scale-[0.98]"
          >
            <Volume2 className="w-4 h-4" />{uiTranslate("actions.listen")}</button>
        </>
      }
    >
      <div className="flex flex-1 flex-col gap-2">
        {/* Interactive Canvas Slate */}
        <div className="flex flex-1 flex-col rounded-3xl border border-[#E2E8F0] bg-white p-2.5 sm:p-4">
          <DrawingFrame className="rounded-2xl border-2 border-[#CBD5E1] bg-[#F8FAFC]">
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#CBD5E1] pointer-events-none" />
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-[#E2E8F0] pointer-events-none" />

            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
              aria-hidden="true"
            >
              <span
                dir={activeLanguage.writingDirection}
                className={`${activeLanguage.typography.fontClass} text-[56cqw] leading-none text-[#CBD5E1]/55`}
              >
                {currentLetter.letter}
              </span>
            </div>

            <svg
              viewBox="0 0 100 100"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              {currentLetter.tracePoints.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#94A3B8"
                  strokeWidth="1.2"
                  strokeDasharray="2 2"
                  points={currentLetter.tracePoints.map((p) => `${p.x},${p.y}`).join(' ')}
                />
              )}
              {allTargets.map((pt, i) => {
                const isHit = hitWaypoints[i];
                const isStart = i === 0;
                return (
                  <circle
                    key={i}
                    cx={pt.x}
                    cy={pt.y}
                    r={isStart ? 3.5 : 2.5}
                    fill={isHit ? '#059669' : isStart ? '#D97706' : '#CBD5E1'}
                    stroke="#FFFFFF"
                    strokeWidth="0.9"
                  />
                );
              })}
            </svg>

            <DrawingSurface
              ref={canvasRef}
              aria-label={uiTranslate("screens.calligraphyTraceGame.text008")}
              width={600}
              height={600}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerEnd={() => finishPointer(false)}
              onPointerAbort={() => finishPointer(true)}
              className="absolute inset-0 h-full w-full cursor-crosshair"
            />
          </DrawingFrame>
        </div>

        {completed ? (
          <>
            <PedagogicalFeedback kind="success" afterModel={lastModel.current} spokenKey="bravo"
              messageKey="feedback.tracePassed" values={{ count: config.rewardStars }}
              text={`Bravo ! +${config.rewardStars} étoiles gagnées.`} />
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <CheckCircle2 aria-label={uiTranslate("screens.calligraphyTraceGame.text009")} className="w-5 h-5 text-[#059669] shrink-0" />
              <button
                type="button"
                onClick={() => setLetterIdx((i) => (i + 1) % letters.length)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
              >{uiTranslate("actions.nextFeminine")}</button>
              <button
                type="button"
                onClick={clearSlate}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-bold hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
              >{uiTranslate("actions.restart")}</button>
            </div>
          </>
        ) : (
          <details className="shrink-0 rounded-2xl border border-[#E2E8F0] bg-white px-3">
            <summary className="min-h-[44px] cursor-pointer py-3 text-xs font-bold text-[#334155]">{uiTranslate("screens.calligraphyTraceGame.text003", { p0: percentDone })}<span role="progressbar" aria-label={uiTranslate("screens.calligraphyTraceGame.text010")} aria-valuenow={percentDone}
                className="ml-2 inline-block h-1 w-16 overflow-hidden rounded-full bg-[#E2E8F0] align-middle">
                <span className="block h-full origin-left bg-[#059669] transition-transform duration-150"
                  style={{ transform: `scaleX(${percentDone / 100})` }} />
              </span>
            </summary>
            <div className="space-y-2 pb-3 text-xs text-[#475569]">
              <p className="font-semibold">{uiTranslate("screens.calligraphyTraceGame.text004", { p0: currentLetter.nameFr, p1: currentLetter.phonetic })}</p>
              <p>{uiLegacy(currentLetter.tipFr)}</p>
              <button
                type="button"
                onClick={() =>
                  speakFrenchAudio('inst_calligraphy', { enabled: progress.soundEnabled })
                }
                className="w-full p-3 rounded-2xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] text-xs font-semibold text-[#92400E] flex items-center justify-between gap-2 text-left transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Star className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>{uiTranslate("screens.calligraphyTraceGame.text005")}</span>
                </span>
                <Volume2 className="w-4 h-4 text-[#D97706] shrink-0" />
              </button>
            </div>
          </details>
        )}
      </div>

      <SlidingPanel
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        title={uiTranslate("screens.drawAnimalsView.text015")}
        subtitle={uiTranslate("screens.calligraphyTraceGame.text011", { p0: letters.length })}
        placement="bottom-md-right"
        widthClass="md:w-[420px]"
      >
        <LetterPickerGrid
          selectedId={currentLetter.id}
          completedIds={progress.masteredLetterIds}
          showFilterTabs
          letters={letters}
          onSelect={(_, index) => {
            setLetterIdx(index);
            setIsPickerOpen(false);
          }}
        />
      </SlidingPanel>
    </ActivityStage>
  );
};
