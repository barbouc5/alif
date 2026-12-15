import { useEffect, useRef, useState } from 'react';
import { AudioLines } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import {
  matchesAnnualAnswer, MAX_ANNUAL_WRITING_LENGTH, MAX_SHORT_ANSWER_LENGTH,
  type AnnualSupport, type AnnualTask,
} from '../curriculum/annualPlan';
import { playCatalogAudio, resolvePublicAssetUrl, stopSpeech } from '../utils/soundEngine';

export type AnnualOutcome = 'correct' | 'review' | 'skipped' | 'practiced';
export interface AnnualResponse {
  readonly outcome: AnnualOutcome;
  readonly assisted: boolean;
  readonly firstTry: boolean;
}

export const annualButton = 'min-h-[44px] rounded-xl border border-sky-200 bg-white px-3 py-2 text-left font-semibold text-sky-950 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-700 disabled:opacity-50';
export const annualPrimary = 'min-h-[44px] rounded-xl bg-sky-700 px-4 py-2 font-semibold text-white hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-sky-900 disabled:opacity-50';
const inputStyle = 'w-full rounded-xl border border-sky-300 bg-white p-3 text-xl leading-loose focus-visible:outline-2 focus-visible:outline-sky-700';

export function ArabicText({ text }: { text: string }) {
  const { activeLanguage } = useCurriculum();
  return <p lang={activeLanguage.bcp47} dir={activeLanguage.readingDirection}
    className={`${activeLanguage.typography.fontClass} whitespace-pre-line break-words text-right text-xl leading-loose text-slate-900 sm:text-2xl`}>{text}</p>;
}

function SupportPanel({ support }: { support: AnnualSupport }) {
  return <section aria-label={support.titleFr ?? 'Support pédagogique'} className="space-y-2 rounded-xl bg-white p-3">
    {support.titleFr && <h3 className="font-bold text-slate-950">{support.titleFr}</h3>}
    {support.textAr && <ArabicText text={support.textAr} />}
    {support.wordsAr && <ArabicText text={support.wordsAr.join('  ·  ')} />}
    {support.illustration && <img src={resolvePublicAssetUrl(support.illustration.path)}
      alt={support.illustration.altFr} className="mx-auto max-h-36 max-w-full object-contain" />}
  </section>;
}

