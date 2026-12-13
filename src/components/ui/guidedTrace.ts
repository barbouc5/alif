import type { DrawingPoint } from './drawingInk';

export interface TraceProgress {
  readonly body: number;
  readonly dots: readonly boolean[];
  readonly resume?: DrawingPoint;
}

export function startTrace(dotCount: number): TraceProgress {
  return { body: 0, dots: Array<boolean>(dotCount).fill(false) };
}

const distance = (a: DrawingPoint, b: DrawingPoint) => Math.hypot(a.x - b.x, a.y - b.y);

export function applyTraceStroke(
  previous: TraceProgress,
  stroke: readonly DrawingPoint[],
  guide: readonly DrawingPoint[],
  dots: readonly DrawingPoint[],
  tolerance: number,
): TraceProgress {
  const origin = stroke[0];
  if (!origin || guide.length < 2) return previous;

  // A dot is a distinct gesture. In particular, passing through it during the body does not count.
  const dotRadius = tolerance / 2;
  if (stroke.every((point) => distance(point, origin) <= dotRadius)) {
    let dot = -1;
    let nearest = dotRadius;
    dots.forEach((target, index) => {
      const gap = distance(target, origin);
      if (gap <= nearest) {
        nearest = gap;
        dot = index;
      }
    });
    if (dot >= 0) {
      return previous.dots[dot] ? previous : {
        ...previous, dots: previous.dots.map((hit, index) => hit || index === dot),
      };
    }
  }

  if (stroke.length < 2 || previous.body >= guide.length) return previous;
  let { body, resume } = previous;
  let current = origin;
  for (const target of stroke.slice(1)) {
    const from = current;
    // Inspect the segment actually drawn between pointer events, including on low-rate touch screens.
    const samples = Math.ceil(distance(from, target) / (tolerance / 4));
    for (let i = 1; i <= samples && body < guide.length; i++) {
      const sample = { x: from.x + (target.x - from.x) * i / samples, y: from.y + (target.y - from.y) * i / samples };
      const last = current;
      current = sample;
      if (!body) {
        if (distance(sample, guide[0]) <= tolerance && distance(sample, guide[0]) <= distance(last, guide[0])) {
          body = 1;
          resume = sample;
        } else if (distance(last, guide[0]) <= tolerance) {
          body = 1;
          resume = last;
        }
        if (!body) continue;
      }
      if (resume && distance(last, resume) > tolerance) continue;

      const start = guide[body - 1];
      const end = guide[body];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      if (!length) {
        body++;
        continue;
      }
      const project = (point: DrawingPoint) => ((point.x - start.x) * dx + (point.y - start.y) * dy) / length;
      const along = project(sample);
      const onSegment = Math.max(0, Math.min(length, along));
      if (distance(sample, { x: start.x + dx * onSegment / length, y: start.y + dy * onSegment / length }) > tolerance) continue;
      resume = sample;
      // Keep the historical lateral allowance but require forward travel close to each endpoint.
      if (along >= length - Math.min(length / 4, tolerance / 4) && along > project(last)) {
        body++;
      }
    }
    current = target;
  }
  return { body, dots: previous.dots, resume };
}

export function isTraceComplete(progress: TraceProgress, guide: readonly DrawingPoint[]): boolean {
  return guide.length >= 2 && progress.body === guide.length && progress.dots.every(Boolean);
}
