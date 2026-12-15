import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useActivePedagogicalContext } from '../../curriculum/ActivePedagogyContext';
import type { ActivePedagogicalContext } from '../../curriculum/tutorConsultationService';
import type { FrenchAudioKey } from '../../data/frenchAudioPhrases';
import { pickFrenchEncouragement, playAudioFileUrl } from '../../utils/soundEngine';
import type { SupervisorPreferences } from '../../context/supervisorPreferences';
import { useUiLocale } from '../../curriculum/UiLocaleContext';
import type { MessageValues } from '../../curriculum/localization';

export type InterventionKind =
  | 'success' | 'failure' | 'encouragement' | 'reward' | 'information'
  | 'instruction' | 'assistance' | 'hint' | 'warning' | 'technical-error';

export interface SupervisorIntervention {
  readonly id: string;
  readonly kind: InterventionKind;
  readonly text?: string;
  readonly messageKey?: string;
  readonly values?: MessageValues;
  readonly audio?: string;
  readonly silent?: boolean;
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
    case 'success':
    case 'reward': return prefs.congratulations;
    case 'encouragement':
    case 'failure': return prefs.encouragements;
    case 'instruction': return prefs.instructions;
    case 'assistance':
    case 'hint': return prefs.assistance;
    case 'information':
    case 'warning': return true;
    case 'technical-error': return false;
  }
}

export function showsPedagogicalMessage(prefs: SupervisorPreferences, kind: InterventionKind) {
  return !prefs.enabled || (prefs.text && allowsIntervention(prefs, kind));
}

export interface SupervisorController {
  readonly preferences: SupervisorPreferences;
  readonly setSource: (context: ActivePedagogicalContext | null, page: string) => void;
  readonly publish: (message: SupervisorIntervention, manual?: boolean) => void;
  readonly withdraw: (id: string) => void;
  readonly openAssistance?: () => void;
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
export function PedagogicalFeedback({ text, messageKey, values, detail, audio, kind, eventKey, children, essential }: {
  text: string;
  messageKey?: string;
  values?: MessageValues;
  detail?: string;
  audio?: FrenchAudioKey;
  kind: InterventionKind;
  eventKey?: string | number;
  children?: ReactNode;
  essential?: boolean;
}) {
  const supervisor = useSupervisor();
  const { t, legacy } = useUiLocale();
  const context = useActivePedagogicalContext();
  const instance = useId();
  const id = JSON.stringify([instance, exerciseScope(context), eventKey, messageKey, values, text, detail]);
  const publish = supervisor?.publish;
  const withdraw = supervisor?.withdraw;
  useEffect(() => {
    if (essential || !publish || !text) return;
    publish({ id, kind, text, messageKey, values, detail, audio, context });
    return () => withdraw?.(id);
  }, [id, kind, text, messageKey, values, detail, audio, essential, publish, withdraw]);
  if (supervisor && !essential) return null;
  return children ?? (messageKey ? t(messageKey, values, text) : legacy(text));
}

export function useSupervisorSpeech() {
  const supervisor = useSupervisor();
  const context = useActivePedagogicalContext();
  const localization = useUiLocale();
  const source = useId();
  const latest = useRef({ supervisor, context, localization });
  latest.current = { supervisor, context, localization };
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return useMemo(() => {
    const say = (key: FrenchAudioKey, { enabled = true }: { enabled?: boolean } = {}, caption?: false,
      messageKind?: InterventionKind) => {
      const current = latest.current;
      const manual = key.startsWith('inst_');
      if (!current.supervisor || (!current.supervisor.preferences.enabled && manual)) {
        const asset = current.localization.audio(key);
        if (asset) void playAudioFileUrl(asset, { enabled });
        return;
      }
      const kind = messageKind ?? (manual || key === 'retry_rtl' ? 'instruction' :
        key === 'retry_draw_first' ? 'warning' : key.startsWith('enc_') ? 'success' : 'encouragement');
      current.supervisor.publish({ id: `${source}:${key}:${performance.now()}`, kind,
        audio: key, caption, silent: !enabled, context: current.context }, manual);
    };
    return {
      speakFrenchAudio: say,
      speakFrenchBravo: (options?: { enabled?: boolean }) => say(pickFrenchEncouragement('bravo'), options),
      deferredFrenchBravo: (options?: { enabled?: boolean }) => {
        const scope = exerciseScope(latest.current.context);
        const locale = latest.current.localization.locale.id;
        return () => {
          if (mounted.current && exerciseScope(latest.current.context) === scope && latest.current.localization.locale.id === locale) {
            say(pickFrenchEncouragement('bravo'), options, false);
          }
        };
      },
      speakFrenchRetry: (options?: { enabled?: boolean }) =>
        say(pickFrenchEncouragement('retry'), options, undefined, 'failure'),
    };
  }, [source]);
}
