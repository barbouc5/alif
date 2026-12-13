import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useActivePedagogicalContext } from '../../curriculum/ActivePedagogyContext';
import type { ActivePedagogicalContext } from '../../curriculum/tutorConsultationService';
import type { FrenchAudioKey } from '../../data/frenchAudioPhrases';
import { pickFrenchEncouragement, speakFrenchAudio } from '../../utils/soundEngine';
import type { SupervisorPreferences } from '../../context/supervisorPreferences';

export type InterventionKind = 'success' | 'encouragement' | 'instruction' | 'assistance' | 'result';

export interface SupervisorIntervention {
  readonly id: string;
  readonly kind: InterventionKind;
  readonly text?: string;
  readonly audio?: FrenchAudioKey;
  readonly essential?: boolean;
  readonly context: ActivePedagogicalContext | null;
  readonly reward?: { readonly text: string; readonly stars?: number };
}

export function exerciseScope(context: ActivePedagogicalContext | null) {
  return JSON.stringify(context && [
    context.schoolLevelId, context.activityId, context.mode, context.difficultyId,
    context.interaction, context.resourceId, context.path?.pathId, context.path?.stepId,
  ]);
}

export function allowsIntervention(prefs: SupervisorPreferences, kind: InterventionKind) {
  if (!prefs.enabled) return false;
  switch (kind) {
    case 'success': return prefs.congratulations;
    case 'encouragement': return prefs.encouragements;
    case 'instruction': return prefs.instructions;
    case 'assistance': return prefs.assistance;
    case 'result': return true;
  }
}

export interface SupervisorController {
  readonly preferences: SupervisorPreferences;
  readonly setAnchor: (node: HTMLDivElement | null) => void;
  readonly setStatusAnchor: (node: HTMLDivElement | null) => void;
  readonly setSource: (context: ActivePedagogicalContext | null, page: string) => void;
  readonly publish: (message: SupervisorIntervention, manual?: boolean) => void;
  readonly withdraw: (id: string) => void;
}

export const SupervisorContext = createContext<SupervisorController | null>(null);

export function useSupervisor() {
  return useContext(SupervisorContext);
}

export function SupervisorSource({ page }: { page: string }) {
  const setSource = useSupervisor()?.setSource;
  const context = useActivePedagogicalContext();
  useLayoutEffect(() => {
    setSource?.(context, page);
  }, [context, page, setSource]);
  return null;
}

/** The activity supplies precisely the message it used to render, with its existing inline fallback. */
export function PedagogicalFeedback({ text, kind, eventKey, children, essential }: {
  text: string;
  kind: InterventionKind;
  eventKey?: string | number;
  children?: ReactNode;
  essential?: boolean;
}) {
  const supervisor = useSupervisor();
  const context = useActivePedagogicalContext();
  const instance = useId();
  const id = JSON.stringify([instance, exerciseScope(context), eventKey, text]);
  const showAtRoot = Boolean(supervisor?.preferences.text && allowsIntervention(supervisor.preferences, kind));
  const publish = supervisor?.publish;
  const withdraw = supervisor?.withdraw;
  useEffect(() => {
    if (!showAtRoot || !publish || !text) return;
    publish({ id, kind, text, context, essential });
    return () => withdraw?.(id);
  }, [id, kind, text, essential, showAtRoot, publish, withdraw]);
  if (showAtRoot) return null;
  if (supervisor?.preferences.enabled && !essential) return null;
  return children ?? text;
}

export function useSupervisorSpeech() {
  const supervisor = useSupervisor();
  const context = useActivePedagogicalContext();
  const source = useId();
  const latest = useRef({ supervisor, context });
  latest.current = { supervisor, context };
  return useMemo(() => {
    const say = (key: FrenchAudioKey, { enabled = true }: { enabled?: boolean } = {}) => {
      if (!enabled) return;
      const current = latest.current;
      const manual = key.startsWith('inst_');
      if (!current.supervisor || (!current.supervisor.preferences.enabled && manual)) {
        speakFrenchAudio(key, { enabled });
        return;
      }
      const kind = manual ? 'instruction' : key.startsWith('enc_') ? 'success' : 'encouragement';
      current.supervisor.publish({ id: `${source}:${key}:${performance.now()}`, kind, audio: key, context: current.context }, manual);
    };
    return {
      speakFrenchAudio: say,
      speakFrenchBravo: (options?: { enabled?: boolean }) => say(pickFrenchEncouragement('bravo'), options),
      speakFrenchRetry: (options?: { enabled?: boolean }) => say(pickFrenchEncouragement('retry'), options),
    };
  }, [source]);
}
