import { exerciseScope, type SupervisorIntervention } from './SupervisorContext';

export const SUPERVISOR_MESSAGE_DURATION_MS = 3_000;

export interface SupervisorNotice {
  readonly event: SupervisorIntervention;
  readonly source: 'activity' | 'audio' | 'reward';
  readonly until: number;
}

export function updateSupervisorNotice(previous: SupervisorNotice | null,
  event: SupervisorIntervention, source: SupervisorNotice['source'], now: number, duration = SUPERVISOR_MESSAGE_DURATION_MS): SupervisorNotice {
  if (previous && exerciseScope(previous.event.context) === exerciseScope(event.context)) {
    if (source === 'reward' && previous.event.kind === 'success' && previous.source === 'activity') {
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
  return { event, source, until: now + duration };
}

export function learningNoticeDuration(kind: SupervisorIntervention['kind'], textLength: number) {
  if (kind === 'hint' || kind === 'assistance') return textLength > 65 ? 6000 : 4500;
  if (kind === 'failure' || kind === 'warning' || kind === 'technical-error') return 4100;
  return textLength > 65 ? 3400 : 2700;
}

export function noticeExpiry(notice: SupervisorNotice, speech: SupervisorIntervention | null, now: number) {
  if (speech?.id === notice.event.id) return null;
  return Math.max(0, notice.until - now);
}
