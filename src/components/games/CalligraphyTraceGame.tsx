import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  speakFrenchAudio,
  speakFrenchBravo,
  stopSpeech,
} from '../../utils/soundEngine';
import { ActivityStage } from '../ui/ActivityStage';
import { SlidingPanel } from '../ui/SlidingPanel';
import { EdgePullHandle } from '../ui/EdgePullHandle';
import { LetterPickerGrid } from '../ui/LetterPickerGrid';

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
  const {
    progress,
    awardStars,
    markLetterMastered,
    incrementGamesPlayed,
    recordPedagogicalEvent,
  } = useProgress();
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
  const [hitWaypoints, setHitWaypoints] = useState<boolean[]>([]);
  const [completed, setCompleted] = useState(false);
  const [isAnimatingDemo, setIsAnimatingDemo] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const prevConfigSignatureRef = useRef<string>(config.configSignature);
  const calNonceRef = useRef(1);

  const currentLetter: ArabicLetter = letters[letterIdx] || letters[0];
  const selectedIndex = Math.max(
    0,
    letters.findIndex((l) => l.id === currentLetter.id)
  );

  const allTargets = [
    ...currentLetter.tracePoints,
    ...(currentLetter.traceDots || []),
  ];

  const clearSlate = useCallback(() => {
    calNonceRef.current += 1;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    setHitWaypoints(new Array(allTargets.length).fill(false));
    setCompleted(false);
    completedRef.current = false;
    isDrawingRef.current = false;
    lastPointRef.current = null;
  }, [allTargets.length]);

  useEffect(() => {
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
    if (demoTimerRef.current) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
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
    return () => {
      if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
      stopSpeech();
    };
  }, []);

  const getRelativeCoords = (
    e: React.PointerEvent<HTMLCanvasElement>
  ): { px: number; py: number; normX: number; normY: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;
    const normX = ((e.clientX - rect.left) / rect.width) * 100;
    const normY = ((e.clientY - rect.top) / rect.height) * 100;
    return { px, py, normX, normY };
  };

  const checkWaypoints = (normX: number, normY: number) => {
    if (completedRef.current) return;
    setHitWaypoints((prev) => {
      let changed = false;
      const next = prev.map((alreadyHit, i) => {
        if (alreadyHit) return true;
        const pt = allTargets[i];
        if (!pt) return false;
        const dist = Math.hypot(normX - pt.x, normY - pt.y);
        if (dist <= 13) {
          changed = true;
          return true;
        }
        return false;
      });

      if (changed) {
        const hitCount = next.filter(Boolean).length;
        const threshold = Math.max(1, Math.ceil(allTargets.length * 0.75));
        if (!completedRef.current && hitCount >= threshold) {
          completedRef.current = true;
          setCompleted(true);
          playSoundEffect('success', progress.soundEnabled);
          speakArabicText(currentLetter.arabicName, {
            enabled: progress.soundEnabled,
            style: 'letter',
            onEnd: () => {
              speakFrenchBravo({ enabled: progress.soundEnabled });
            },
          });
          awardStars(config.rewardStars, `Tracé réussi pour ${currentLetter.nameFr} !`);
          markLetterMastered(currentLetter.id);
          incrementGamesPlayed();
          recordPedagogicalEvent({
            type: 'exercise_completed',
            activityId: config.activityId,
            toolId: 'writing-slate',
            mode: 'isolated-trace',
            resourceId: currentLetter.id,
            contentType: 'letter',
            measurable: false,
            dedupeKey: `cal_ex_${config.activityId}_${currentLetter.id}_${calNonceRef.current}`,
          });
        }
      }
      return changed ? next : prev;
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const coords = getRelativeCoords(e);
    if (!coords) return;
    isDrawingRef.current = true;
    lastPointRef.current = { x: coords.px, y: coords.py };

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkHex;
      ctx.beginPath();
      ctx.arc(coords.px, coords.py, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    checkWaypoints(coords.normX, coords.normY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const coords = getRelativeCoords(e);
    if (!coords) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && lastPointRef.current) {
      ctx.strokeStyle = inkHex;
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(coords.px, coords.py);
      ctx.stroke();
    }

    lastPointRef.current = { x: coords.px, y: coords.py };
    checkWaypoints(coords.normX, coords.normY);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const playDemoStroke = () => {
    if (isAnimatingDemo) return;
    clearSlate();
    setIsAnimatingDemo(true);
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      setIsAnimatingDemo(false);
      return;
    }

    const pts = currentLetter.tracePoints;
    let step = 0;

    demoTimerRef.current = window.setInterval(() => {
      if (step >= pts.length - 1) {
        if (currentLetter.traceDots) {
          currentLetter.traceDots.forEach((d) => {
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.arc((d.x / 100) * canvas.width, (d.y / 100) * canvas.height, 10, 0, Math.PI * 2);
            ctx.fill();
          });
        }
        if (demoTimerRef.current) window.clearInterval(demoTimerRef.current);
        window.setTimeout(() => {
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
    allTargets.length > 0 ? Math.min(100, Math.round((hitCount / allTargets.length) * 100)) : 0;

  if (isInstanceUnavailable) {
    const errorMessage =
      instanceResolution && !instanceResolution.ok
        ? instanceResolution.message
        : `L'instance « ${activityId} » est désactivée ou indisponible dans ce programme.`;
    return (
      <ActivityStage
        title="Activité indisponible"
        subtitle={errorMessage}
        onBack={onBack}
        backLabel="Jeux"
      >
        <div className="flex-1 min-h-0 bg-white border border-[#E2E8F0] rounded-2xl sm:rounded-3xl p-6 flex flex-col items-center justify-center text-center gap-3">
          <p className="text-base sm:text-lg font-bold text-[#0F172A]">
            Cet atelier de calligraphie n’est pas disponible actuellement.
          </p>
          <p className="text-xs sm:text-sm text-[#64748B] max-w-md">{errorMessage}</p>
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
      title={config.labelFr}
      subtitle={stageSubtitle}
      onBack={onBack}
      backLabel="Jeux"
      actions={
        <>
          <button
            type="button"
            onClick={() => setLetterIdx((i) => (i - 1 + letters.length) % letters.length)}
            aria-label="Lettre précédente"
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
            <span>{letters.length} lettres</span>
          </button>

          <button
            type="button"
            onClick={() => setLetterIdx((i) => (i + 1) % letters.length)}
            aria-label="Lettre suivante"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F1F5F9] text-[#0F172A] active:scale-[0.97]"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      }
    >
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-3 items-stretch">
        {/* Interactive Canvas Slate */}
        <div className="md:col-span-7 bg-white border border-[#E2E8F0] rounded-3xl p-2.5 sm:p-4 flex flex-col justify-between min-h-0">
          <div className="flex-1 min-h-0 flex items-center justify-center">
            <div className="relative aspect-square w-[min(100%,calc(100dvh-235px))] md:w-[min(100%,calc(100dvh-210px))] max-w-[390px] rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] overflow-hidden select-none touch-none">
              <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#CBD5E1] pointer-events-none" />
              <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-[#E2E8F0] pointer-events-none" />

              <div
                className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
                aria-hidden="true"
              >
                <span
                  dir={activeLanguage.writingDirection}
                  className={`${activeLanguage.typography.fontClass} text-[180px] sm:text-[220px] leading-none text-[#CBD5E1]/55`}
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

              <canvas
                ref={canvasRef}
                width={600}
                height={600}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="relative z-10 w-full h-full cursor-crosshair touch-none"
              />
            </div>
          </div>

          {/* Slate Toolbar */}
          <div className="shrink-0 flex items-center justify-between gap-2 pt-2.5 mt-2 border-t border-[#E2E8F0]">
            <div className="flex items-center gap-2">
              {INK_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setInkHex(c.hex)}
                  title={c.label}
                  aria-label={c.label}
                  className={`w-10 h-10 rounded-xl border-2 transition-transform ${
                    inkHex === c.hex ? 'border-[#0F172A] scale-110' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={playDemoStroke}
                disabled={isAnimatingDemo}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Play className="w-4 h-4 text-[#D97706]" />
                <span>Modèle</span>
              </button>
              <button
                type="button"
                onClick={clearSlate}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold transition-colors whitespace-nowrap"
              >
                <Eraser className="w-4 h-4" />
                <span>Effacer</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Info & Feedback Card */}
        <div className="md:col-span-5 bg-white border border-[#E2E8F0] rounded-3xl p-3.5 sm:p-5 flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#64748B]">
                  Son [{currentLetter.phonetic}]
                </p>
                <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A] truncate">
                  {currentLetter.nameFr}
                </h2>
              </div>

              <button
                type="button"
                onClick={() =>
                  speakArabicText(currentLetter.arabicName, {
                    enabled: progress.soundEnabled,
                    style: 'letter',
                  })
                }
                className="min-h-[48px] inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 active:scale-[0.98]"
              >
                <Volume2 className="w-5 h-5" />
                Écouter
              </button>
            </div>

            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              {currentLetter.tipFr}
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs font-bold text-[#334155] mb-1.5 tabular-nums">
                <span>Tracé guidé</span>
                <span>{percentDone}%</span>
              </div>
              <div className="w-full h-3 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#059669] transition-transform duration-150 origin-left"
                  style={{ transform: `scaleX(${percentDone / 100})` }}
                />
              </div>
            </div>

            {completed ? (
              <div className="p-3 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] space-y-2.5">
                <div className="flex items-center gap-2 text-[#065F46] font-bold text-xs sm:text-sm">
                  <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" />
                  <span>Bravo ! +{config.rewardStars} étoiles gagnées.</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setLetterIdx((i) => (i + 1) % letters.length)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
                  >
                    Suivante
                  </button>
                  <button
                    type="button"
                    onClick={clearSlate}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#A7F3D0] text-[#065F46] text-xs sm:text-sm font-bold hover:bg-[#F0FDF4] transition-colors whitespace-nowrap"
                  >
                    Recommencer
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() =>
                  speakFrenchAudio('inst_calligraphy', { enabled: progress.soundEnabled })
                }
                className="w-full p-3 rounded-2xl bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] text-xs font-semibold text-[#92400E] flex items-center justify-between gap-2 text-left transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Star className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>Pars du point doré et suis les repères jusqu’à 75%.</span>
                </span>
                <Volume2 className="w-4 h-4 text-[#D97706] shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>

      <EdgePullHandle
        isVisible={!isPickerOpen}
        onOpen={() => setIsPickerOpen(true)}
        label={`${letters.length} lettres`}
        badgeGlyph={currentLetter.letter}
        side="right"
      />

      <SlidingPanel
        isOpen={isPickerOpen}
        onClose={() => setIsPickerOpen(false)}
        title="Choisir une lettre"
        subtitle={`${letters.length} lettres arabes à tracer`}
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
