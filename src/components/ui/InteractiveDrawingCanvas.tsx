import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

export interface DrawingPoint {
  readonly x: number;
  readonly y: number;
}

export interface DrawingStroke {
  readonly mode: 'pen' | 'eraser';
  readonly color: string;
  readonly width: number;
  readonly points: DrawingPoint[];
}

export interface CanvasPointSample {
  readonly px: number;
  readonly py: number;
  readonly normX: number;
  readonly normY: number;
}

export interface InteractiveDrawingCanvasHandle {
  clear: () => void;
  undo: () => void;
  getStrokeCount: () => number;
  playDemoPoints: (
    points: readonly { readonly x: number; readonly y: number }[],
    dots?: readonly { readonly x: number; readonly y: number }[],
    onDone?: () => void
  ) => void;
}

export interface InteractiveDrawingCanvasProps {
  readonly width?: number;
  readonly height?: number;
  readonly toolMode?: 'pen' | 'eraser';
  readonly color?: string;
  readonly brushSize?: number;
  readonly eraserSize?: number;
  readonly disabled?: boolean;
  readonly resetKey?: string | number;
  readonly showCenterGuides?: boolean;
  readonly showRuledLines?: boolean;
  readonly backgroundLayer?: React.ReactNode;
  readonly containerClassName?: string;
  readonly canvasClassName?: string;
  readonly canvasAriaLabel?: string;
  readonly onStrokeStart?: () => void;
  readonly onPointSample?: (sample: CanvasPointSample) => void;
  readonly onStrokeLengthDelta?: (deltaPx: number) => void;
  readonly onStrokeCountChange?: (count: number) => void;
}

