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
  readonly caption?: false;
  readonly detail?: string;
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

/** Essential instructions and corrections belong to the activity. */
export function PedagogicalFeedback({ text, detail, kind, eventKey, children, essential }: {
  text: string;
  detail?: string;
  kind: InterventionKind;
  eventKey?: string | number;
  children?: ReactNode;
  essential?: boolean;
}) {
  const supervisor = useSupervisor();
  const context = useActivePedagogicalContext();
  const instance = useId();
  const id = JSON.stringify([instance, exerciseScope(context), eventKey, text, detail]);
  const publish = supervisor?.publish;
  const withdraw = supervisor?.withdraw;
  useEffect(() => {
    if (essential || !publish || !text) return;
    publish({ id, kind, text, detail, context });
    return () => withdraw?.(id);
  }, [id, kind, text, detail, essential, publish, withdraw]);
  if (supervisor && !essential) return null;
  return children ?? text;
}

export function useSupervisorSpeech() {
  const supervisor = useSupervisor();
  const context = useActivePedagogicalContext();
  const source = useId();
  const latest = useRef({ supervisor, context });
  latest.current = { supervisor, context };
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return useMemo(() => {
    const say = (key: FrenchAudioKey, { enabled = true }: { enabled?: boolean } = {}, caption?: false) => {
      if (!enabled) return;
      const current = latest.current;
      const manual = key.startsWith('inst_');
      if (!current.supervisor || (!current.supervisor.preferences.enabled && manual)) {
        speakFrenchAudio(key, { enabled });
        return;
      }
      const kind = manual ? 'instruction' : key.startsWith('enc_') ? 'success' : 'encouragement';
      current.supervisor.publish({ id: `${source}:${key}:${performance.now()}`, kind,
        audio: key, caption, context: current.context }, manual);
    };
    return {
      speakFrenchAudio: say,
      speakFrenchBravo: (options?: { enabled?: boolean }) => say(pickFrenchEncouragement('bravo'), options),
      deferredFrenchBravo: (options?: { enabled?: boolean }) => {
        const scope = exerciseScope(latest.current.context);
        return () => {
          if (mounted.current && exerciseScope(latest.current.context) === scope) {
            say(pickFrenchEncouragement('bravo'), options, false);
          }
        };
      },
      speakFrenchRetry: (options?: { enabled?: boolean }) => say(pickFrenchEncouragement('retry'), options),
    };
  }, [source]);
}
