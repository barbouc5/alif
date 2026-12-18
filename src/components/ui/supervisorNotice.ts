import { exerciseScope, type SupervisorIntervention } from './SupervisorContext';

export const SUPERVISOR_MESSAGE_DURATION_MS = 3_000;

export const AFTER_SPEECH_MS = 1_000;

export interface SupervisorNotice {
  readonly event: SupervisorIntervention;
  readonly source: 'activity' | 'audio' | 'reward';
  readonly until: number;
  readonly voice?: 'pending' | 'finished';
  readonly dismissed?: boolean;
}

export function updateSupervisorNotice(previous: SupervisorNotice | null,
  event: SupervisorIntervention, source: SupervisorNotice['source'], now: number): SupervisorNotice {
  if (previous && exerciseScope(previous.event.context) === exerciseScope(event.context)) {
    if (source === 'reward' && previous.event.kind === 'success' && (previous.source === 'activity' || previous.voice)) {
      return { ...previous, event: { ...previous.event, reward: event.reward } };
    }
    if (source === 'reward' && previous.source === 'audio' && previous.event.kind === 'success') {
      return { ...previous, event, source };
    }
    if (source === 'audio' && previous.source === 'activity' && previous.event.kind === event.kind) return previous;
    if (source === 'audio' && previous.source === 'reward' && event.kind === 'success') return previous;
    if (source === 'activity' && event.kind === 'success' &&
      (previous.event.kind === 'success' || previous.event.kind === 'reward')) {
      event = { ...event, reward: previous.event.reward };
    }
  }
  return { event, source, until: now + SUPERVISOR_MESSAGE_DURATION_MS };
}

// Only the head has a running clock. A spoken message owns its place through
// loading, playback and the short interval after the player's ended event.
export type Notices = readonly SupervisorNotice[];

export function enqueueNotice(queue: Notices, event: SupervisorIntervention,
  source: SupervisorNotice['source'], now: number): Notices {
  const last = queue.at(-1);
  const next = updateSupervisorNotice(last ?? null, event, source, now);
  if (next === last) return queue;
  if (queue[0]?.voice && next.event.id !== last?.event.id) return [...queue, next];
  return [...queue.slice(0, -1), next];
}

function advance(queue: Notices, now: number): Notices {
  const [, next, ...rest] = queue;
  return next ? [{ ...next, until: now + SUPERVISOR_MESSAGE_DURATION_MS }, ...rest] : [];
}

export function dismissNotice(queue: Notices, current: SupervisorNotice, now: number): Notices {
  if (queue[0] !== current) return queue;
  if (current.voice === 'pending') return [{ ...current, dismissed: true }, ...queue.slice(1)];
  return advance(queue, now);
}

export function noticePlayback(queue: Notices, id: string, state: 'pending' | 'ended' | 'interrupted', now: number): Notices {
  const head = queue[0];
  if (head?.event.id !== id) return queue;
  if (state === 'pending') return [{ ...head, voice: 'pending' }, ...queue.slice(1)];
  if (head.voice !== 'pending') return queue;
  if (head.dismissed) return advance(queue, now);
  if (state === 'ended') return [{ ...head, voice: 'finished', until: now + AFTER_SPEECH_MS }, ...queue.slice(1)];
  // No natural end (missing audio, error or voluntary interruption).
  // Keep the original silent deadline, without extending a stale message.
  return [{ ...head, voice: undefined }, ...queue.slice(1)];
}

export function noticeExpiry(notice: SupervisorNotice, now: number) {
  return notice.voice === 'pending' ? null : Math.max(0, notice.until - now);
}
