import { useEffect, useState } from 'react';
import { ArrowLeft, AudioLines, CheckCircle2, X } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { ANNUAL_ASSESSMENT_PATH, annualAssessments, annualLessons } from '../curriculum/annualPlan';
import type { AnnualAssessment, AnnualLesson, AnnualPlan, AnnualTask } from '../curriculum/annualPlan';
import { playCatalogAudio, stopSpeech } from '../utils/soundEngine';
import { useModalFocus } from './ui/useModalFocus';

type Outcome = 'correct' | 'review' | 'skipped';
type Exercise = { readonly tasks: readonly AnnualTask[]; readonly title: string; readonly assessment?: AnnualAssessment };
import type { AnnualLocation } from '../curriculum/annualPlan';
const button = 'min-h-[44px] rounded-xl border border-sky-200 bg-white px-3 py-2 text-left font-semibold text-sky-950 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-700';
const primary = 'min-h-[44px] rounded-xl bg-sky-700 px-4 py-2 font-semibold text-white hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-sky-900';

function Arabic({ text }: { text: string }) {
  const { activeLanguage } = useCurriculum();
  return <p lang={activeLanguage.bcp47} dir={activeLanguage.readingDirection} className={`${activeLanguage.typography.fontClass} whitespace-pre-line text-right text-2xl leading-loose text-slate-900`}>{text}</p>;
}

function TaskPanel({ task, soundEnabled, onAnswer }: {
  task: AnnualTask;
  soundEnabled: boolean;
  onAnswer: (outcome: Outcome) => void;
}) {
  const [feedback, setFeedback] = useState<Outcome | null>(null);
  const [audioStatus, setAudioStatus] = useState<'idle' | 'playing' | 'heard' | 'unavailable'>('idle');
  const [readerReady, setReaderReady] = useState(false);
  const [observed, setObserved] = useState<number[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const { activeLanguage } = useCurriculum();
  const listening = task.listening;
  const canAnswer = !listening || audioStatus === 'heard' || readerReady;
  useEffect(() => stopSpeech, []);

  function answer(outcome: Outcome) {
    stopSpeech();
    setFeedback(outcome);
  }

  return (
    <div className="space-y-3">
      {task.promptAr && <Arabic text={task.promptAr} />}
      {task.promptFr !== task.promptAr && <p dir="auto" className="font-semibold">{task.promptFr}</p>}
      {task.textAr && <div className="rounded-xl bg-white p-3"><Arabic text={task.textAr} /></div>}
      {listening && (
        <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3">
          {listening.audioId && soundEnabled && (
            <button type="button" className={button} disabled={feedback !== null} onClick={() => {
              setAudioStatus('playing');
              void playCatalogAudio(listening.audioId!, {
                onEnd: () => setAudioStatus('heard'),
                onError: () => setAudioStatus('unavailable'),
              });
            }}><AudioLines className="mr-2 inline h-5 w-5" />{audioStatus === 'idle' ? 'Écouter' : 'Écouter à nouveau'}</button>
          )}
          {audioStatus === 'unavailable' && <p role="status">Audio indisponible.</p>}
          {listening.audioId && !soundEnabled && <p>Active le son ou demande à un adulte de lire.</p>}
          {listening.scriptAr && (
            <details>
              <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Pour l’adulte qui lit</summary>
              <p>Lis en arabe à voix haute pendant que l’enfant regarde ailleurs.</p>
              <Arabic text={listening.scriptAr} />
              <button type="button" className={button} onClick={(event) => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                setReaderReady(true);
              }}>Le texte a été lu</button>
            </details>
          )}
        </div>
      )}
      {feedback === null && canAnswer && (task.kind === 'choice' ? (
        <div dir="auto" className="grid gap-2 sm:grid-cols-2">
          {task.options.map((option, index) => (
            <button type="button" key={option} dir="auto" className={button} onClick={() => answer(index === task.correctIndex ? 'correct' : 'review')}>
              {option}
            </button>
          ))}
        </div>
      ) : task.kind === 'ordering' ? (
        <div className="space-y-2">
          <div dir={activeLanguage.readingDirection} className="flex min-h-[48px] flex-wrap gap-2 rounded-lg bg-sky-50 p-2" aria-label="Ton ordre">
            {order.map((token) => <button type="button" key={token} className={button} onClick={() => setOrder(order.filter((item) => item !== token))}>{token}</button>)}
          </div>
          <div dir={activeLanguage.readingDirection} className="flex flex-wrap gap-2">
            {[...task.tokens.slice(1), task.tokens[0]].filter((token) => !order.includes(token)).map((token) => (
              <button type="button" key={token} className={button} onClick={() => setOrder([...order, token])}>{token}</button>
            ))}
          </div>
          <button type="button" className={`${primary} disabled:opacity-40`} disabled={order.length !== task.tokens.length}
            onClick={() => answer(order.every((token, index) => token === task.tokens[index]) ? 'correct' : 'review')}>Vérifier l’ordre</button>
        </div>
      ) : (
        <details className="rounded-xl border border-slate-200 bg-white px-3">
          <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Observation par un adulte</summary>
          <p className="mb-2 text-sm">Coche ce que l’enfant a réalisé sans aide.</p>
          {task.criteriaFr.map((criterion, index) => (
            <label key={criterion} className="flex min-h-[44px] items-center gap-3">
              <input type="checkbox" className="h-5 w-5" checked={observed.includes(index)} onChange={(event) => {
                setObserved(event.target.checked ? [...observed, index] : observed.filter((item) => item !== index));
              }} />{criterion}
            </label>
          ))}
          <button type="button" className={`${button} mb-3`} onClick={() => answer(observed.length === task.criteriaFr.length ? 'correct' : 'review')}>Confirmer l’observation</button>
        </details>
      ))}
      {feedback === null && (listening || task.kind === 'observation') && (
        <button type="button" className={button} onClick={() => answer('skipped')}>Passer pour le moment</button>
      )}
      {feedback !== null && (
        <div className="space-y-2 rounded-xl bg-sky-50 p-3">
          <p role="status">{feedback === 'correct' ? 'Bravo !' : feedback === 'review' ? 'Tu peux t’entraîner encore.' : 'Tu pourras y revenir.'}</p>
          {task.kind !== 'observation' && feedback !== 'skipped' && <p className="text-sm" dir="auto">{task.feedbackFr}</p>}
          <button type="button" className={primary} onClick={() => onAnswer(feedback)}>Continuer</button>
        </div>
      )}
    </div>
  );
}