function drawStrokeOnContext(
  ctx: CanvasRenderingContext2D,
  stroke: Pick<DrawingStroke, 'mode' | 'color' | 'width' | 'points'>
) {
  if (stroke.points.length === 0) return;

  ctx.save();
  if (stroke.mode === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.fillStyle = 'rgba(0,0,0,1)';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
  }

  ctx.lineWidth = stroke.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.points.length === 1) {
    const pt = stroke.points[0];
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export const InteractiveDrawingCanvas = forwardRef<
  InteractiveDrawingCanvasHandle,
  InteractiveDrawingCanvasProps
>(
  (
    {
      width = 600,
      height = 600,
      toolMode = 'pen',
      color = '#0284C7',
      brushSize = 20,
      eraserSize,
      disabled = false,
      resetKey,
      showCenterGuides = false,
      showRuledLines = false,
      backgroundLayer,
      containerClassName = 'relative w-full h-full rounded-2xl bg-[#F8FAFC] border-2 border-[#CBD5E1] overflow-hidden select-none touch-none',
      canvasClassName = '',
      canvasAriaLabel = 'Ardoise de dessin et d’écriture',
      onStrokeStart,
      onPointSample,
      onStrokeLengthDelta,
      onStrokeCountChange,
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokesRef = useRef<DrawingStroke[]>([]);
    const activeStrokeRef = useRef<DrawingStroke | null>(null);
    const isDrawingRef = useRef(false);
    const demoTimerRef = useRef<number | null>(null);
    const demoFinishTimerRef = useRef<number | null>(null);
    const prevResetKeyRef = useRef<string | number | undefined>(resetKey);
    const [isDemoPlaying, setIsDemoPlaying] = useState(false);

    const stopDemoTimers = useCallback(() => {
      if (demoTimerRef.current !== null) {
        window.clearInterval(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      if (demoFinishTimerRef.current !== null) {
        window.clearTimeout(demoFinishTimerRef.current);
        demoFinishTimerRef.current = null;
      }
      setIsDemoPlaying(false);
    }, []);

    const getCanvasDpr = () =>
      typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;

    const syncAndRedraw = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = getCanvasDpr();
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (const stroke of strokesRef.current) {
        drawStrokeOnContext(ctx, stroke);
      }
    }, [height, width]);

    useEffect(() => {
      syncAndRedraw();
    }, [syncAndRedraw]);

    const clear = useCallback(() => {
      stopDemoTimers();
      isDrawingRef.current = false;
      activeStrokeRef.current = null;
      strokesRef.current = [];
      onStrokeCountChange?.(0);
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        const dpr = getCanvasDpr();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
      }
    }, [height, onStrokeCountChange, stopDemoTimers, width]);

    const undo = useCallback(() => {
      if (strokesRef.current.length === 0) return;
      strokesRef.current = strokesRef.current.slice(0, -1);
      onStrokeCountChange?.(strokesRef.current.length);
      syncAndRedraw();
    }, [onStrokeCountChange, syncAndRedraw]);

    const playDemoPoints = useCallback(
      (
        points: readonly { readonly x: number; readonly y: number }[],
        dots?: readonly { readonly x: number; readonly y: number }[],
        onDone?: () => void
      ) => {
        if (isDemoPlaying) return;
        clear();
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx || points.length === 0) {
          onDone?.();
          return;
        }
        const dpr = getCanvasDpr();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        setIsDemoPlaying(true);

        let step = 0;
        demoTimerRef.current = window.setInterval(() => {
          if (step >= points.length - 1) {
            if (dots) {
              dots.forEach((d) => {
                ctx.save();
                ctx.globalCompositeOperation = 'source-over';
                ctx.fillStyle = '#F59E0B';
                ctx.beginPath();
                ctx.arc((d.x / 100) * width, (d.y / 100) * height, 10, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
              });
            }
            if (demoTimerRef.current !== null) {
              window.clearInterval(demoTimerRef.current);
              demoTimerRef.current = null;
            }
            demoFinishTimerRef.current = window.setTimeout(() => {
              demoFinishTimerRef.current = null;
              setIsDemoPlaying(false);
              onDone?.();
            }, 700);
            return;
          }

          const p1 = points[step];
          const p2 = points[step + 1];
          ctx.save();
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 16;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo((p1.x / 100) * width, (p1.y / 100) * height);
          ctx.lineTo((p2.x / 100) * width, (p2.y / 100) * height);
          ctx.stroke();
          ctx.restore();
          step += 1;
        }, 240);
      },
      [clear, height, isDemoPlaying, width]
    );

    useImperativeHandle(
      ref,
      () => ({
        clear,
        undo,
        getStrokeCount: () => strokesRef.current.length,
        playDemoPoints,
      }),
      [clear, playDemoPoints, undo]
    );

    useEffect(() => {
      if (prevResetKeyRef.current !== resetKey) {
        prevResetKeyRef.current = resetKey;
        clear();
      }
    }, [clear, resetKey]);

    useEffect(() => {
      return () => {
        stopDemoTimers();
      };
    }, [stopDemoTimers]);

    const getSample = (e: React.PointerEvent<HTMLCanvasElement>): CanvasPointSample | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const ratioX = (e.clientX - rect.left) / rect.width;
      const ratioY = (e.clientY - rect.top) / rect.height;
      return {
        px: ratioX * width,
        py: ratioY * height,
        normX: ratioX * 100,
        normY: ratioY * 100,
      };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled || isDemoPlaying) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore in synthetic environments without pointer capture
      }
      const sample = getSample(e);
      if (!sample) return;

      onStrokeStart?.();
      isDrawingRef.current = true;
      const effectiveWidth =
        toolMode === 'eraser' ? eraserSize ?? Math.max(24, brushSize * 2) : brushSize;
      const pt: DrawingPoint = { x: sample.px, y: sample.py };
      const stroke: DrawingStroke = {
        mode: toolMode,
        color,
        width: effectiveWidth,
        points: [pt],
      };
      activeStrokeRef.current = stroke;

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        const dpr = getCanvasDpr();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawStrokeOnContext(ctx, stroke);
      }
      if (toolMode === 'pen') {
        onStrokeLengthDelta?.(12);
        onPointSample?.(sample);
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current || !activeStrokeRef.current || disabled || isDemoPlaying) {
        return;
      }
      const sample = getSample(e);
      if (!sample) return;

      const stroke = activeStrokeRef.current;
      const prevPt = stroke.points[stroke.points.length - 1];
      const nextPt: DrawingPoint = { x: sample.px, y: sample.py };
      stroke.points.push(nextPt);

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx && prevPt) {
        const dpr = getCanvasDpr();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawStrokeOnContext(ctx, {
          mode: stroke.mode,
          color: stroke.color,
          width: stroke.width,
          points: [prevPt, nextPt],
        });
        if (stroke.mode === 'pen') {
          onStrokeLengthDelta?.(Math.hypot(nextPt.x - prevPt.x, nextPt.y - prevPt.y));
        }
      }
      if (stroke.mode === 'pen') {
        onPointSample?.(sample);
      }
    };

    const handlePointerUp = () => {
      if (!isDrawingRef.current || !activeStrokeRef.current) return;
      const finishedStroke = activeStrokeRef.current;
      activeStrokeRef.current = null;
      isDrawingRef.current = false;
      strokesRef.current = [...strokesRef.current, finishedStroke];
      onStrokeCountChange?.(strokesRef.current.length);
    };

    return (
      <div className={containerClassName}>
        {showCenterGuides && (
          <>
            <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#CBD5E1] pointer-events-none" />
            <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-[#E2E8F0] pointer-events-none" />
          </>
        )}

        {showRuledLines && (
          <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
            <div className="absolute inset-x-4 top-[28%] border-t border-dashed border-[#E2E8F0]" />
            <div className="absolute inset-x-4 top-[52%] border-t border-[#CBD5E1]" />
            <div className="absolute inset-x-4 top-[74%] border-t border-dashed border-[#E2E8F0]" />
          </div>
        )}

        {backgroundLayer}

        <canvas
          ref={canvasRef}
          aria-label={canvasAriaLabel}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative z-10 w-full h-full touch-none ${
            toolMode === 'eraser' ? 'cursor-cell' : 'cursor-crosshair'
          } ${canvasClassName}`}
        />
      </div>
    );
  }
);

InteractiveDrawingCanvas.displayName = 'InteractiveDrawingCanvas';
