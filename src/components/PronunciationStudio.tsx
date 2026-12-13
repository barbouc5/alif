import { useUiLocale } from '../curriculum/UiLocaleContext';
import { useReportPedagogicalExercise } from '../curriculum/ActivePedagogyContext';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Mic, Square, Volume2 } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { VOCAL_CRITERIA, type VocalContentType, type VocalTarget } from '../curriculum/languages/linguisticAdapter';
import { resolveStaticResourceAudio, type PedagogicalResource } from '../curriculum/pedagogicalResources';
import type { PracticeDifficulty, ResolvedPracticeConfig } from '../curriculum/practiceConfig';
import { practiceInstructions } from '../curriculum/resources/instructions/fr/companion.json';
import { getVocalRecordingDuration } from '../curriculum/vocalDuration';
import { setAudioMode, useAudioConfig } from '../utils/audioModeConfig';
import { playAudioFileUrl, stopSpeech } from '../utils/soundEngine';
import { startVocalCapture } from '../utils/vocalCapture';
import { evaluateVocalPractice, getVocalPracticeAccess, type VocalPracticeOutcome } from '../utils/vocalPractice';
import { readStoredVoiceConsent, storeVoiceConsent, VOICE_CONSENT_STORAGE_KEY } from '../utils/vocalPronunciation';
import { PracticeActivity, PracticeText, practiceButton, usePracticeSession } from './ui/PracticeActivity';
import { PedagogicalFeedback } from './ui/SupervisorContext';

function feedback(outcome: VocalPracticeOutcome): string {
  switch (outcome.reason) {
    case 'silence': return 'Je n’ai pas entendu de voix assez claire. Rapproche-toi du micro et réessaie.';
    case 'local': return 'Voix détectée. Ton essai a été fait en mode Local, sans évaluation.';
    case 'consent': return 'Prononciation non évaluée. Une autorisation parentale est nécessaire.';
    case 'quota': return 'L’évaluation est en pause. Tu peux réessayer plus tard ou t’entraîner en mode Local.';
    case 'offline': return 'La connexion est indisponible. Tu peux t’entraîner en mode Local.';
    case 'microphone': return 'Le micro est indisponible. Vérifie son autorisation et réessaie.';
    case 'recording': return 'Le son a mal été enregistré. Tu peux réessayer.';
    case 'unavailable': return 'Le service d’évaluation est indisponible. Tu peux t’entraîner en mode Local.';
    case 'invalid-response': return 'La réponse du service vocal n’a pas pu être interprétée. Tu peux réessayer.';
  }
  switch (outcome.status) {
    case 'correct': return 'Bravo, j’ai reconnu ce que tu devais dire !';
    case 'incorrect': return 'À réessayer. Reprends doucement depuis le début.';
    default: return 'Je n’ai pas assez bien entendu pour décider. Tu peux réessayer.';
  }
}

export function PronunciationStudio(props: { activityId: string; initialDifficultyId?: string; onBack?: () => void }) {
  return (
    <PracticeActivity {...props} toolId="pronunciation-studio">
      {(config, difficulty) => <VocalSession config={config} difficulty={difficulty} />}
    </PracticeActivity>
  );
}

function VocalSession({ config, difficulty }: { config: ResolvedPracticeConfig; difficulty: PracticeDifficulty }) {
  const session = usePracticeSession('pronunciation-studio', config, difficulty);
  return !session.item ? <p role="status" className="p-4"><PedagogicalFeedback kind="information" text="Séance terminée." essential /></p> : (
    <VocalExercise key={session.item.id} item={session.item} difficulty={difficulty} session={session} />
  );
}

