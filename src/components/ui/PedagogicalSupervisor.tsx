import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Calculator, Gamepad2, Home, Lightbulb, Mic, Paintbrush, PenLine, Puzzle, Volume2 } from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { resolvePedagogicalCompanion, type ActivePedagogicalContext } from '../../curriculum/tutorConsultationService';
import { FRENCH_PHRASE_MAP } from '../../data/frenchAudioPhrases';
import companion from '../../curriculum/resources/instructions/fr/companion.json';
import { playSupervisorFrench } from '../../utils/soundEngine';
import { SlidingPanel } from './SlidingPanel';
import { allowsIntervention, exerciseScope, SupervisorContext, type SupervisorIntervention } from './SupervisorContext';
import { hasExerciseDialog, subscribeModalLayers } from './useModalFocus';

const icons = {
  'lexical-explorer': BookOpen, 'qcm-recognition': Gamepad2, 'tile-assembly': Puzzle,
  'pair-matching': Gamepad2, 'sequence-ordering': BookOpen, 'writing-slate': PenLine,
  'creative-canvas': Paintbrush, 'number-explorer': Calculator, 'pronunciation-studio': Mic,
};

const panelId = 'alif-supervisor-panel';
const controls = 'min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-sky-900 disabled:opacity-50';

export function PedagogicalSupervisorProvider({ children }: { children: ReactNode }) {
  const { supervisorPreferences: preferences, progress, rewardToast, dismissToast } = useProgress();
  const instanceId = useId();
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null);
  const [statusAnchor, setStatusAnchor] = useState<HTMLDivElement | null>(null);
  const [source, setSourceState] = useState<{ context: ActivePedagogicalContext | null; page: string }>({ context: null, page: 'home' });
  const sourceRef = useRef(source);
  const [message, setMessage] = useState<SupervisorIntervention | null>(null);
  const [caption, setCaption] = useState<SupervisorIntervention | null>(null);
  const [reaction, setReaction] = useState<'success' | 'encouragement' | null>(null);
  const [speech, setSpeech] = useState<SupervisorIntervention | null>(null);
  const [open, setOpen] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [working, setWorking] = useState(false);
  const [foreground, setForeground] = useState(true);
  const dialog = useSyncExternalStore(subscribeModalLayers, hasExerciseDialog, () => false);
  const launcher = useRef<HTMLButtonElement>(null);
  const playback = useRef<AbortController | null>(null);
  const seen = useRef(new Set<string>());
  const lastReward = useRef<number | null>(null);
  const rewardScope = useRef<string | null>(null);
  const scope = JSON.stringify([source.page, exerciseScope(source.context)]);
  const microphone = source.context?.microphoneActive === true;
  const hidden = dialog || working || !foreground;
  const latest = useRef({ preferences, sound: progress.soundEnabled, hidden, microphone });
  latest.current = { preferences, sound: progress.soundEnabled, hidden, microphone };

  const cancelSpeech = useCallback(() => {
    playback.current?.abort();
    playback.current = null;
    setSpeech(null);
  }, []);

  const setSource = useCallback((context: ActivePedagogicalContext | null, page: string) => {
    const previous = sourceRef.current;
    if (previous.page !== page || exerciseScope(previous.context) !== exerciseScope(context)) {
      cancelSpeech();
      seen.current.clear();
      setMessage(null);
      setCaption(null);
      setOpen(false);
      setShowHint(false);
      setAudioError(false);
      setWorking(false);
    }
    if (context?.microphoneActive) cancelSpeech();
    sourceRef.current = { context, page };
    setSourceState(sourceRef.current);
  }, [cancelSpeech]);

  const withdraw = useCallback((id: string) => {
    setMessage((previous) => previous?.id === id ? null : previous);
  }, []);

  const publish = useCallback((event: SupervisorIntervention, manual = false) => {
    const { preferences: policy, sound, hidden: blocked, microphone: recording } = latest.current;
    if (!allowsIntervention(policy, event.kind)) return;
    if (event.context && exerciseScope(event.context) !== exerciseScope(sourceRef.current.context)) return;
    if (seen.current.has(event.id)) return;
    if (seen.current.size >= 64) seen.current.clear();
    seen.current.add(event.id);
    if (event.text && policy.text) setMessage(event);
    if (event.audio && policy.text && !manual && !event.text) {
      const text = FRENCH_PHRASE_MAP[event.audio]?.text;
      if (text) setCaption({ ...event, text });
    }
    if (!event.audio || !sound || !policy.audio || (blocked && !manual) || recording || document.hidden) return;
    if (playback.current && !manual) return;

    cancelSpeech();
    setAudioError(false);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    playback.current = controller;
    void playSupervisorFrench(event.audio, {
      signal: controller.signal,
      onStart: () => { if (!controller.signal.aborted) setSpeech(event); },
      onError: () => { if (manual && !controller.signal.aborted) setAudioError(true); },
    }).catch(() => {
      if (manual && !controller.signal.aborted) setAudioError(true);
    }).finally(() => {
      window.clearTimeout(timeout);
      if (playback.current === controller) cancelSpeech();
    });
  }, [cancelSpeech]);

  useEffect(() => {
    if (hidden || microphone || !preferences.enabled || !preferences.audio || !progress.soundEnabled) cancelSpeech();
    if (!preferences.enabled || dialog || microphone) setOpen(false);
    if (!preferences.enabled) {
      setMessage(null);
      setCaption(null);
      setShowHint(false);
    }
  }, [cancelSpeech, dialog, hidden, microphone, preferences.audio, preferences.enabled, progress.soundEnabled]);

  useEffect(() => {
    if (!message || message.essential) return;
    const timer = window.setTimeout(() => withdraw(message.id), 5200);
    return () => window.clearTimeout(timer);
  }, [message, withdraw]);

  useEffect(() => {
    if (!caption) return;
    const timeout = window.setTimeout(() => setCaption(null), 3600);
    return () => window.clearTimeout(timeout);
  }, [caption]);

  const reactionKind = message?.kind ?? caption?.kind;
  const reactionId = message?.id ?? caption?.id;
  useEffect(() => {
    if (reactionKind !== 'success' && reactionKind !== 'encouragement') {
      setReaction(null);
      return;
    }
    setReaction(reactionKind);
    const timeout = window.setTimeout(() => setReaction(null), 900);
    return () => window.clearTimeout(timeout);
  }, [reactionKind, reactionId]);

  useEffect(() => {
    if (!preferences.enabled) return;
    const editing = (target: EventTarget | null) => target instanceof HTMLElement &&
      Boolean(target.closest('input:not([type=checkbox]), textarea, [contenteditable=true]'));
    const pointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('main canvas')) {
        if (drawing === null) drawing = event.pointerId;
        cancelSpeech();
        setWorking(true);
      }
    };
    let drawing: number | null = null;
    const pointerEnd = (event: PointerEvent) => {
      if (drawing !== event.pointerId) return;
      drawing = null;
      setWorking(editing(document.activeElement));
    };
    const focus = () => {
      const busy = editing(document.activeElement);
      if (busy) cancelSpeech();
      setWorking(drawing !== null || busy);
    };
    const visible = () => {
      if (document.hidden) {
        drawing = null;
        setWorking(false);
        cancelSpeech();
      }
      setForeground(!document.hidden);
    };
    const blur = () => {
      drawing = null;
      setWorking(false);
      cancelSpeech();
    };
    document.addEventListener('pointerdown', pointerDown, true);
    document.addEventListener('pointerup', pointerEnd, true);
    document.addEventListener('pointercancel', pointerEnd, true);
    document.addEventListener('lostpointercapture', pointerEnd, true);
    document.addEventListener('focusin', focus);
    document.addEventListener('focusout', focus);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('blur', blur);
    visible();
    return () => {
      document.removeEventListener('pointerdown', pointerDown, true);
      document.removeEventListener('pointerup', pointerEnd, true);
      document.removeEventListener('pointercancel', pointerEnd, true);
      document.removeEventListener('lostpointercapture', pointerEnd, true);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('focusout', focus);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('blur', blur);
      cancelSpeech();
    };
  }, [cancelSpeech, preferences.enabled]);

  const controller = useMemo(() => ({ preferences, setAnchor, setStatusAnchor, setSource, publish, withdraw }),
    [preferences, setSource, publish, withdraw]);

  if (rewardToast && rewardToast.id !== lastReward.current) {
    lastReward.current = rewardToast.id;
    rewardScope.current = scope;
  }
  const reward = rewardScope.current === scope && rewardToast ? {
    id: `reward:${rewardToast.id}`, kind: 'success' as const, context: source.context,
    text: rewardToast.message, reward: { text: rewardToast.message, stars: rewardToast.starsDelta },
  } : null;
  const displayed = message ?? reward ?? caption;
  const text = displayed?.text;
  const award = reward?.reward;
  const showText = preferences.text && !hidden && !microphone && !open &&
    displayed && allowsIntervention(preferences, displayed.kind);
  const response = source.context ? resolvePedagogicalCompanion(source.context) : {
    ...companion.fallback, instructionAudio: undefined, encouragementFr: undefined,
  };
  const instructionAudio = response.instructionAudio as keyof typeof FRENCH_PHRASE_MAP | undefined;
  const manualFeedback = text || (preferences.encouragements ? response.encouragementFr : undefined);
  const home = source.page === 'home' || source.page.startsWith('home:');
  const Icon = source.context ? icons[source.context.toolId] ?? Gamepad2 : home ? Home : Gamepad2;
  const state = hidden ? 'hidden' : microphone ? 'listening' : speech ? 'speaking' : open ? 'assistance'
    : reaction ?? (preferences.compact || !home ? 'compact' : 'idle');

  const close = () => {
    setOpen(false);
    setShowHint(false);
    cancelSpeech();
  };

  return (
    <SupervisorContext.Provider value={controller}>
      {children}
      {preferences.enabled && anchor && createPortal(
        <button ref={launcher} type="button" aria-label="Superviseur Alif" aria-haspopup="dialog"
          aria-controls={open ? panelId : undefined} aria-expanded={open}
          data-alif-supervisor={instanceId} data-state={state} data-animated={preferences.animated}
          disabled={hidden || microphone} onClick={() => { if (!hidden && !microphone) setOpen(true); }}
          className="alif-supervisor relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-sky-50">
          <img src="/assets/home/hero-lion.webp" alt="" className="alif-supervisor-lion h-8 w-8 object-contain" />
          <Icon aria-hidden className="absolute bottom-0 right-0 h-4 w-4 rounded-full bg-white p-0.5 text-sky-800" />
          <span aria-hidden className="alif-supervisor-voice"><i /><i /><i /></span>
        </button>, anchor
      )}
      {preferences.enabled && preferences.text && statusAnchor && createPortal(
        <div role="status" aria-live="polite" data-supervisor-feedback=""
          className="flex h-full items-start gap-2 px-2 py-0.5 text-sm text-sky-950">
          {showText && text && (
            <div dir="auto" className="h-full min-w-0 flex-1 overflow-y-auto break-words rounded-lg bg-sky-50 px-2 py-1 font-semibold">
              {text}
              {award?.stars && !text.includes(`+${award.stars} étoile`)
                ? <span className="ms-2 text-xs text-amber-800">+{award.stars} étoiles</span> : null}
            </div>
          )}
        </div>, statusAnchor
      )}
      {preferences.enabled && open && !hidden && !microphone && createPortal(
        <SlidingPanel id={panelId} isOpen title="Superviseur Alif" onClose={close} returnFocus={() => launcher.current}>
          <div className="space-y-3">
            {preferences.instructions && <p className="font-semibold">{response.instructionFr}</p>}
            {preferences.instructions && instructionAudio && preferences.audio &&
              <button type="button" className={controls} disabled={!progress.soundEnabled}
                onClick={() => publish({ id: `instruction:${performance.now()}`, kind: 'instruction',
                  audio: instructionAudio, context: source.context }, true)}>
                <Volume2 className="me-1 inline h-4 w-4" aria-hidden />Écouter la consigne
              </button>}
            {preferences.assistance &&
              <button type="button" className={controls} aria-expanded={showHint} onClick={() => setShowHint(!showHint)}>
                <Lightbulb className="me-1 inline h-4 w-4" aria-hidden />{showHint ? 'Masquer l’indice' : 'Un indice'}
              </button>}
            {preferences.assistance && showHint && <p role="status">{response.hintFr}</p>}
            {preferences.text && manualFeedback && <p className="rounded-lg bg-sky-50 p-2" dir="auto">{manualFeedback}</p>}
            {preferences.text && award && message && award.text !== message.text &&
              <p className="text-sm text-amber-900">{award.text}</p>}
            {audioError && <p role="status">Cet audio est indisponible.</p>}
          </div>
        </SlidingPanel>, document.body
      )}
      {!preferences.enabled && award && createPortal(
        <div role="status" className="fixed bottom-[68px] left-3 right-3 z-40 flex items-center gap-2 rounded-xl border border-amber-200 bg-white p-2 shadow sm:left-auto sm:max-w-sm">
          <p className="flex-1 text-sm font-bold">{award.text}{award.stars ? ` +${award.stars} étoiles` : ''}</p>
          <button className={controls} onClick={dismissToast}>Fermer</button>
        </div>, document.body
      )}
    </SupervisorContext.Provider>
  );
}
