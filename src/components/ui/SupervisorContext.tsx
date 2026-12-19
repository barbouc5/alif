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
  /** Independent, fixed encouragement for a variable result. */
  readonly spokenKey?: FrenchAudioKey | 'annual.correct.fr';
  readonly afterVoice?: () => void;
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
export function PedagogicalFeedback({ text, messageKey, values, detail, audio, kind, eventKey, children, essential,
  spokenKey, silent, afterModel, afterVoice }: {
  text: string;
  messageKey?: string;
  values?: MessageValues;
  detail?: string;
  audio?: FrenchAudioKey;
  spokenKey?: SupervisorIntervention['spokenKey'] | 'bravo';
  silent?: boolean;
  afterModel?: Promise<void>;
  afterVoice?: () => void;
  kind: InterventionKind;
  eventKey?: string | number;
  children?: ReactNode;
  essential?: boolean;
}) {
  const supervisor = useSupervisor();
  const { t, legacy, locale } = useUiLocale();
  const pending = useRef<{ model: Promise<void>; scope: string } | null>(null);
  const context = useActivePedagogicalContext();
  const instance = useId();
  const id = JSON.stringify([instance, exerciseScope(context), eventKey, messageKey, values, text, detail]);
  const publish = supervisor?.publish;
  useEffect(() => {
    if (essential || !text) return;
    if (afterModel) {
      const scope = JSON.stringify([locale.id, exerciseScope(context)]);
      if (pending.current?.model === afterModel && pending.current.scope !== scope) return;
      pending.current = { model: afterModel, scope };
    }
    let active = true;
    const send = () => {
      if (!active) return;
      if (!publish) return afterVoice?.();
      publish({ id, kind, text, messageKey, values, detail, audio, context, silent,
        spokenKey: spokenKey === 'bravo' ? pickFrenchEncouragement('bravo') : spokenKey,
        afterVoice: afterVoice && (() => { if (active) afterVoice(); }) });
    };
    if (afterModel) void afterModel.then(send);
    else send();
    // The supervisor owns the lifetime, including when this feedback node re-renders.
    return () => { active = false; };
  }, [id, kind, detail, audio, essential, publish, spokenKey, silent, afterModel, locale.id]);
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
  return useMemo(() => {
    const say = (key: FrenchAudioKey, { enabled = true }: { enabled?: boolean } = {},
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
        audio: key, silent: !enabled, context: current.context }, manual);
    };
    return {
      speakFrenchAudio: say,
      speakFrenchRetry: (options?: { enabled?: boolean }) =>
        say(pickFrenchEncouragement('retry'), options, 'failure'),
    };
  }, [source]);
}
