import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AudioLines } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import {
  matchesAnnualAnswer, MAX_ANNUAL_WRITING_LENGTH, MAX_SHORT_ANSWER_LENGTH,
  type AnnualSupport, type AnnualTask,
} from '../curriculum/annualPlan';
import { ANNUAL_TASK_CATALOG } from '../curriculum/toolRegistry';
import { matchesTileSequence } from '../curriculum/tileAssembly';
import { ArabicInput } from './ui/ArabicInput';
import { SlateCanvas } from './ui/SlateCanvas';
import { practiceButton } from './ui/PracticeActivity';
import { playCatalogAudio, resolvePublicAssetUrl, stopSpeech } from '../utils/soundEngine';
import { parseVisualToken } from '../utils/alifWordBank';
import { WordVisual } from './WordVisual';
import { PedagogicalFeedback, useSupervisor } from './ui/SupervisorContext';
import { learningPrimary } from './learning/LearningPage';
import type { LearningModel } from '../curriculum/learningPresentation';

export type AnnualOutcome = 'correct' | 'review' | 'skipped' | 'practiced';
export interface AnnualResponse {
  readonly outcome: AnnualOutcome;
  readonly assisted: boolean;
  readonly firstTry: boolean;
}

export const annualButton = `${practiceButton} py-2 text-left text-slate-900 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-700`;
export const annualPrimary = 'min-h-[44px] rounded-xl bg-sky-700 px-4 py-2 font-semibold text-white hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-sky-900 disabled:opacity-50';

export function ArabicText({ text, focus }: { text: string; focus?: string }) {
  const { activeLanguage } = useCurriculum();
  const index = focus ? text.indexOf(focus) : -1;
  return <p lang={activeLanguage.bcp47} dir={activeLanguage.readingDirection}
    className={`${activeLanguage.typography.fontClass} whitespace-pre-line break-words text-right text-xl leading-loose text-slate-900 sm:text-2xl`}>
    {focus && index >= 0 ? <>{text.slice(0, index)}<mark className="rounded bg-amber-200 text-slate-950">
      {focus}</mark>{text.slice(index + focus.length)}</> : text}
  </p>;
}

function SupportImage({ illustration }: { illustration: NonNullable<AnnualSupport['illustration']> }) {
  const size = 'mx-auto h-20 w-20 max-w-full object-contain sm:h-28 sm:w-28';
  if (illustration.path) return <img src={resolvePublicAssetUrl(illustration.path)} alt={illustration.altFr} className={size} />;
  return <div role="img" aria-label={illustration.altFr} className={size}>
    <WordVisual visual={parseVisualToken(illustration.visualToken, 'book')} className="h-full w-full" />
  </div>;
}

