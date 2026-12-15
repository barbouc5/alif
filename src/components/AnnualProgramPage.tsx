import { useEffect, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { ANNUAL_ASSESSMENT_PATH, annualAssessments, annualLessons, annualPracticeTasks } from '../curriculum/annualPlan';
import type { AnnualAssessment, AnnualLesson, AnnualLocation, AnnualPlan, AnnualTask } from '../curriculum/annualPlan';
import { createPedagogicalSessionId } from '../curriculum/progressionService';
import { stopSpeech } from '../utils/soundEngine';
import { annualButton as button, annualPrimary as primary, ArabicText as Arabic, AnnualTaskPanel, type AnnualOutcome, type AnnualResponse } from './AnnualTaskPanel';
import type { ResolvedNavThemeEntry } from '../curriculum/navigationConfig';
import { AnnualCollectionContents, annualPracticeResume } from './AnnualCollectionContents';
import { ActivityStage } from './ui/ActivityStage';
import { AnnualLearningPresentation } from './AnnualLearningPresentation';
import { LessonDock } from './LessonDock';

type Exercise = { readonly tasks: readonly AnnualTask[]; readonly title: string; readonly assessment?: AnnualAssessment };

export function AnnualProgramPage({ plan, level, location, entryLessonId, collection, contextId, onContext,
  relatedCollections, onLocation, onClose, onLaunch }: {
  plan: AnnualPlan;
  level: string;
  location: AnnualLocation;
  entryLessonId?: string;
  collection?: ResolvedNavThemeEntry;
  contextId?: string;
  onContext: (id?: string) => void;
  relatedCollections: readonly string[];
  onLocation: (location: AnnualLocation) => void;
  onClose: () => void;
  onLaunch: (activityId: string) => void;
}) {
  const progressContext = useProgress();
  const { progress, levelProgress, pedagogicalProgress, completePathStep, recordPedagogicalEvent, saveAnnualLearning } = progressContext;
  const { getActivityConfig } = useCurriculum();
  const heading = useRef<HTMLHeadingElement>(null);
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [outcomes, setOutcomes] = useState<AnnualOutcome[]>([]);
  const [showReview, setShowReview] = useState(false);
  const [reviewReturn, setReviewReturn] = useState<string>();
  const [frame, setFrame] = useState(0);
  const [continueTarget, setContinueTarget] = useState<HTMLDivElement | null>(null);
  const unit = plan.units.find((item) => item.id === location.unitId);
  const lesson = unit?.sequences.flatMap((sequence) => sequence.lessons).find((item) => item.id === location.lessonId);
  const practice = lesson ? annualPracticeTasks(lesson) : [];
  const recent = pedagogicalProgress.byAnnualTask;
  const { remaining, canResume } = lesson ? annualPracticeResume(lesson, progressContext) : { remaining: [], canResume: false };
  const steps = lesson?.learningSteps;
  const isGuidedTask = (id: string) => steps?.some((item) => item.kind === 'guided' && item.taskId === id) ?? false;
  const autonomousPractice = practice.filter((item) => !isGuidedTask(item.id));
  const autonomousRemaining = remaining.filter((item) => !isGuidedTask(item.id));
  const stepIndex = steps?.findIndex((item) => item.id === location.stepId) ?? -1;
  const step = steps?.[stepIndex];
  const frames = step?.kind === 'demonstrate' ? step.frames : undefined;
  const position = lesson && levelProgress.annualLearning?.[lesson.id];
  const learningTask = step && 'taskId' in step ? practice.find((item) => item.id === step.taskId) : undefined;
  const currentNotion = collection?.annualCollection?.find((entry) =>
    entry.lessonId === lesson?.id && entry.stepId === location.stepId) ??
    collection?.annualCollection?.find((entry) => entry.lessonId === lesson?.id);
  const completed = pedagogicalProgress?.byPath[ANNUAL_ASSESSMENT_PATH]?.completedStepIds ?? [];
  const required = annualAssessments(plan).filter((assessment) => assessment !== plan.diagnostic).map((assessment) => assessment.id);
  const task = exercise?.tasks[outcomes.length];
  const passed = outcomes.filter((outcome) => outcome === 'correct').length;
  const skipped = outcomes.filter((outcome) => outcome === 'skipped').length;
  const practiced = outcomes.filter((outcome) => outcome === 'practiced').length;
  const screenKey = task?.id ?? (exercise ? `result:${exercise.title}` : step?.id ?? lesson?.id ?? unit?.id ?? collection?.id ?? level);
  useEffect(() => {
    const title = heading.current;
    title?.focus();
  }, [screenKey]);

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
    setFrame(0);
    setShowReview(false);
    setReviewReturn(undefined);
    if (exercise) setExercise(null);
    else if (entryLessonId !== undefined && entryLessonId === lesson?.id) onClose();
    else if (collection && (lesson || unit)) onLocation({});
    else if (lesson) onLocation({ unitId: unit?.id });
    else if (unit) onLocation({});
    else onClose();
  }

  function moveToStep(stepId: string, remember = true) {
    if (!lesson || !unit) return;
    stopSpeech();
    setFrame(0);
    if (remember && !collection && !entryLessonId) saveAnnualLearning(lesson.id, stepId, false);
    onLocation({ unitId: unit.id, lessonId: lesson.id, stepId });
  }

  function advanceStep(returnFromModel = false) {
    if (!lesson || !unit || !step) return;
    if (returnFromModel && reviewReturn) {
      moveToStep(reviewReturn);
      return;
    }
    setReviewReturn(undefined);
    if (collection) {
      onLocation({});
      return;
    }
    const next = steps?.[stepIndex + 1];
    if (next) moveToStep(next.id);
    else {
      if (!entryLessonId) saveAnnualLearning(lesson.id, step.id, true);
      onLocation({ unitId: unit.id, lessonId: lesson.id });
    }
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

  function recordAttempt(item: AnnualTask, response: AnnualResponse) {
    if (response.outcome === 'skipped') return;
    recordPedagogicalEvent({
      type: 'annual_task_submitted',
      activityId: item.id,
      dedupeKey: `annual:${item.id}:${createPedagogicalSessionId()}`,
      annualResponse: { ...response, outcome: response.outcome },
    });
  }

  function checkButton(assessment: AnnualAssessment, label: string) {
    return <button type="button" className={button} onClick={() => startAssessment(assessment, label)}>
      {completed.includes(assessment.id) && <CheckCircle2 aria-label="Réussi" className="mr-2 inline h-4 w-4 text-emerald-700" />}{label}
    </button>;
  }

  const lessons = annualLessons(plan);
  const nextLesson = lessons.find((item) => item.learningSteps && levelProgress.annualLearning?.[item.id] &&
    !levelProgress.annualLearning[item.id].finished) ?? lessons.find((item) => item.learningSteps && !levelProgress.annualLearning?.[item.id]?.finished);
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

  const moreFrames = frames && frame < frames.length - 1;
  const nextLabel = moreFrames ? 'Voir la suite de l’exemple'
    : reviewReturn ? 'Réessayer avec l’exemple' : collection ? 'Retour aux idées' : 'Continuer';
  function previous() {
    if (frame > 0) setFrame(frame - 1);
    else if (steps?.[stepIndex - 1]) moveToStep(steps[stepIndex - 1].id, false);
  }

  return (
    <ActivityStage
      title={exercise?.title ?? step?.titleFr ?? lesson?.titleFr ?? unit?.titleFr ?? collection?.label ?? `Programme ${level}`}
      titleId="annual-program-title" titleRef={heading} onBack={step && !exercise ? undefined : back} maxWidthClass="max-w-3xl"
      subtitle={task && exercise ? `${outcomes.length + 1} / ${exercise.tasks.length}` : undefined}
      footer={step && steps && !exercise && <LessonDock key={step.id} steps={steps} index={stepIndex}
        example={frames ? `Ex. ${frame + 1}/${frames.length}` : undefined}
        onBack={back} onPrevious={frame > 0 || (!reviewReturn && stepIndex > 0) ? previous : undefined}
        onPick={(index) => { setReviewReturn(undefined); moveToStep(steps[index].id, false); }}
        primary={'taskId' in step ? <div ref={setContinueTarget} /> :
          <button type="button" className={`${primary} px-2`} aria-label={nextLabel}
            onClick={() => moreFrames ? setFrame(frame + 1) : advanceStep(true)}>
            {moreFrames ? 'Suite' : reviewReturn ? 'Réessayer' : collection ? 'Aux idées' : 'Continuer'}
          </button>}>
        {collection && !reviewReturn && <>
          {steps[stepIndex + 1] &&
            <button className={button} type="button" onClick={() => moveToStep(steps[stepIndex + 1].id, false)}>Voir la suite de la leçon</button>}
          <button className={button} type="button" onClick={() => {
            setFrame(0);
            onLocation({ unitId: unit?.id, lessonId: lesson?.id });
          }}>Voir la leçon entière</button>
        </>}
      </LessonDock>}
    >
      <div key={screenKey} data-learning-step={step?.id} className={step && !exercise
        ? 'min-h-0 overflow-y-auto px-0.5 pb-1 sm:px-2' : 'min-h-0 overflow-y-auto p-1 sm:p-3'}>
          {collection && (lesson || exercise) && (
            <p aria-label="Parcours du menu" className="mb-2 text-xs font-medium text-slate-600">
              {collection.label}{currentNotion?.titleFr ? ` › ${currentNotion.titleFr}` : ''}{unit && !step ? ` · Mon programme · ${unit.titleFr}` : ''}
            </p>
          )}
          {exercise ? task ? (
            <AnnualTaskPanel key={task.id} task={task}
                support={plan.supports?.find((item) => item.id === task.supportRef)}
                soundEnabled={progress.soundEnabled} assisted={isGuidedTask(task.id)}
                onAttempt={(response) => recordAttempt(task, response)} onContinue={saveAnswer} />
          ) : (
            <div className="space-y-3">
              <p role="status" className="font-bold">{exercise.assessment ? `${passed} / ${outcomes.length - skipped - practiced} tâches réussies` : 'Entraînement terminé'}</p>
              {exercise.assessment && <p>Repère de réussite · {exercise.assessment.minCorrect} sur {exercise.tasks.length}.</p>}
              {skipped > 0 && <p>{skipped} à reprendre avec le son ou avec un adulte.</p>}
              {practiced > 0 && <p>{practiced} production(s) à relire sans évaluation enregistrée.</p>}
              {reviewLessons.map((item) => <button type="button" className={`${button} mr-2`} key={item.id} onClick={() => openLesson(item)}>Revoir · {item.titleFr}</button>)}
              <div><button type="button" className={primary} onClick={back}>Revenir au parcours</button></div>
            </div>
          ) : step ? (
            <div className="space-y-2">
              {!collection && <p className="text-xs font-semibold text-slate-600">{lesson?.titleFr}</p>}
              {'taskId' in step ? learningTask && <>
                {step.bodyFr && <p>{step.bodyFr}</p>}
                {step.textAr && <Arabic text={step.textAr} />}
                <AnnualTaskPanel task={learningTask} support={plan.supports?.find((item) => item.id === (learningTask.supportRef ?? step.supportRef))}
                  soundEnabled={progress.soundEnabled} assisted={step.kind === 'guided' || reviewReturn === step.id ||
                    Boolean(recent?.[learningTask.id]?.attempts)}
                  onAttempt={(response) => recordAttempt(learningTask, response)}
                  onReview={step.reviewStepId ? () => { setReviewReturn(step.id); moveToStep(step.reviewStepId!, false); } : undefined}
                  continueTarget={continueTarget} onContinue={() => advanceStep()} />
              </> : <AnnualLearningPresentation step={step} soundEnabled={progress.soundEnabled}
                support={plan.supports?.find((item) => item.id === step.supportRef)}
                frame={frame} />}
            </div>
          ) : lesson ? (
            <div className="space-y-3">
              {relatedCollections.length > 0 && <p className="text-xs font-medium text-slate-600">
                Aussi dans {relatedCollections.join(' · ')}
              </p>}
              <Arabic text={lesson.titleAr} />
              <p>{lesson.instructionFr}</p>
              {!steps && <div className="rounded-xl bg-sky-50 px-3 py-2"><Arabic text={lesson.modelAr} /></div>}
              {steps?.length ? <button type="button" className={primary} onClick={() => {
                const resumeStep = position?.finished ? undefined : steps.find((item) => item.id === position?.stepId);
                moveToStep((resumeStep ?? steps[0]).id);
              }}>
                {position?.finished ? 'Revoir la leçon' : position ? 'Reprendre la leçon' : 'Commencer la leçon'}
              </button> : null}
              <div className="flex flex-wrap gap-2">
                {autonomousPractice.length > 0 && <button type="button" className={steps ? button : primary}
                  onClick={() => start({ title: 'Entraînement', tasks: autonomousPractice })}>S’entraîner</button>}
                {canResume && autonomousRemaining.length > 0 && <button type="button" className={button}
                  onClick={() => start({ title: 'Entraînement', tasks: autonomousRemaining })}>Reprendre</button>}
                {checkButton(lesson.assessment, 'À toi de jouer')}
                {lesson.transfer && checkButton(lesson.transfer, 'Nouvel exemple')}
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
          ) : collection ? (
            <AnnualCollectionContents collection={collection} contexts={plan.contexts ?? []} contextId={contextId} onContext={onContext}
              onOpen={(item, unitId, resume, stepId) => {
                setReviewReturn(undefined);
                setFrame(0);
                onLocation({ unitId, lessonId: item.id, stepId });
                if (resume) start({ title: 'Entraînement', tasks: annualPracticeResume(item, progressContext).remaining });
              }} />
          ) : (
            <div className="space-y-3">
              {nextLesson && <section className="space-y-2 rounded-xl bg-sky-50 p-3" aria-label="Mon prochain apprentissage">
                <p className="text-sm font-semibold text-sky-800">Mon prochain apprentissage</p>
                <p className="font-bold">{nextLesson.titleFr}</p>
                <button type="button" className={primary} onClick={() => openLesson(nextLesson)}>
                  {levelProgress.annualLearning?.[nextLesson.id] ? 'Reprendre' : 'Commencer'}
                </button>
              </section>}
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
    </ActivityStage>
  );
}