export function AnnualProgramModal({ plan, level, location, entryLessonId, onLocation, onClose, onLaunch }: {
  plan: AnnualPlan;
  level: string;
  location: AnnualLocation;
  entryLessonId?: string;
  onLocation: (location: AnnualLocation) => void;
  onClose: () => void;
  onLaunch: (activityId: string) => void;
}) {
  const { progress, pedagogicalProgress, completePathStep } = useProgress();
  const { getActivityConfig } = useCurriculum();
  const modal = useModalFocus<HTMLDivElement>(true, onClose);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [showReview, setShowReview] = useState(false);
  const unit = plan.units.find((item) => item.id === location.unitId);
  const lesson = unit?.sequences.flatMap((sequence) => sequence.lessons).find((item) => item.id === location.lessonId);
  const completed = pedagogicalProgress?.byPath[ANNUAL_ASSESSMENT_PATH]?.completedStepIds ?? [];
  const required = annualAssessments(plan).filter((assessment) => assessment !== plan.diagnostic).map((assessment) => assessment.id);
  const task = exercise?.tasks[outcomes.length];
  const passed = outcomes.filter((outcome) => outcome === 'correct').length;
  const skipped = outcomes.filter((outcome) => outcome === 'skipped').length;

  function start(next: Exercise) {
    setOutcomes([]);
    setShowReview(false);
    setExercise(next);
  }

  function startAssessment(assessment: AnnualAssessment, title: string) {
    start({ assessment, tasks: assessment.tasks, title });
  }

  function back() {
    stopSpeech();
    setShowReview(false);
    if (exercise) setExercise(null);
    else if (entryLessonId !== undefined && entryLessonId === lesson?.id) onClose();
    else if (lesson) onLocation({ unitId: unit?.id });
    else onLocation({});
  }

  function saveAnswer(outcome: Outcome) {
    const answers = [...outcomes, outcome];
    setOutcomes(answers);
    const assessment = exercise?.assessment;
    if (assessment && assessment !== plan.diagnostic && answers.length === assessment.tasks.length &&
      !answers.includes('skipped') && answers.filter((answer) => answer === 'correct').length >= assessment.minCorrect) {
      completePathStep(ANNUAL_ASSESSMENT_PATH, assessment.id, assessment.id, undefined, required);
    }
  }

  function checkButton(assessment: AnnualAssessment, label: string) {
    return <button type="button" className={button} onClick={() => startAssessment(assessment, label)}>
      {completed.includes(assessment.id) && <CheckCircle2 aria-label="Réussi" className="mr-2 inline h-4 w-4 text-emerald-700" />}{label}
    </button>;
  }

  const lessons = annualLessons(plan);
  const reviewLessons = exercise ? [...new Set(exercise.tasks.flatMap((item, index) => {
    if (outcomes[index] === 'correct') return [];
    return lessons.filter((lesson) => lesson.practice.competencyId === item.competencyId);
  }))] : [];

  function openLesson(item: AnnualLesson) {
    const parent = plan.units.find((unit) => unit.sequences.some((sequence) => sequence.lessons.includes(item)));
    if (!parent) return;
    setExercise(null);
    setShowReview(true);
    onLocation({ unitId: parent.id, lessonId: item.id });
  }

  return (
    <div ref={modal} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="annual-program-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3">
      <section className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 py-2">
          {(unit || exercise) && <button type="button" className={button} aria-label="Retour" onClick={back}><ArrowLeft className="h-5 w-5" /></button>}
          <h2 id="annual-program-title" className="grow text-lg font-bold">{exercise?.title ?? lesson?.titleFr ?? unit?.titleFr ?? `Programme ${level}`}</h2>
          <button type="button" className={button} aria-label="Fermer" onClick={onClose}><X className="h-5 w-5" /></button>
        </header>
        <div key={task?.id ?? exercise?.title ?? lesson?.id ?? unit?.id ?? level} className="min-h-0 overflow-y-auto p-3 sm:p-5">
          {exercise ? task ? (
            <>
              <p className="mb-2 text-sm text-slate-600">{outcomes.length + 1} / {exercise.tasks.length}</p>
              <TaskPanel key={task.id} task={task} soundEnabled={progress.soundEnabled} onAnswer={saveAnswer} />
            </>
          ) : (
            <div className="space-y-3">
              <p role="status" className="font-bold">{exercise.assessment ? `${passed} / ${outcomes.length - skipped} tâches réussies` : 'Entraînement terminé'}</p>
              {exercise.assessment && <p>Repère de réussite · {exercise.assessment.minCorrect} sur {exercise.tasks.length}.</p>}
              {skipped > 0 && <p>{skipped} à reprendre avec le son ou avec un adulte.</p>}
              {reviewLessons.map((item) => <button type="button" className={`${button} mr-2`} key={item.id} onClick={() => openLesson(item)}>Revoir · {item.titleFr}</button>)}
              <div><button type="button" className={primary} onClick={back}>Revenir au parcours</button></div>
            </div>
          ) : lesson ? (
            <div className="space-y-3">
              <Arabic text={lesson.titleAr} />
              <p>{lesson.instructionFr}</p>
              <div className="rounded-xl bg-sky-50 px-3 py-2"><Arabic text={lesson.modelAr} /></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} onClick={() => start({ title: 'Entraînement', tasks: [lesson.practice] })}>S’entraîner</button>
                {checkButton(lesson.assessment, 'À toi de jouer')}
                <button type="button" className={button} aria-expanded={showReview} onClick={() => setShowReview(!showReview)}>Réviser</button>
              </div>
              {showReview && <p className="rounded-xl bg-amber-50 p-3">{lesson.remediationFr}</p>}
              {lesson.activityIds?.map((id) => <button key={id} type="button" className={`${button} mr-2`} onClick={() => onLaunch(id)}>{getActivityConfig(id)?.labelFr}</button>)}
            </div>
          ) : unit ? (
            <div className="space-y-3">
              <Arabic text={unit.titleAr} />
              <p>{unit.objectiveFr}</p>
              {unit.sequences.map((sequence) => <section key={sequence.id} className="space-y-2">
                <h3 className="font-bold">{sequence.titleFr}</h3>
                {sequence.lessons.map((item) => <button type="button" key={item.id} className={`${button} block w-full`} onClick={() => onLocation({ unitId: unit.id, lessonId: item.id })}>
                  {completed.includes(item.assessment.id) && <CheckCircle2 aria-label="Réussi" className="mr-2 inline h-4 w-4 text-emerald-700" />}{item.titleFr}
                </button>)}
              </section>)}
              {checkButton(unit.assessment, 'Bilan de l’unité')}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">{required.filter((id) => completed.includes(id)).length} / {required.length} repères réussis</p>
              <progress className="block w-full accent-sky-700" value={required.filter((id) => completed.includes(id)).length} max={required.length} aria-label="Repères réussis" />
              {checkButton(plan.diagnostic, 'Découvrir mon point de départ')}
              <div className="grid gap-2 sm:grid-cols-2">
                {plan.units.map((item) => <button type="button" key={item.id} className={button} onClick={() => onLocation({ unitId: item.id })}>{item.titleFr}</button>)}
              </div>
              {checkButton(plan.finalAssessment, 'Bilan du niveau')}
              <details className="text-sm text-slate-700">
                <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Pour l’adulte</summary>
                <p>{plan.approachFr}</p>
                <ul className="ml-5 list-disc">{plan.prerequisitesFr.map((item) => <li key={item}>{item}</li>)}</ul>
              </details>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
