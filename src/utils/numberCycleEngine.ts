import { shuffleItems } from './treasureGameEngine';

export interface NumberCycleState {
  queue: number[];
  lastValue: number | null;
}

/**
 * Creates a shuffled cycle containing every value in `pool` exactly once.
 * Guarantees that when `avoidFirst` is provided (last value of previous cycle)
 * and `pool.length > 1`, the first element of the new cycle is never equal to `avoidFirst`.
 */
export function buildShuffledCycle(
  pool: readonly number[],
  avoidFirst: number | null = null,
  rng: () => number = Math.random
): number[] {
  const uniquePool = Array.from(new Set(pool));
  if (uniquePool.length === 0) return [];
  if (uniquePool.length === 1) return [uniquePool[0]];

  const shuffled = shuffleItems([...uniquePool], rng);
  if (avoidFirst !== null && shuffled[0] === avoidFirst) {
    // Swap index 0 with a non-matching index in 1..length-1
    const swapIdx = 1 + Math.floor(rng() * (shuffled.length - 1));
    [shuffled[0], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[0]];
  }
  return shuffled;
}

/**
 * Draws the next number from a non-repeating cycle.
 * Only refills the cycle once every number in `pool` has been presented,
 * while guaranteeing no back-to-back repeat across cycle boundaries.
 */
export function drawNextFromCycle(
  state: NumberCycleState,
  pool: readonly number[],
  rng: () => number = Math.random
): { value: number; nextState: NumberCycleState } {
  const uniquePool = Array.from(new Set(pool));
  if (uniquePool.length === 0) {
    throw new Error('Cannot draw from an empty number pool.');
  }

  const allowed = new Set(uniquePool);
  let queue = state.queue.filter((v) => allowed.has(v));

  if (queue.length === 0) {
    queue = buildShuffledCycle(uniquePool, state.lastValue, rng);
  } else if (state.lastValue !== null && queue[0] === state.lastValue && queue.length > 1) {
    const swapIdx = 1 + Math.floor(rng() * (queue.length - 1));
    [queue[0], queue[swapIdx]] = [queue[swapIdx], queue[0]];
  }

  const [value, ...rest] = queue;
  return {
    value,
    nextState: {
      queue: rest,
      lastValue: value,
    },
  };
}

/**
 * Resets a cycle cleanly (used on level change or mode reset).
 */
export function createInitialCycleState(
  pool: readonly number[],
  excludeCurrent: number | null = null,
  rng: () => number = Math.random
): NumberCycleState {
  return {
    queue: buildShuffledCycle(pool, excludeCurrent, rng),
    lastValue: excludeCurrent,
  };
}

/**
 * Builds `optionCount` (default 3) distinct choices strictly within `pool`,
 * containing `targetValue` exactly once at a random position (when present in `pool`).
 * Safely clamps impossible choice counts (<= 1, > pool.length, non-finite) with zero infinite loops.
 * Mixes plausible nearby distractors with broader level numbers for primary learners.
 */
export function buildNumberChoices(
  targetValue: number,
  pool: readonly number[],
  optionCount = 3,
  rng: () => number = Math.random
): number[] {
  const uniquePool = Array.from(new Set(pool));
  if (uniquePool.length === 0) {
    return [];
  }

  const normalizedCount = Number.isFinite(optionCount) ? Math.floor(optionCount) : 3;
  const effectiveCount = Math.max(1, Math.min(normalizedCount, uniquePool.length));

  // Never emit a value outside the authorized pool
  if (!uniquePool.includes(targetValue)) {
    return shuffleItems([...uniquePool], rng).slice(0, effectiveCount);
  }

  if (effectiveCount === 1) {
    return [targetValue];
  }

  const candidates = uniquePool.filter((v) => v !== targetValue);
  if (candidates.length <= effectiveCount - 1) {
    return shuffleItems([targetValue, ...candidates], rng);
  }

  // Prefer close distractor(s) (distance 1..3) and wider distractor(s) for balanced difficulty
  const nearby = shuffleItems(
    candidates.filter((v) => Math.abs(v - targetValue) >= 1 && Math.abs(v - targetValue) <= 3),
    rng
  );
  const others = shuffleItems(
    candidates.filter((v) => Math.abs(v - targetValue) > 3),
    rng
  );

  const chosenDistractors: number[] = [];
  if (nearby.length > 0 && chosenDistractors.length < effectiveCount - 1) {
    chosenDistractors.push(nearby[0]);
  }
  const remainingPool = shuffleItems([...nearby.slice(1), ...others], rng);
  for (const val of remainingPool) {
    if (chosenDistractors.length >= effectiveCount - 1) break;
    if (!chosenDistractors.includes(val)) {
      chosenDistractors.push(val);
    }
  }

  return shuffleItems([targetValue, ...chosenDistractors.slice(0, effectiveCount - 1)], rng);
}