export function SupportPanel({ support, focus, onPlay, hideTitle = false }: {
  support: AnnualSupport;
  focus?: string;
  onPlay?: (audioId: string) => void;
  hideTitle?: boolean;
}) {
  function audioButton(id: string, label: string) {
    return <button type="button" aria-label={label} title={label} data-catalog-audio={id}
      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100"
      onClick={() => onPlay?.(id)}><AudioLines className="h-5 w-5" aria-hidden="true" /></button>;
  }
  const visibleTitle = hideTitle ? undefined : support.titleFr;
  const threeCards = support.cards?.length === 3;
  return <section aria-label={support.titleFr ?? 'Support pédagogique'} className="space-y-2 rounded-xl bg-white px-2 py-2 sm:px-3">
    {(visibleTitle || (support.audioId && onPlay)) && <div className="flex items-center justify-between gap-2">
      {visibleTitle && <h3 className="font-bold text-slate-950">{visibleTitle}</h3>}
      {support.audioId && onPlay && audioButton(support.audioId, 'Écouter le modèle')}
    </div>}
    {support.textAr && <ArabicText text={support.textAr} focus={focus} />}
    {support.wordsAr && <ArabicText text={support.wordsAr.join('  ·  ')} />}
    {support.illustration && <SupportImage illustration={support.illustration} />}
    {support.cards && <ul aria-label="Exemples à comparer" className={`grid grid-cols-2 gap-2 ${threeCards ? 'sm:grid-cols-3' : ''}`}>
      {support.cards.map((card, index) => <li key={index}
        className={`flex min-w-0 gap-1 rounded-xl bg-sky-50 px-2 py-2 ${
          threeCards && index === 2
            ? 'col-span-2 flex-wrap items-center justify-between sm:col-span-1 sm:flex-col sm:items-stretch sm:justify-start'
            : 'flex-col'}`}>
        <div className="flex items-center justify-between gap-1 text-sm">
          <p className="break-words font-semibold">{card.labelFr}</p>
          {card.audioId && onPlay && audioButton(card.audioId, `Écouter · ${card.audioLabelFr ?? card.labelFr}`)}
        </div>
        {card.illustration && <SupportImage illustration={card.illustration} />}
        {card.textAr && <ArabicText text={card.textAr} focus={card.focusAr} />}
      </li>)}
    </ul>}
    {support.adultFr && <details className="rounded-lg bg-amber-50 px-2 text-sm">
      <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Avec un adulte</summary>
      <p className="pb-2">{support.adultFr}</p>
    </details>}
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
  const versions = levelProgress.annualWriting?.[task.id] ?? { draft: '' };
  const revising = versions.revision !== undefined;
  const changed = revising && Boolean(versions.revision?.trim()) &&
    versions.draft.trim().normalize('NFC') !== versions.revision?.trim().normalize('NFC');
  return <div className="space-y-3">
    {revising && <details className="rounded-xl bg-sky-50 p-3">
      <summary className="min-h-[44px] cursor-pointer font-semibold">Relire mon premier brouillon</summary>
      <ArabicText text={versions.draft} />
    </details>}
    <ArabicInput key={revising ? 'revision' : 'draft'} label={revising ? 'Ma version révisée' : 'Mon brouillon'}
      multiline maxLength={MAX_ANNUAL_WRITING_LENGTH} value={versions.revision ?? versions.draft}
      onChange={(value) => saveAnnualWriting(task.id, revising ? { ...versions, revision: value } : { draft: value })} />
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

function Manuscript({ task, compared, onCompare, onAnswer }: {
  task: Extract<AnnualTask, { kind: 'short-answer' }>;
  compared: boolean;
  onCompare: () => void;
  onAnswer: (outcome: AnnualOutcome, helped?: boolean) => void;
}) {
  const [ink, setInk] = useState(false);
  return <div className="space-y-3" data-pedagogical-tool="writing-slate">
    <div className="flex h-[275px] flex-col sm:h-[350px]">
      <SlateCanvas square={false} onInkChange={setInk}
        prompt={<p>Écris ta réponse sur l’ardoise, puis compare-la au modèle.</p>}
        controls={<button type="button" className={annualButton} disabled={!ink || compared} onClick={onCompare}>Comparer au modèle</button>} />
    </div>
    {compared && <>
      <div className="rounded-xl bg-sky-50 p-3">
        <ArabicText text={task.answersAr[0]} />
        <p>{task.feedbackFr}</p>
      </div>
      {ink && <Observation criteria={['La réponse et les signes demandés sont conformes.']}
        onAnswer={(outcome) => onAnswer(outcome, true)} />}
      <button type="button" className={annualPrimary} onClick={() => onAnswer('practiced', true)}>Terminer sans évaluation</button>
    </>}
  </div>;
}

export function AnnualTaskPanel({ writing, task, support, layout, soundEnabled, lastSkip, onAttempt, onContinue, assisted = false, onReview, continueTarget }: {
  lastSkip: React.RefObject<number>;
  writing?: boolean;
  task: AnnualTask;
  support?: AnnualSupport;
  layout?: LearningModel;
  soundEnabled: boolean;
  assisted?: boolean;
  onReview?: () => void;
  continueTarget?: HTMLElement | null;
  onAttempt?: (response: AnnualResponse) => void;
  onContinue: (outcome: AnnualOutcome) => void;
}) {
  const [feedback, setFeedback] = useState<AnnualOutcome | null>(null);
  const outcomeRef = useRef<AnnualOutcome | null>(null);
  const continued = useRef(false);
  const [audioStatus, setAudioStatus] = useState<'idle' | 'playing' | 'heard' | 'unavailable'>('idle');
  const [reading, setReading] = useState<'neutral' | 'assisted' | null>(null);
  const [order, setOrder] = useState<number[]>([]);
  const { levelProgress, saveAnnualWriting } = useProgress();
  const [response, setResponse] = useState(() => task.kind === 'short-answer' ? levelProgress.annualWriting?.[task.id]?.draft ?? '' : '');
  function editResponse(value: string) {
    setResponse(value);
    saveAnnualWriting(task.id, { draft:value });
  }
  const [hintUsed, setHintUsed] = useState(false);
  const [retried, setRetried] = useState(false);
  const [handwriting, setHandwriting] = useState(false);
  const [compared, setCompared] = useState(false);
  const [observationInk, setObservationInk] = useState(false);
  const supervisor = useSupervisor();
  const messageScope = useId();
  const feedbackNumber = useRef(0);
  const lastHint = useRef(-Infinity);
  const quietSkip = useRef(false);
  const registeredTool = ANNUAL_TASK_CATALOG[task.kind].sharedTool;
  const { activeLanguage } = useCurriculum();
  const listening = task.listenToSupport ? { audioId: support?.audioId } : task.listening;
  const canAnswer = !listening || audioStatus === 'heard' || reading !== null;
  useEffect(() => stopSpeech, []);

  function answer(outcome: AnnualOutcome, helped = false) {
    if (outcomeRef.current !== null || continued.current) return;
    stopSpeech();
    if (task.kind === 'short-answer' && outcome !== 'skipped') saveAnnualWriting(task.id,{draft:''});
    feedbackNumber.current += 1;
    const now = performance.now();
    quietSkip.current = outcome === 'skipped' && now - lastSkip.current < 5000;
    lastSkip.current = outcome === 'skipped' ? now : -Infinity;
    outcomeRef.current = outcome;
    setFeedback(outcome);
    onAttempt?.({ outcome, assisted: assisted || helped || reading === 'assisted' || hintUsed || retried, firstTry: !retried });
  }

  function confirmReading(event: React.MouseEvent<HTMLButtonElement>, role: 'neutral' | 'assisted') {
    event.currentTarget.closest('details')?.removeAttribute('open');
    setReading(role);
  }

  function retry() {
    outcomeRef.current = null;
    setFeedback(null);
    setRetried(true);
    setResponse('');
    setCompared(false);
    setOrder([]);
  }

  const feedbackText = feedback === 'correct' ? 'Bravo !' : feedback === 'review' ? 'Tu peux t’entraîner encore.'
    : feedback === 'practiced' ? (task.kind === 'revision' ? 'Version révisée enregistrée.' : 'Entraînement sur l’ardoise terminé.')
    : 'Tu pourras y revenir.';
  const correction = feedback !== 'skipped' && 'feedbackFr' in task ? task.feedbackFr : undefined;
  const retryable = feedback === 'review' && (task.kind === 'ordering' || task.kind === 'short-answer' || task.kind === 'choice');
  const continueButton = <button type="button" className={learningPrimary} disabled={feedback === null}
    onClick={() => {
      if (feedback === null || continued.current) return;
      continued.current = true;
      onContinue(feedback);
    }}>{feedback === null ? 'Suivant' : 'Continuer'}</button>;

  return (
    <div className={layout === 'reading' ? 'grid items-start gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-5' : 'space-y-3'}
      data-pedagogical-tool={registeredTool ?? undefined}>
      {support && !task.listenToSupport && <SupportPanel support={support} />}
      <div className="min-w-0 space-y-3">
      {task.promptAr && <ArabicText text={task.promptAr} />}
      {task.promptFr !== task.promptAr && <p dir="auto" className="font-semibold">{task.promptFr}</p>}
      {task.textAr && <div className="rounded-xl bg-white p-3"><ArabicText text={task.textAr} /></div>}
      {listening && (
        <div className={layout === 'listening'
          ? 'space-y-2 rounded-2xl bg-[#eaf3ef] px-3 py-4 text-center [&_details]:text-left'
          : 'space-y-2 rounded-xl bg-[#eaf3ef] p-3'}>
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
          {task.kind === 'short-answer' && task.allowHandwriting && !canAnswer && (
            <p className="text-sm">Après l’écoute, choisis l’ardoise ou le clavier Alif.</p>
          )}
          {listening.scriptAr && (
            <details className="space-y-2">
              <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Pour l’adulte qui lit</summary>
              <p>Lis en arabe à voix haute pendant que l’enfant regarde ailleurs.</p>
              <ArabicText text={listening.scriptAr} />
              {listening.allowNeutralReading ? (
                <div className="flex flex-wrap gap-2">
                  <p className="w-full text-sm">Lis exactement la consigne. L’enfant répond seul, ou indique l’aide donnée.</p>
                  <button type="button" className={annualButton} onClick={(event) => confirmReading(event, 'neutral')}>Consigne lue sans indice</button>
                  <button type="button" className={annualButton} onClick={(event) => confirmReading(event, 'assisted')}>Consigne lue avec aide</button>
                </div>
              ) : <button type="button" className={annualButton} onClick={(event) => confirmReading(event, 'assisted')}>Le texte a été lu</button>}
            </details>
          )}
        </div>
      )}
      {task.hintFr && feedback === null && (task.hintFr.length <= 100 ? (
        <button className={annualButton} type="button" onClick={() => {
          setHintUsed(true);
          const now = performance.now();
          if (now - lastHint.current < 800) return;
          lastHint.current = now;
          supervisor?.publish({ id: `${messageScope}:hint:${now}`, kind: 'hint', text: task.hintFr, context: null });
        }}>Un indice</button>
      ) : <details className="rounded-xl bg-amber-50 px-3" onToggle={(event) => {
        if (event.currentTarget.open) setHintUsed(true);
      }}>
          <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Un indice</summary>
          <p className="pb-3">{task.hintFr}</p>
        </details>)}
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
            {order.map((index) => <button type="button" key={index} lang={activeLanguage.bcp47} className={`${annualButton} ${activeLanguage.typography.fontClass} text-xl`}
              onClick={() => setOrder(order.filter((item) => item !== index))}>{task.tokens[index]}</button>)}
          </div>
          {task.joinTokens && order.length > 0 && <div aria-label="Mot assemblé"><ArabicText text={order.map((index) => task.tokens[index]).join('')} /></div>}
          <div dir={activeLanguage.readingDirection} className="flex flex-wrap gap-2">
            {task.tokens.map((_, i) => (i + 1) % task.tokens.length).filter((index) => !order.includes(index)).map((index) => (
              <button type="button" key={index} lang={activeLanguage.bcp47} className={`${annualButton} ${activeLanguage.typography.fontClass} text-xl`} onClick={() => setOrder([...order, index])}>{task.tokens[index]}</button>
            ))}
          </div>
          <button type="button" className={annualPrimary} disabled={order.length !== task.tokens.length}
            onClick={() => answer(matchesTileSequence(order.map((index) => task.tokens[index]), task.tokens) ? 'correct' : 'review')}>Vérifier l’ordre</button>
        </div>
      ) : task.kind === 'short-answer' ? (
        <div className="space-y-2">
          {task.allowHandwriting && !compared && (
            <div role="group" aria-label="Comment écrire" className="flex flex-wrap gap-2">
              <button type="button" className={`${annualButton} aria-pressed:bg-sky-100`} aria-pressed={handwriting}
                onClick={() => setHandwriting(true)}>Ardoise</button>
              <button type="button" className={`${annualButton} aria-pressed:bg-sky-100`} aria-pressed={!handwriting}
                onClick={() => setHandwriting(false)}>Clavier Alif</button>
            </div>
          )}
          {handwriting ? <Manuscript task={task} compared={compared} onCompare={() => setCompared(true)} onAnswer={answer} />
            : <form className="space-y-2" onSubmit={(event) => {
              event.preventDefault();
              if (response.trim()) answer(matchesAnnualAnswer(response, task) ? 'correct' : 'review');
            }}>
              <ArabicInput label="Ta réponse en arabe" maxLength={MAX_SHORT_ANSWER_LENGTH} value={response} onChange={editResponse} />
              <button type="submit" className={annualPrimary} disabled={!response.trim()}>Vérifier ma réponse</button>
            </form>}
        </div>
      ) : task.kind === 'revision' ? <Revision task={task} onAnswer={answer} />
        : task.manuscript ? <div className="space-y-2" data-pedagogical-tool="writing-slate">
          <div className="flex h-[225px] flex-col sm:h-[315px]">
            <SlateCanvas square={false} onInkChange={setObservationInk} prompt={<p>Écris sur l’ardoise.</p>} controls={null} />
          </div>
          {observationInk && <>
            <Observation criteria={task.criteriaFr} onAnswer={answer} />
            <button type="button" className={annualButton} onClick={() => answer('practiced')}>Terminer sans évaluation</button>
          </>}
        </div> : <>
          {writing && <ArabicInput label="Mon brouillon" multiline maxLength={MAX_ANNUAL_WRITING_LENGTH}
            value={levelProgress.annualWriting?.[task.id]?.draft ?? ''} onChange={editResponse} />}
          <Observation criteria={task.criteriaFr} onAnswer={answer} />
        </>)}
      {feedback === null && (listening || task.kind === 'observation' || task.kind === 'revision') && (
        <button type="button" className={annualButton} onClick={() => answer('skipped')}>Passer pour le moment</button>
      )}
      {feedback !== null && (
        <div className="flex flex-wrap items-start gap-2" data-learning-feedback>
          <PedagogicalFeedback eventKey={feedbackNumber.current} text={feedbackText}
            silent={quietSkip.current || feedback === 'practiced'}
            kind={feedback === 'correct' ? 'success' : feedback === 'review' ? 'failure' :
              feedback === 'skipped' ? 'encouragement' : 'information'} />
          {correction && <details className="w-full rounded-xl bg-white/80 px-3">
            <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Revoir la correction</summary>
            <p className="pb-2 text-sm" dir="auto">{correction}</p>
            {feedback === 'review' && task.kind === 'ordering' && <ArabicText text={task.tokens.join(task.joinTokens ? '' : '  ·  ')} />}
            {feedback === 'review' && task.kind === 'short-answer' && <ArabicText text={task.answersAr[0]} />}
          </details>}
          {retryable && <button type="button" className={annualButton} onClick={retry}>Réessayer</button>}
          {feedback === 'review' && onReview && <button type="button" className={annualButton} onClick={onReview}>Revoir l’exemple</button>}
          {continueTarget === undefined && continueButton}
        </div>
      )}
      {continueTarget && createPortal(continueButton, continueTarget)}
      </div>
    </div>
  );
}
