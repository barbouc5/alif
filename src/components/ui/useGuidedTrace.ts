import { useCallback, useRef, useState } from 'react';
import type { DrawingPoint } from './drawingInk';
import { applyTraceStroke, isTraceComplete, startTrace } from './guidedTrace';

const noDots: readonly DrawingPoint[] = [];

export function useGuidedTrace(
  guide: readonly DrawingPoint[],
  traceDots: readonly DrawingPoint[] | undefined,
  tolerance: number,
) {
  const dots = traceDots ?? noDots;
  const current = useRef<DrawingPoint[]>([]);
  const progress = useRef(startTrace(dots.length));
  const [hitWaypoints, setHitWaypoints] = useState<boolean[]>([]);

  const reset = useCallback(() => {
    current.current = [];
    progress.current = startTrace(dots.length);
    setHitWaypoints([]);
  }, [dots.length]);

  function finish(cancelled: boolean) {
    const stroke = current.current;
    current.current = [];
    if (cancelled || stroke.length === 0 || isTraceComplete(progress.current, guide)) return false;
    const next = applyTraceStroke(progress.current, stroke, guide, dots, tolerance);
    progress.current = next;
    setHitWaypoints([...guide.map((_, i) => i < next.body), ...next.dots]);
    return isTraceComplete(next, guide);
  }

  return {
    hitWaypoints,
    reset,
    begin: (x: number, y: number) => { current.current = [{ x, y }]; },
    move: (x: number, y: number) => { current.current.push({ x, y }); },
    finish,
    complete: () => isTraceComplete(progress.current, guide),
  };
}
