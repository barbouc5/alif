import { useUiLocale } from '../../curriculum/UiLocaleContext';
import React, { useEffect, useRef, useState } from 'react';
import { Undo2 } from 'lucide-react';
import { ActivityFooter } from './ActivityStage';
import { DrawingFrame } from './DrawingFrame';
import { DrawingOptions } from './DrawingOptions';
import { DrawingSurface } from './DrawingSurface';
import { drawStrokeOnContext, getCanvasCoordinates, type DrawingPoint, type DrawingStroke } from './drawingInk';
import { practiceButton } from './PracticeActivity';
import {
  computeSlateCanvasSize,
  hasActiveCanvasBackingStore,
  observeCanvasResize,
  syncCanvasBackingStore,
} from '../../utils/canvasLifecycle';

const palette = [
  ['Bleu', '#0369a1'], ['Noir', '#0f172a'], ['Vert', '#047857'], ['Rouge', '#b91c1c'],
] as const;

export function SlateCanvas({ children, prompt, controls, onInkChange, square }: {
  children?: React.ReactNode;
  prompt: React.ReactNode;
  controls: React.ReactNode;
  onInkChange: (hasInk: boolean) => void;
  square: boolean;
}) {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<DrawingStroke[]>([]);
  const current = useRef<DrawingStroke | null>(null);
  const [color, setColor] = useState<string>(palette[0][1]);
  const [width, setWidth] = useState(6);
  const [eraser, setEraser] = useState(false);
  const [strokeCount, setStrokeCount] = useState(0);

  function draw(points: DrawingPoint[], stroke: DrawingStroke) {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !hasActiveCanvasBackingStore(canvas)) return;
    const scale = canvas.width / (canvas.clientWidth || canvas.width);
    drawStrokeOnContext(context, {
      ...stroke,
      width: stroke.width * scale,
      points: points.map(({ x, y }) => ({ x: x * canvas.width / 100, y: y * canvas.height / 100 })),
    });
  }

  function redraw() {
    const canvas = canvasRef.current;
    if (!canvas || !hasActiveCanvasBackingStore(canvas)) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of strokes.current) draw(stroke.points, stroke);
    if (current.current) draw(current.current.points, current.current);
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    function resize() {
      if (disposed || !canvas) return;
      const targetSize = computeSlateCanvasSize(
        canvas.clientWidth,
        canvas.clientHeight,
        window.devicePixelRatio || 1,
      );
      if (!targetSize) return;
      if (syncCanvasBackingStore(canvas, targetSize.width, targetSize.height)) {
        redraw();
      }
    }
    resize();
    const stopObserving = observeCanvasResize(canvas, resize);
    return () => {
      disposed = true;
      stopObserving();
    };
  }, []);

  function updateHistory() {
    setStrokeCount(strokes.current.length);
    if (!strokes.current.some((stroke) => stroke.mode === 'pen')) {
      onInkChange(false);
      return;
    }
    if (!strokes.current.some((stroke) => stroke.mode === 'eraser')) {
      onInkChange(true);
      return;
    }
    const canvas = canvasRef.current;
    if (!hasActiveCanvasBackingStore(canvas)) {
      onInkChange(false);
      return;
    }
    const pixels = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
    onInkChange(Boolean(pixels?.some((value, index) => index % 4 === 3 && value > 0)));
  }

  function clear() {
    current.current = null;
    strokes.current = [];
    redraw();
    updateHistory();
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-y-contain">
        <div className="shrink-0 space-y-1">{prompt}</div>
        <DrawingFrame format={square ? 'square' : 'wide'} className="rounded-2xl border border-slate-300 bg-white">
          {children}
          <DrawingSurface ref={canvasRef} aria-label={uiTranslate("screens.slateCanvas.text004")} className="absolute inset-0 h-full w-full cursor-crosshair"
            onPointerDown={(event) => {
              const at = getCanvasCoordinates(event);
              if (!at) return;
              const points = [{ x: at.normX, y: at.normY }];
              const stroke = { mode: eraser ? 'eraser' : 'pen', color, width: eraser ? Math.max(18, width * 2) : width, points } as const;
              current.current = stroke;
              draw(points, stroke);
            }}
            onPointerMove={(event) => {
              const at = getCanvasCoordinates(event);
              const stroke = current.current;
              if (!at || !stroke) return;
              const previous = stroke.points[stroke.points.length - 1];
              const point = { x: at.normX, y: at.normY };
              if (Math.hypot(point.x - previous.x, point.y - previous.y) < 0.2) return;
              stroke.points.push(point);
              draw([previous, point], stroke);
            }}
            onPointerEnd={() => {
              if (!current.current) return;
              strokes.current.push(current.current);
              current.current = null;
              updateHistory();
            }}
          />
        </DrawingFrame>
      </div>
      <ActivityFooter>
        <DrawingOptions>
            {palette.map(([label, hex]) => (
              <button key={hex} type="button" aria-label={uiLegacy(label)} aria-pressed={!eraser && color === hex}
                className={`${practiceButton} min-w-[44px] aria-pressed:ring-2 aria-pressed:ring-sky-600`}
                onClick={() => { setColor(hex); setEraser(false); }}>
                <span className="block h-5 w-5 rounded-full" style={{ background: hex }} />
              </button>
            ))}
            <select aria-label={uiTranslate("screens.slateCanvas.text005")} className={practiceButton} value={width}
              onChange={(event) => setWidth(Number(event.target.value))}>
              <option value={3}>{uiTranslate("screens.slateCanvas.text001")}</option><option value={6}>{uiTranslate("screens.slateCanvas.text002")}</option><option value={10}>{uiTranslate("screens.slateCanvas.text003")}</option>
            </select>
        </DrawingOptions>
        <button type="button" className={`${practiceButton} aria-pressed:bg-sky-100`} aria-pressed={eraser}
          onClick={() => setEraser(!eraser)}>{uiTranslate("screens.drawAnimalsView.text010")}</button>
        <button type="button" aria-label={uiTranslate("screens.slateCanvas.text006")} title={uiTranslate("screens.slateCanvas.text006")}
          className={`${practiceButton} min-w-[44px]`} disabled={!strokeCount} onClick={() => {
          strokes.current.pop();
          redraw();
          updateHistory();
        }}><Undo2 className="h-4 w-4" aria-hidden="true" /></button>
        <button type="button" className={practiceButton} disabled={!strokeCount} onClick={clear}>{uiTranslate("actions.clear")}</button>
        {controls}
      </ActivityFooter>
    </>
  );
}