function VocalExercise({ item, difficulty, session }: {
  item: PedagogicalResource;
  difficulty: PracticeDifficulty;
  session: ReturnType<typeof usePracticeSession>;
}) {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { activeResources } = useCurriculum();
  const { progress } = useProgress();
  const live = useAudioConfig().mode === 'gemini-live';
  const [consent, setConsent] = useState(readStoredVoiceConsent);
  const [phase, setPhase] = useState<'idle' | 'opening' | 'recording' | 'evaluating'>('idle');
  const [outcome, setOutcome] = useState<VocalPracticeOutcome | null>(null);
  const [audioError, setAudioError] = useState(false);
  const [participated, setParticipated] = useState(false);
  const measuredAttempts = useRef(0);
  const succeeded = useRef(false);
  const current = useRef<AbortController | null>(null);
  const finish = useRef<(() => void) | null>(null);
  const audio = difficulty.audioEnabled && resolveStaticResourceAudio(item.audioKeys, activeResources);
  const audioRequest = useRef(0);
  const contentType = item.contentType as VocalContentType;
  const instructionFr = difficulty.instructionFr ?? practiceInstructions.vocal[contentType];
  const duration = getVocalRecordingDuration(contentType, item.baseLetterCount ?? 1, difficulty.maxRecordingMs);
  useReportPedagogicalExercise({
    difficultyId: difficulty.id, resourceId: item.id, contentType, instructionFr, outcome: outcome?.status,
    microphoneActive: phase === 'recording',
  });

  const busy = phase !== 'idle';

  const cancel = useCallback(() => {
    current.current?.abort();
    current.current = null;
    finish.current = null;
    setPhase('idle');
  }, []);

  useEffect(() => {
    cancel();
    setOutcome(null);
  }, [cancel, consent, live]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.hidden) cancel();
    }
    function onStorage(event: StorageEvent) {
      if (event.key !== VOICE_CONSENT_STORAGE_KEY && event.key !== null) return;
      if (!readStoredVoiceConsent()) cancel();
      setConsent(readStoredVoiceConsent());
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('storage', onStorage);
    return () => {
      current.current?.abort();
      current.current = null;
      audioRequest.current += 1;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [cancel]);

  async function start() {
    if (current.current || (live && !readStoredVoiceConsent())) return;
    stopSpeech();
    setOutcome(null);
    setPhase('opening');
    const controller = new AbortController();
    current.current = controller;
    const target: VocalTarget = {
      contentType, text: item.text,
      criterion: difficulty.evaluationCriterion ?? VOCAL_CRITERIA[contentType],
      letterName: contentType === 'letter' ? item.vocalizedText : undefined,
    };
    try {
      const capture = startVocalCapture({
        signal: controller.signal, durationMs: duration, captureAudio: getVocalPracticeAccess() === 'ready',
        onListening: () => setPhase('recording'),
      });
      finish.current = capture.finish;
      const recorded = await capture.result;
      if (current.current !== controller) return;
      if (live) setPhase('evaluating');
      const result = await evaluateVocalPractice(recorded, target, controller.signal);
      if (!result || current.current !== controller) return;
      setOutcome(result);
      if (recorded.hasVoice) setParticipated(true);
      if (!succeeded.current && (result.status === 'correct' || result.status === 'incorrect')) {
        const correct = result.status === 'correct';
        session.record({
          type: correct ? 'answer_correct' : 'answer_incorrect',
          measurable: true,
          firstTry: correct && measuredAttempts.current === 0,
        });
        measuredAttempts.current += 1;
        succeeded.current = correct;
      }
    } catch {
      if (current.current === controller) setOutcome({ status: 'technical', reason: 'microphone' });
    } finally {
      if (current.current === controller) {
        current.current = null;
        finish.current = null;
        setPhase('idle');
      }
    }
  }

  const nextLabel = session.index + 1 < session.total ? 'Suivant' : 'Terminer';
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 p-2 text-center">
      <p className="text-sm font-semibold">{session.index + 1} / {session.total} · {uiLegacy(instructionFr)}</p>
      <PracticeText item={item} />
      {audio ? (
        <button type="button" className={practiceButton} disabled={busy || !progress.soundEnabled} onClick={() => {
          const request = ++audioRequest.current;
          setAudioError(false);
          const fail = () => { if (request === audioRequest.current) setAudioError(true); };
          void playAudioFileUrl(audio, { onError: fail }).catch(fail);
        }}><Volume2 className="mr-1 inline h-4 w-4" aria-hidden />{uiTranslate("screens.pronunciationStudio.text001")}</button>
      ) : difficulty.audioEnabled && <p className="text-sm text-slate-600">{uiTranslate("screens.pronunciationStudio.text002")}</p>}
      {audioError && <p role="status">{uiTranslate("screens.writingSlateGame.text002")}</p>}

      {live ? (
        <div className="space-y-2 text-sm">
          {!consent && <p>{uiTranslate("screens.pronunciationStudio.text003")}</p>}
          <button type="button" className={practiceButton} onClick={() => {
            cancel();
            storeVoiceConsent(!consent);
            setConsent(!consent);
          }}>{consent ? uiTranslate("screens.pronunciationStudio.text006") : uiTranslate("screens.pronunciationStudio.text007")}</button>
          {!consent && <button type="button" className={practiceButton} onClick={() => setAudioMode('mp3')}>{uiTranslate("screens.pronunciationStudio.text004")}</button>}
        </div>
      ) : <p className="text-sm text-slate-600">{uiTranslate("screens.pronunciationStudio.text005")}</p>}

      <div className="flex flex-wrap justify-center gap-2">
        {phase === 'recording' ? (
          <button type="button" className={practiceButton} onClick={() => finish.current?.()}>
            <Square className="mr-1 inline h-4 w-4" aria-hidden />{uiTranslate("actions.stop")}</button>
        ) : (
          <button type="button" className={practiceButton} disabled={busy || (live && !consent)} onClick={() => void start()}>
            <Mic className="mr-1 inline h-4 w-4" aria-hidden />{outcome ? uiTranslate("actions.retry") : uiTranslate("screens.pronunciationStudio.text008")}
          </button>
        )}
        {busy && <button type="button" className={practiceButton} onClick={cancel}>{uiTranslate("actions.cancel")}</button>}
      </div>
      {busy && <p role="status">{
        phase === 'opening' ? uiTranslate("screens.pronunciationStudio.text009") : phase === 'recording' ? uiTranslate("screens.pronunciationStudio.text010") : uiTranslate("screens.pronunciationStudio.text011")
      }</p>}
      {outcome && (outcome.status === 'correct' || outcome.status === 'incorrect' || outcome.status === 'uncertain' ? (
        <PedagogicalFeedback kind={outcome.reason === 'silence' ? 'warning' :
          outcome.status === 'correct' ? 'success' : outcome.status === 'incorrect' ? 'failure' : 'encouragement'}
          text={feedback(outcome)} />
      ) : <p role="status" className="text-sm text-slate-700">{feedback(outcome)}</p>)}
      {live && outcome?.status === 'technical' && outcome.reason !== 'microphone' && (
        <button type="button" className={practiceButton} onClick={() => setAudioMode('mp3')}>{uiTranslate("screens.pronunciationStudio.text004")}</button>
      )}
      {(participated || outcome?.status === 'technical') && (
        <button type="button" className={practiceButton} disabled={busy} onClick={() => {
          if (participated) session.complete(measuredAttempts.current > 0, succeeded.current);
          session.next();
        }}>
          {succeeded.current && <CheckCircle2 aria-label={uiTranslate("screens.letterHuntGame.text015")} className="me-1 inline h-4 w-4 text-emerald-700" />}
          {participated ? nextLabel : uiTranslate("screens.writingSlateGame.text004")}
        </button>
      )}
    </div>
  );
}
