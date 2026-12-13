import { exerciseScope, type SupervisorIntervention } from './SupervisorContext';

export const SUPERVISOR_MESSAGE_DURATION_MS = 3_000;

export interface SupervisorNotice {
  readonly event: SupervisorIntervention;
  readonly source: 'activity' | 'audio' | 'reward';
  readonly until: number;
}

export function updateSupervisorNotice(previous: SupervisorNotice | null,
  event: SupervisorIntervention, source: SupervisorNotice['source'], now: number): SupervisorNotice {
  if (previous && exerciseScope(previous.event.context) === exerciseScope(event.context)) {
    if (source === 'reward' && previous.event.kind === 'success' && previous.source !== 'reward') {
      return { ...previous, event: { ...previous.event, reward: event.reward } };
    }
    if (source === 'audio' && previous.source === 'activity' && previous.event.kind === event.kind) return previous;
    if (source === 'activity' && event.kind === 'success' && previous.event.kind === 'success') {
      event = { ...event, reward: previous.event.reward };
    }
  }
  return { event, source, until: now + SUPERVISOR_MESSAGE_DURATION_MS };
}

export function noticeExpiry(notice: SupervisorNotice, speech: SupervisorIntervention | null, now: number) {
  if (speech && speech.kind === notice.event.kind &&
    exerciseScope(speech.context) === exerciseScope(notice.event.context)) return null;
  return Math.max(0, notice.until - now);
}
