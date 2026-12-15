import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { localAudioForCaption, localizedAudioText } from '../../curriculum/localization';
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Lightbulb, Volume2, X } from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { resolvePedagogicalCompanion, type ActivePedagogicalContext } from '../../curriculum/tutorConsultationService';
import companion from '../../curriculum/resources/instructions/fr/companion.json';
import { playAudioFileUrl } from '../../utils/soundEngine';
import { FennecHead } from './FennecHead';
import { SlidingPanel } from './SlidingPanel';
import { allowsIntervention, exerciseScope, showsPedagogicalMessage, SupervisorContext, type SupervisorIntervention } from './SupervisorContext';
import { learningNoticeDuration, noticeExpiry, updateSupervisorNotice, type SupervisorNotice } from './supervisorNotice';
import { LearningNotification } from '../learning/LearningNotification';
import { hasExerciseDialog, subscribeModalLayers } from './useModalFocus';
import { useSupervisorPlacement } from './useSupervisorPlacement';

const panelId = 'alif-supervisor-panel';
const controls = 'min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-sky-900 disabled:opacity-50';

export function PedagogicalSupervisorProvider({ children }: { children: ReactNode }) {
  const { t: uiTranslate, legacy: uiLegacy, audio, audioKeyForText, locale, plural } = useUiLocale();
  const { supervisorPreferences: preferences, progress, rewardToast, schoolLevelId } = useProgress();
  const learning = schoolLevelId !== '1P';
  const instanceId = useId();
  const [bubble, setBubble] = useState<HTMLDivElement | null>(null);
  const [source, setSourceState] = useState<{ context: ActivePedagogicalContext | null; page: string }>({ context: null, page: 'home' });
  const sourceRef = useRef(source);
  const [notice, setNotice] = useState<SupervisorNotice | null>(null);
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
  const automaticPlayback = useRef(false);
  const spokenNotice = useRef<string | undefined>(undefined);
  const seen = useRef(new Set<string>());
  const lastReward = useRef<number | null>(null);
  const microphone = source.context?.microphoneActive === true;
  const hidden = dialog || working || !foreground;
  const latest = useRef({ preferences, sound: progress.soundEnabled, hidden, microphone, open, uiTranslate, uiLegacy, audio, locale, learning });
  latest.current = { preferences, sound: progress.soundEnabled, hidden, microphone, open, uiTranslate, uiLegacy, audio, locale, learning };

  const cancelSpeech = useCallback(() => {
    playback.current?.abort();
    playback.current = null;
    automaticPlayback.current = false;
    setSpeech(null);
  }, []);

  const setSource = useCallback((context: ActivePedagogicalContext | null, page: string) => {
    const previous = sourceRef.current;
    if (previous.page !== page || exerciseScope(previous.context) !== exerciseScope(context)) {
      cancelSpeech();
      seen.current.clear();
      setNotice(null);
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
    setNotice((previous) => previous?.event.id === id ? null : previous);
  }, []);

  const speak = useCallback((event: SupervisorIntervention, manual: boolean) => {
    if (event.context && exerciseScope(event.context) !== exerciseScope(sourceRef.current.context)) return;
    const { preferences: policy, sound, hidden: blocked, microphone: recording, open: panelOpen,
      uiTranslate: translate, uiLegacy: legacy, audio: resolveAudio, locale: selectedLocale } = latest.current;
    const caption = event.messageKey ? translate(event.messageKey, event.values, event.text) : legacy(event.text);
    const asset = manual ? event.audio && resolveAudio(event.audio) :
      caption && localAudioForCaption(selectedLocale, caption, event.audio ?? event.messageKey);
    if (!asset || event.silent || !sound || !policy.audio || !allowsIntervention(policy, event.kind) ||
      ((blocked || panelOpen) && !manual) || recording || document.hidden) return;
    if (playback.current && !manual) return;

    cancelSpeech();
    setAudioError(false);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    playback.current = controller;
    automaticPlayback.current = !manual;
    void playAudioFileUrl(asset, {
      signal: controller.signal,
      onStart: () => { if (!controller.signal.aborted) setSpeech(event); },
      onError: () => { if (manual && !controller.signal.aborted) setAudioError(true); },
    }, true).catch(() => {
      if (manual && !controller.signal.aborted) setAudioError(true);
    }).finally(() => {
      window.clearTimeout(timeout);
      if (playback.current === controller) cancelSpeech();
    });
  }, [cancelSpeech]);

  const publish = useCallback((event: SupervisorIntervention, manual = false) => {
    if (event.context && exerciseScope(event.context) !== exerciseScope(sourceRef.current.context)) return;
    if (seen.current.has(event.id)) return;
    if (seen.current.size >= 64) seen.current.clear();
    seen.current.add(event.id);
    if (manual) {
      speak(event, true);
      return;
    }
    const messageKey = event.messageKey ?? (!event.text && event.caption !== false && event.audio ? `audio.${event.audio}` : undefined);
    const text = event.text ?? (messageKey ? latest.current.uiTranslate(messageKey, event.values) : undefined);
    if (text) setNotice((previous) => updateSupervisorNotice(
      previous, { ...event, messageKey, text }, event.text ? 'activity' : 'audio', performance.now(),
      latest.current.learning ? learningNoticeDuration(event.kind, text.length) : undefined,
    ));
  }, [speak]);

  useEffect(() => {
    cancelSpeech();
    setAudioError(false);
  }, [cancelSpeech, locale.id]);

  const noticeEvent = notice?.event;
  useEffect(() => {
    if (noticeEvent && spokenNotice.current === noticeEvent.id) return;
    if (automaticPlayback.current) cancelSpeech();
    if (!noticeEvent) return;
    spokenNotice.current = noticeEvent.id;
    speak(noticeEvent, false);
  }, [noticeEvent, cancelSpeech, speak]);

  useEffect(() => {
    if (hidden || microphone || !preferences.enabled || !preferences.audio || !progress.soundEnabled) cancelSpeech();
    if (!preferences.enabled || dialog || microphone) setOpen(false);
    if (!preferences.enabled) {
      setShowHint(false);
    }
  }, [cancelSpeech, dialog, hidden, microphone, preferences.audio, preferences.enabled, progress.soundEnabled]);

  useEffect(() => {
    if (!notice) return;
    const delay = noticeExpiry(notice, learning ? null : speech, performance.now());
    if (delay === null) return;
    const timer = window.setTimeout(() => withdraw(notice.event.id), delay);
    return () => window.clearTimeout(timer);
  }, [notice, speech, withdraw, learning]);

  const displayedKind = notice?.event.kind;
  const reactionKind = displayedKind && allowsIntervention(preferences, displayedKind)
    ? displayedKind === 'failure' ? 'encouragement' : displayedKind === 'reward' ? 'success' : displayedKind
    : null;
  const reactionId = notice?.event.id;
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

  const openAssistance = useCallback(() => {
    if (latest.current.preferences.enabled) requestAnimationFrame(() => setOpen(true));
  }, []);
  const controller = useMemo(() => ({ preferences, setSource, publish, withdraw, openAssistance }),
    [preferences, setSource, publish, withdraw, openAssistance]);

  useEffect(() => {
    if (!rewardToast || rewardToast.id === lastReward.current) return;
    lastReward.current = rewardToast.id;
    setNotice((previous) => updateSupervisorNotice(previous, {
      id: `reward:${rewardToast.id}`, kind: 'reward', context: sourceRef.current.context,
      text: rewardToast.message, reward: { text: rewardToast.message, stars: rewardToast.starsDelta },
    }, 'reward', performance.now()));
  }, [rewardToast]);

  const displayed = notice?.event;
  const text = displayed?.messageKey
    ? uiTranslate(displayed.messageKey, displayed.values, displayed.text)
    : uiLegacy(displayed?.text);
  const award = displayed?.reward;
  const showText = Boolean(!hidden && !microphone && !open &&
    text && displayed && showsPedagogicalMessage(preferences, displayed.kind));
  const portalHost = typeof document === 'undefined' ? null : document.body;
  const placement = useSupervisorPlacement(portalHost?.querySelector('#root') ?? null, bubble,
    !hidden && (preferences.enabled || (!learning && showText)), preferences.enabled);
  const dismissNotice = () => {
    setNotice(null);
    if (notice && noticeExpiry(notice, speech, performance.now()) === null) cancelSpeech();
  };
  const response = source.context ? resolvePedagogicalCompanion(source.context) : {
    ...companion.fallback, instructionAudio: undefined, encouragementFr: undefined,
  };
  const instructionAudio = source.context?.instructionAudioBlocked ? undefined :
    response.instructionAudio ?? audioKeyForText(response.instructionFr);
  const hintAudio = showHint ? audioKeyForText(response.hintFr) : undefined;
  const panelNotice = displayed && showsPedagogicalMessage(preferences, displayed.kind) ? displayed : undefined;
  const manualFeedback = (panelNotice ? text : undefined) || (preferences.encouragements ? response.encouragementFr : undefined);
  const home = source.page === 'home' || source.page.startsWith('home:');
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
      {portalHost && learning && showText && displayed && text && createPortal(
        <LearningNotification kind={displayed.kind} text={text} close={dismissNotice} />, portalHost
      )}
      {portalHost && (preferences.enabled || (!learning && showText)) && createPortal(
        <div className="pointer-events-none fixed inset-0 z-30" data-supervisor-layer="">
          {preferences.enabled && <button ref={launcher} type="button" aria-label={uiTranslate("screens.pedagogicalSupervisor.text003")} aria-haspopup="dialog"
            aria-controls={open ? panelId : undefined} aria-expanded={open}
            data-alif-supervisor={instanceId} data-state={state} data-animated={preferences.animated}
            data-compact={preferences.compact || !home}
            disabled={hidden || microphone} hidden={!placement.avatar || hidden}
            style={placement.avatar} onClick={() => setOpen(true)}
            className="alif-supervisor absolute h-11 w-11 items-center justify-center rounded-md bg-transparent focus-visible:outline-2 focus-visible:outline-sky-700">
            <FennecHead />
          </button>}
          {!learning && showText && (
            <div ref={setBubble} data-supervisor-bubble={placement.bubble ? 'visible' : 'waiting'}
              style={placement.bubble} className="alif-supervisor-bubble absolute flex flex-wrap items-center justify-end gap-x-1 rounded-2xl border border-sky-200 bg-white py-0.5 pe-0.5 ps-2.5 text-xs text-sky-950 shadow-sm">
              <div dir="auto" role="status" aria-live="polite" data-supervisor-feedback="" className="min-w-0 break-words">
                <strong>{text}</strong>
                {displayed?.detail && <p>{uiLegacy(displayed.detail)}</p>}
                {award?.stars && !displayed?.text?.includes(`+${award.stars} étoile`)
                  ? <span className="ms-2 text-amber-800">{locale.id === 'fr'
                    ? uiTranslate("screens.pedagogicalSupervisor.text001", { p0: award.stars })
                    : plural('rewards.stars', award.stars)}</span> : null}
              </div>
              <button type="button" aria-label={uiTranslate("screens.pedagogicalSupervisor.text004")} onClick={dismissNotice}
                className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-sky-50">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
        </div>, portalHost
      )}
      {portalHost && preferences.enabled && open && !hidden && !microphone && createPortal(
        <SlidingPanel id={panelId} isOpen title={uiTranslate("screens.pedagogicalSupervisor.text003")} onClose={close} returnFocus={() => launcher.current}>
          <div className="space-y-3">
            {preferences.instructions && <p className="font-semibold">{instructionAudio && audio(instructionAudio) ?
              localizedAudioText(locale, instructionAudio) : uiLegacy(response.instructionFr)}</p>}
            {preferences.instructions && instructionAudio && audio(instructionAudio) && preferences.audio &&
              <button type="button" className={controls} disabled={!progress.soundEnabled}
                onClick={() => publish({ id: `instruction:${performance.now()}`, kind: 'instruction',
                  audio: instructionAudio, context: source.context }, true)}>
                <Volume2 className="me-1 inline h-4 w-4" aria-hidden />{uiTranslate("screens.drawAnimalsView.text011")}</button>}
            {preferences.assistance &&
              <button type="button" className={controls} aria-expanded={showHint} onClick={() => setShowHint(!showHint)}>
                <Lightbulb className="me-1 inline h-4 w-4" aria-hidden />{showHint ? uiTranslate("screens.pedagogicalSupervisor.text005") : uiTranslate("screens.pedagogicalSupervisor.text006")}
              </button>}
            {preferences.assistance && showHint && <p role="status">{hintAudio ?
              localizedAudioText(locale, hintAudio) : uiLegacy(response.hintFr)}</p>}
            {preferences.assistance && hintAudio && preferences.audio &&
              <button type="button" className={controls} disabled={!progress.soundEnabled}
                onClick={() => publish({ id: `hint:${performance.now()}`, kind: 'hint',
                  audio: hintAudio, context: source.context }, true)}>
                <Volume2 className="me-1 inline h-4 w-4" aria-hidden />{uiTranslate('actions.listen')}</button>}
            {preferences.text && manualFeedback && <p className="rounded-lg bg-sky-50 p-2" dir="auto">
              {uiLegacy(manualFeedback)}{panelNotice?.detail && <span className="block">{uiLegacy(panelNotice.detail)}</span>}
            </p>}
            {audioError && <p role="status">{uiTranslate("screens.pedagogicalSupervisor.text002")}</p>}
          </div>
        </SlidingPanel>, portalHost
      )}
    </SupervisorContext.Provider>
  );
}