function Observation({ criteria, onAnswer }: {
  criteria: readonly string[];
  onAnswer: (outcome: 'correct' | 'review', helped: boolean) => void;
}) {
  const [observed, setObserved] = useState<number[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [helped, setHelped] = useState(false);
  return <details className="rounded-xl border border-slate-200 bg-white px-3">
    <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Observation par un adulte</summary>
    <p className="mb-2 text-sm">Coche les critères constatés après la réponse.</p>
    {criteria.map((criterion, index) => (
      <label key={criterion} className="flex min-h-[44px] items-center gap-3">
        <input type="checkbox" className="h-5 w-5" checked={observed.includes(index)} onChange={(event) =>
          setObserved(event.target.checked ? [...observed, index] : observed.filter((item) => item !== index))
        } />{criterion}
      </label>
    ))}
    <label className="flex min-h-[44px] items-center gap-3">
      <input type="checkbox" checked={helped} onChange={(event) => setHelped(event.target.checked)} /> L’enfant a reçu de l’aide.
    </label>
    <label className="flex min-h-[44px] items-center gap-3">
      <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> J’ai observé sa réponse.
    </label>
    <button type="button" className={`${annualButton} mb-3`} disabled={!confirmed}
      onClick={() => onAnswer(observed.length === criteria.length ? 'correct' : 'review', helped)}>Confirmer l’observation</button>
  </details>;
}

function Revision({ task, onAnswer }: {
  task: Extract<AnnualTask, { kind: 'revision' }>;
  onAnswer: (outcome: AnnualOutcome, helped?: boolean) => void;
}) {
  const { levelProgress, saveAnnualWriting } = useProgress();
  const { activeLanguage } = useCurriculum();
  const versions = levelProgress.annualWriting?.[task.id] ?? { draft: '' };
  const revising = versions.revision !== undefined;
  const changed = revising && Boolean(versions.revision?.trim()) &&
    versions.draft.trim().normalize('NFC') !== versions.revision?.trim().normalize('NFC');
  return <div className="space-y-3">
    {revising && <details className="rounded-xl bg-sky-50 p-3">
      <summary className="min-h-[44px] cursor-pointer font-semibold">Relire mon premier brouillon</summary>
      <ArabicText text={versions.draft} />
    </details>}
    <label className="block space-y-2 font-semibold">
      <span>{revising ? 'Ma version révisée' : 'Mon brouillon'}</span>
      <textarea rows={4} maxLength={MAX_ANNUAL_WRITING_LENGTH} dir={activeLanguage.readingDirection}
        lang={activeLanguage.bcp47} className={`${inputStyle} ${activeLanguage.typography.fontClass}`}
        value={versions.revision ?? versions.draft}
        onChange={(event) => saveAnnualWriting(task.id, revising
          ? { ...versions, revision: event.target.value }
          : { draft: event.target.value })} />
    </label>
    {revising ? <>
      <p className="font-semibold">Je vérifie ma version</p>
      <ul className="list-disc space-y-1 pl-5">{task.criteriaFr.map((criterion) => <li key={criterion}>{criterion}</li>)}</ul>
      {changed && <Observation criteria={task.criteriaFr} onAnswer={onAnswer} />}
      <button type="button" className={annualPrimary} disabled={!changed}
        onClick={() => onAnswer('practiced')}>Enregistrer la révision</button>
    </> : <button type="button" className={annualPrimary} disabled={!versions.draft.trim()}
      onClick={() => saveAnnualWriting(task.id, { draft: versions.draft, revision: versions.draft })}>Passer à la relecture</button>}
  </div>;
}

export function AnnualTaskPanel({ task, support, soundEnabled, onAttempt, onContinue }: {
  task: AnnualTask;
  support?: AnnualSupport;
  soundEnabled: boolean;
  onAttempt?: (response: AnnualResponse) => void;
  onContinue: (outcome: AnnualOutcome) => void;
}) {
  const [feedback, setFeedback] = useState<AnnualOutcome | null>(null);
  const outcomeRef = useRef<AnnualOutcome | null>(null);
  const continued = useRef(false);
  const [audioStatus, setAudioStatus] = useState<'idle' | 'playing' | 'heard' | 'unavailable'>('idle');
  const [readerReady, setReaderReady] = useState(false);
  const [order, setOrder] = useState<number[]>([]);
  const [response, setResponse] = useState('');
  const [hintUsed, setHintUsed] = useState(false);
  const [retried, setRetried] = useState(false);
  const { activeLanguage } = useCurriculum();
  const listening = task.listenToSupport ? { audioId: support?.audioId } : task.listening;
  const canAnswer = !listening || audioStatus === 'heard' || readerReady;
  useEffect(() => stopSpeech, []);

  function answer(outcome: AnnualOutcome, helped = false) {
    if (outcomeRef.current !== null || continued.current) return;
    stopSpeech();
    outcomeRef.current = outcome;
    setFeedback(outcome);
    onAttempt?.({ outcome, assisted: helped || readerReady || hintUsed || retried, firstTry: !retried });
  }

  function retry() {
    outcomeRef.current = null;
    setFeedback(null);
    setRetried(true);
    setResponse('');
  }

  return (
    <div className="space-y-3">
      {task.promptAr && <ArabicText text={task.promptAr} />}
      {task.promptFr !== task.promptAr && <p dir="auto" className="font-semibold">{task.promptFr}</p>}
      {support && !task.listenToSupport && <SupportPanel support={support} />}
      {task.textAr && <div className="rounded-xl bg-white p-3"><ArabicText text={task.textAr} /></div>}
      {listening && (
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
          {listening.audioId && soundEnabled && (
            <button type="button" className={annualButton} disabled={feedback !== null || audioStatus === 'playing'} onClick={() => {
              const audioId = listening.audioId;
              if (!audioId) return;
              setAudioStatus('playing');
              void playCatalogAudio(audioId, {
                onEnd: () => setAudioStatus('heard'),
                onError: () => setAudioStatus('unavailable'),
              });
            }}><AudioLines className="mr-2 inline h-5 w-5" />{audioStatus === 'idle' ? 'Écouter' : 'Écouter à nouveau'}</button>
          )}
          {audioStatus === 'unavailable' && <p role="status">Audio indisponible. Tu peux passer et reprendre plus tard.</p>}
          {listening.audioId && !soundEnabled && <p>Active le son pour écouter, ou passe pour le moment.</p>}
          {listening.scriptAr && (
            <details className="space-y-2">
              <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Pour l’adulte qui lit</summary>
              <p>Lis en arabe à voix haute pendant que l’enfant regarde ailleurs.</p>
              <ArabicText text={listening.scriptAr} />
              <button type="button" className={annualButton} onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                setReaderReady(true);
              }}>Le texte a été lu</button>
            </details>
          )}
        </div>
      )}
      {task.hintFr && feedback === null && (
        <details className="rounded-xl bg-amber-50 px-3" onToggle={(event) => {
          if (event.currentTarget.open) setHintUsed(true);
        }}>
          <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Un indice</summary>
          <p className="pb-3">{task.hintFr}</p>
        </details>
      )}
      {feedback === null && canAnswer && (task.kind === 'choice' ? (
        <div dir="auto" className="grid gap-2 sm:grid-cols-2">
          {task.options.map((option, index) => (
            <button type="button" key={option} dir="auto" className={annualButton}
              onClick={() => answer(index === task.correctIndex ? 'correct' : 'review')}>{option}</button>
          ))}
        </div>
      ) : task.kind === 'ordering' ? (
        <div className="space-y-2">
          <div dir={activeLanguage.readingDirection} className="flex min-h-[48px] flex-wrap gap-2 rounded-lg bg-sky-50 p-2" aria-label="Ton ordre">
            {order.map((index) => <button type="button" key={index} className={annualButton}
              onClick={() => setOrder(order.filter((item) => item !== index))}>{task.tokens[index]}</button>)}
          </div>
          <div dir={activeLanguage.readingDirection} className="flex flex-wrap gap-2">
            {task.tokens.map((_, i) => (i + 1) % task.tokens.length).filter((index) => !order.includes(index)).map((index) => (
              <button type="button" key={index} className={annualButton} onClick={() => setOrder([...order, index])}>{task.tokens[index]}</button>
            ))}
          </div>
          <button type="button" className={annualPrimary} disabled={order.length !== task.tokens.length}
            onClick={() => answer(order.every((index, position) => task.tokens[index] === task.tokens[position]) ? 'correct' : 'review')}>Vérifier l’ordre</button>
        </div>
      ) : task.kind === 'short-answer' ? (
        <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault();
          if (response.trim()) answer(matchesAnnualAnswer(response, task) ? 'correct' : 'review');
        }}>
          <label className="block space-y-2 font-semibold">
            <span>Ta réponse en arabe</span>
            <input type="text" lang={activeLanguage.bcp47} dir={activeLanguage.readingDirection}
              maxLength={MAX_SHORT_ANSWER_LENGTH} autoComplete="off" spellCheck={false}
              className={`${inputStyle} ${activeLanguage.typography.fontClass}`}
              value={response} onChange={(event) => setResponse(event.target.value)} />
          </label>
          <button type="submit" className={annualPrimary} disabled={!response.trim()}>Vérifier ma réponse</button>
        </form>
      ) : task.kind === 'revision' ? <Revision task={task} onAnswer={answer} />
        : <Observation criteria={task.criteriaFr} onAnswer={answer} />)}
      {feedback === null && (listening || task.kind === 'observation' || task.kind === 'revision') && (
        <button type="button" className={annualButton} onClick={() => answer('skipped')}>Passer pour le moment</button>
      )}
      {feedback !== null && (
        <div className="space-y-2 rounded-xl bg-sky-50 p-3">
          <p role="status">{feedback === 'correct' ? 'Bravo !' : feedback === 'review' ? 'Tu peux t’entraîner encore.'
            : feedback === 'practiced' ? 'Version révisée enregistrée.' : 'Tu pourras y revenir.'}</p>
          {'feedbackFr' in task && feedback !== 'skipped' && <p className="text-sm" dir="auto">{task.feedbackFr}</p>}
          {task.kind === 'short-answer' && feedback === 'review' && <>
            <ArabicText text={task.answersAr[0]} />
            <button type="button" className={annualButton} onClick={retry}>Réessayer</button>
          </>}
          <button type="button" className={annualPrimary} onClick={() => {
            if (continued.current) return;
            continued.current = true;
            onContinue(feedback);
          }}>Continuer</button>
        </div>
      )}
    </div>
  );
}
