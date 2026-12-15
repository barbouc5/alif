import { useState } from 'react';
import { ArrowLeft, CheckCircle2, X } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { ANNUAL_ASSESSMENT_PATH, annualAssessments, annualLessons, annualPracticeTasks } from '../curriculum/annualPlan';
import type { AnnualAssessment, AnnualLesson, AnnualLocation, AnnualPlan, AnnualTask } from '../curriculum/annualPlan';
import { createPedagogicalSessionId } from '../curriculum/progressionService';
import { stopSpeech } from '../utils/soundEngine';
import { annualButton as button, annualPrimary as primary, ArabicText as Arabic, AnnualTaskPanel, type AnnualOutcome, type AnnualResponse } from './AnnualTaskPanel';
import { useModalFocus } from './ui/useModalFocus';

type Exercise = { readonly tasks: readonly AnnualTask[]; readonly title: string; readonly assessment?: AnnualAssessment };

export function AnnualProgramModal({ plan, level, location, entryLessonId, onLocation, onClose, onLaunch }: {
  plan: AnnualPlan;
  level: string;
  location: AnnualLocation;
  entryLessonId?: string;
  onLocation: (location: AnnualLocation) => void;
  onClose: () => void;
  onLaunch: (activityId: string) => void;
}) {
  const { progress, pedagogicalProgress, levelProgress, completePathStep, recordPedagogicalEvent } = useProgress();
  const { getActivityConfig } = useCurriculum();
  const modal = useModalFocus<HTMLDivElement>(true, onClose);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [outcomes, setOutcomes] = useState<AnnualOutcome[]>([]);
  const [showReview, setShowReview] = useState(false);
  const unit = plan.units.find((item) => item.id === location.unitId);
  const lesson = unit?.sequences.flatMap((sequence) => sequence.lessons).find((item) => item.id === location.lessonId);
  const practice = lesson ? annualPracticeTasks(lesson) : [];
  const remaining = practice.filter((item) => {
    const evidence = pedagogicalProgress.byAnnualTask?.[item.id];
    return !evidence?.correct && !evidence?.participations;
  });
  const canResume = remaining.length > 0 && (remaining.length < practice.length ||
    remaining.some((item) => Boolean(levelProgress.annualWriting?.[item.id])));
  const completed = pedagogicalProgress?.byPath[ANNUAL_ASSESSMENT_PATH]?.completedStepIds ?? [];
  const required = annualAssessments(plan).filter((assessment) => assessment !== plan.diagnostic).map((assessment) => assessment.id);
  const task = exercise?.tasks[outcomes.length];
  const passed = outcomes.filter((outcome) => outcome === 'correct').length;
  const skipped = outcomes.filter((outcome) => outcome === 'skipped').length;
  const practiced = outcomes.filter((outcome) => outcome === 'practiced').length;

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

  function saveAnswer(outcome: AnnualOutcome) {
    const answers = [...outcomes, outcome];
    setOutcomes(answers);
    const assessment = exercise?.assessment;
    if (assessment && assessment !== plan.diagnostic && answers.length === assessment.tasks.length &&
      !answers.includes('skipped') && !answers.includes('practiced') && answers.filter((answer) => answer === 'correct').length >= assessment.minCorrect) {
      completePathStep(ANNUAL_ASSESSMENT_PATH, assessment.id, assessment.id, undefined, required);
    }
  }

  function recordAttempt(response: AnnualResponse) {
    if (!task || response.outcome === 'skipped') return;
    recordPedagogicalEvent({
      type: 'annual_task_submitted',
      activityId: task.id,
      dedupeKey: `annual:${task.id}:${createPedagogicalSessionId()}`,
      annualResponse: { ...response, outcome: response.outcome },
    });
  }

  function checkButton(assessment: AnnualAssessment, label: string) {
    return <button type="button" className={button} onClick={() => startAssessment(assessment, label)}>
      {completed.includes(assessment.id) && <CheckCircle2 aria-label="Réussi" className="mr-2 inline h-4 w-4 text-emerald-700" />}{label}
    </button>;
  }

  const lessons = annualLessons(plan);
  const reviewLessons = exercise ? [...new Set(exercise.tasks.flatMap((item, index) => {
    if (outcomes[index] === 'correct') return [];
    return lessons.filter((lesson) => annualPracticeTasks(lesson).some((practice) => practice.competencyId === item.competencyId));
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
              <AnnualTaskPanel key={task.id} task={task}
                support={plan.supports?.find((item) => item.id === task.supportRef)}
                soundEnabled={progress.soundEnabled} onAttempt={recordAttempt} onContinue={saveAnswer} />
            </>
          ) : (
            <div className="space-y-3">
              <p role="status" className="font-bold">{exercise.assessment ? `${passed} / ${outcomes.length - skipped - practiced} tâches réussies` : 'Entraînement terminé'}</p>
              {exercise.assessment && <p>Repère de réussite · {exercise.assessment.minCorrect} sur {exercise.tasks.length}.</p>}
              {skipped > 0 && <p>{skipped} à reprendre avec le son ou avec un adulte.</p>}
              {practiced > 0 && <p>{practiced} production(s) à relire sans évaluation enregistrée.</p>}
              {reviewLessons.map((item) => <button type="button" className={`${button} mr-2`} key={item.id} onClick={() => openLesson(item)}>Revoir · {item.titleFr}</button>)}
              <div><button type="button" className={primary} onClick={back}>Revenir au parcours</button></div>
            </div>
          ) : lesson ? (
            <div className="space-y-3">
              <Arabic text={lesson.titleAr} />
              <p>{lesson.instructionFr}</p>
              <div className="rounded-xl bg-sky-50 px-3 py-2"><Arabic text={lesson.modelAr} /></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} onClick={() => start({ title: 'Entraînement', tasks: practice })}>S’entraîner</button>
                {canResume && <button type="button" className={button}
                  onClick={() => start({ title: 'Entraînement', tasks: remaining })}>Reprendre</button>}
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
