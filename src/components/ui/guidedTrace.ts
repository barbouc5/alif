import type { DrawingPoint } from './drawingInk';

interface TraceStroke {
  readonly points: readonly DrawingPoint[];
  readonly length: number;
  readonly center: DrawingPoint;
  readonly compact: boolean;
}

export interface TraceProgress {
  readonly strokes: readonly TraceStroke[];
  readonly waypoints: readonly boolean[];
  readonly dots: readonly boolean[];
  readonly complete: boolean;
  readonly outOfBounds?: boolean;
}

export function startTrace(dotCount: number): TraceProgress {
  return { strokes: [], waypoints: [], dots: Array<boolean>(dotCount).fill(false), complete: false };
}

const distance = (a: DrawingPoint, b: DrawingPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const SAMPLE_SPACING = 2;

function measureStroke(points: readonly DrawingPoint[]): TraceStroke {
  const start = points[0];
  const samples: DrawingPoint[] = [start];
  let length = 0;
  let next = SAMPLE_SPACING;
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    const span = distance(from, to);
    if (!span) continue;
    if (length + span > 500) return { points: samples, length: Infinity, center: start, compact: false };
    while (next <= length + span) {
      const t = (next - length) / span;
      samples.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
      next += SAMPLE_SPACING;
    }
    length += span;
  }
  const last = points[points.length - 1];
  if (distance(samples[samples.length - 1], last) >= SAMPLE_SPACING / 2) samples.push(last);
  const { center, size } = bounds(samples);
  return { points: samples, length, center, compact: size <= 5 && length <= 14 };
}

function bounds(points: readonly DrawingPoint[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const { x, y } of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return {
    center: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
    size: Math.max(maxX - minX, maxY - minY),
  };
}

function nearestDistance(point: DrawingPoint, samples: readonly DrawingPoint[]): number {
  let best = Infinity;
  for (const sample of samples) {
    best = Math.min(best, (point.x - sample.x) ** 2 + (point.y - sample.y) ** 2);
  }
  return Math.sqrt(best);
}

function coverage(from: readonly DrawingPoint[], to: readonly DrawingPoint[], radius: number) {
  let close = 0;
  let totalError = 0;
  for (const point of from) {
    const gap = nearestDistance(point, to);
    if (gap <= radius) close++;
    totalError += gap;
  }
  return { fraction: close / from.length, average: totalError / from.length };
}

export function applyTraceStroke(
  previous: TraceProgress,
  stroke: readonly DrawingPoint[],
  guide: readonly DrawingPoint[],
  dots: readonly DrawingPoint[],
  tolerance: number,
): TraceProgress {
  if (!stroke.length || guide.length < 2 || previous.complete || previous.outOfBounds) return previous;

  // Bound processing even when a pointer remains captured beyond the drawing area.
  if (previous.strokes.length >= 32 || stroke.some(({ x, y }) =>
    !Number.isFinite(x) || !Number.isFinite(y) || x < -10 || x > 110 || y < -10 || y > 110
  )) {
    return { ...previous, outOfBounds: true };
  }
  const strokes = [...previous.strokes, measureStroke(stroke)];
  const model = measureStroke(guide);
  const bodyStrokes = strokes.filter((gesture) => !gesture.compact);
  const body = bodyStrokes.flatMap((gesture) => gesture.points);
  const drawnLength = bodyStrokes.reduce((total, gesture) => total + gesture.length, 0);
  const reference = bounds(model.points);
  const alignment = body.length ? bounds(body) : reference;
  const scale = alignment.size / reference.size;
  const maxOffset = tolerance * 0.65;
  const canAlign = body.length > 0 && scale >= 0.78 && scale <= 1.22 &&
    distance(alignment.center, reference.center) <= maxOffset;
  const align = (point: DrawingPoint): DrawingPoint => canAlign ? {
    x: reference.center.x + (point.x - alignment.center.x) / scale,
    y: reference.center.y + (point.y - alignment.center.y) / scale,
  } : point;
  const alignedBody = body.map(align);
  const bodyRadius = tolerance * 0.46;
  const dotRadius = tolerance * 0.47;
  const waypoints = guide.map((target) => nearestDistance(target, alignedBody) <= bodyRadius);

  // A separate compact gesture is required for each actual dot. Body strokes can never fill a dot.
  // Taps on the body can help the child position the pen without being mistaken for extra dots.
  const dotHits = dots.map(() => false);
  let unexpectedDot = false;
  for (const gesture of strokes) {
    if (!gesture.compact) continue;
    const center = align(gesture.center);
    let nearest = -1;
    let gap = dotRadius;
    dots.forEach((target, index) => {
      const error = distance(center, target);
      if (error < gap) { nearest = index; gap = error; }
    });
    if (nearest >= 0) dotHits[nearest] = true;
    else if (nearestDistance(center, model.points) > dotRadius) unexpectedDot = true;
  }

  let complete = false;
  if (canAlign && drawnLength >= model.length * 0.72 && drawnLength <= model.length * 1.8 &&
      !unexpectedDot && dotHits.every(Boolean)) {
    const modelToInk = coverage(model.points, alignedBody, bodyRadius);
    const inkToModel = coverage(alignedBody, model.points, bodyRadius);
    // Coverage rejects missing sections and surplus ink. Mean distances reject strokes that
    // remain at the edge of the tolerance over most of the letter.
    complete = modelToInk.fraction >= 0.92 && inkToModel.fraction >= 0.88 &&
      modelToInk.average <= tolerance * 0.27 && inkToModel.average <= tolerance * 0.27;
  }

  return { strokes, waypoints, dots: dotHits, complete };
}

export function isTraceComplete(progress: TraceProgress, guide: readonly DrawingPoint[]): boolean {
  return guide.length >= 2 && progress.complete;
}
