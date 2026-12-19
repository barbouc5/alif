import { useEffect, useRef, useState, useLayoutEffect } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { ANNUAL_ASSESSMENT_PATH, annualAssessments, annualLessons, annualPracticeTasks } from '../curriculum/annualPlan';
import type { AnnualAssessment, AnnualLesson, AnnualLocation, AnnualPlan, AnnualTask } from '../curriculum/annualPlan';
import { learningModel, lessonPhases, phaseForStep, type LearningPhase } from '../curriculum/learningPresentation';
import { createPedagogicalSessionId } from '../curriculum/progressionService';
import { stopSpeech } from '../utils/soundEngine';
import { annualButton as button, ArabicText as Arabic, AnnualTaskPanel, type AnnualOutcome, type AnnualResponse } from './AnnualTaskPanel';
import type { ResolvedNavThemeEntry } from '../curriculum/navigationConfig';
import { annualPracticeResume } from './AnnualCollectionContents';
import { AnnualLearningPresentation } from './AnnualLearningPresentation';
import { LearningActions, LearningPage } from './learning/LearningPage';
import { SupervisorSource } from './ui/SupervisorContext';

import { rememberBookmark, type Bookmark } from '../curriculum/programNavigation';

type Exercise = { readonly tasks: readonly AnnualTask[]; readonly title: string; readonly assessment?: AnnualAssessment };
export interface ReaderPosition {
  exercise: Exercise | null;
  outcomes: AnnualOutcome[];
  frame: number;
  recap: boolean;
  showReview: boolean;
  seen: ReadonlySet<string>;
  reviewReturn?: string;
  returnToBilan?: {exercise: Exercise | null; recap: boolean};
}
const recapButton = 'min-h-[44px] rounded-full border border-[#d5dad4] px-4 text-sm font-semibold text-[#424c46] hover:bg-[#eaf3ef] focus-visible:outline-2 focus-visible:outline-[#19796c]';

export function AnnualProgramPage({ plan, level, location, entryAssessmentId, collection, resume, bookmarkKey, memory,
  onLocation, onOpen, onClose, onLaunch }: {
  plan: AnnualPlan;
  level: string;
  location: AnnualLocation;
  entryAssessmentId?: string;
  collection?: ResolvedNavThemeEntry;
  resume?: Bookmark;
  bookmarkKey: string;
  memory: { reader?: ReaderPosition };
  onOpen: (location: AnnualLocation, replace?: boolean) => void;
  onLocation: (location: AnnualLocation) => void;
  onClose: () => void;
  onLaunch: (activityId: string) => void;
}) {
  const progressContext = useProgress();
  const { progress, levelProgress, pedagogicalProgress, completePathStep, recordPedagogicalEvent, saveAnnualLearning } = progressContext;
  const { getActivityConfig } = useCurriculum();
  const heading = useRef<HTMLHeadingElement>(null);
  const lastSkip = useRef(-Infinity);
  const initial = useRef(memory.reader).current;
  const [exercise, setExercise] = useState<Exercise | null>(initial?.exercise ?? null);
  const [outcomes, setOutcomes] = useState<AnnualOutcome[]>(initial?.outcomes ?? []);
  const [recap, setRecap] = useState(initial?.recap ?? false);
  const [returnToBilan, setReturnToBilan] = useState(initial?.returnToBilan);
  const [showReview, setShowReview] = useState(initial?.showReview ?? false);
  const [reviewReturn, setReviewReturn] = useState(initial?.reviewReturn);
  const [frame, setFrame] = useState(initial?.frame ?? resume?.frame ?? 0);
  const [continueTarget, setContinueTarget] = useState<HTMLDivElement | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => initial?.seen ?? new Set());
  useLayoutEffect(() => {
    memory.reader = {exercise,outcomes,recap,frame,showReview,reviewReturn,returnToBilan,seen};
  });
  const unit = plan.units.find((item) => item.id === location.unitId);
  const unitLessons = unit?.sequences.flatMap((sequence) => sequence.lessons) ?? [];
  const lesson = unitLessons.find((item) => item.id === location.lessonId);
  const practice = lesson ? annualPracticeTasks(lesson) : [];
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
  const notion = collection?.annualCollection?.find((item) => item.lessonId === lesson?.id && item.stepId === location.stepId)
    ?? collection?.annualCollection?.find((item) => item.lessonId === lesson?.id);
  const completed = pedagogicalProgress.byPath[ANNUAL_ASSESSMENT_PATH]?.completedStepIds ?? [];
  const required = annualAssessments(plan).filter((assessment) => assessment !== plan.diagnostic).map((assessment) => assessment.id);
  const task = exercise?.tasks[outcomes.length] ?? (!exercise && !recap ? learningTask : undefined);
  const showingResult = recap || Boolean(exercise && !task);
  const activePhase: LearningPhase = showingResult || exercise?.assessment ? 'review' :
    exercise ? 'practice' : step ? phaseForStep(step) : steps?.[0] ? phaseForStep(steps[0]) : 'understand';
  const allPhases = lesson ? lessonPhases(lesson) : [];
  const support = plan.supports?.find((item) => item.id === (task?.supportRef ?? step?.supportRef));
  const model = learningModel({ review: showingResult, task, step, support });
  const lessons = annualLessons(plan);
  const followingLesson = lesson ? unitLessons[unitLessons.indexOf(lesson) + 1] : undefined;
  const screenKey = `${lesson?.id ?? unit?.id ?? 'index'}:${exercise?.title ?? ''}:${task?.id ?? step?.id ?? (recap ? 'recap' : '')}`;
  const returning = useRef(Boolean(initial));
  useEffect(() => {
    if (returning.current) { returning.current = false; return; }
    const scroll = heading.current?.closest('[data-visit-scroll]');
    if (scroll) scroll.scrollTop = 0;
    heading.current?.focus({ preventScroll:true });
  }, [screenKey]);

  useEffect(() => {
    if (!initial && resume?.taskId) {
      const index = practice.findIndex(item => item.id === resume.taskId);
      if (index >= 0) start({title:'Entraînement',tasks:practice.slice(index)});
    }
  }, []);

  useEffect(() => {
    if ((resume?.taskId && !exercise && !step && !showReview && !seen.size) || !lesson || collection || entryAssessmentId || exercise?.assessment || showingResult ||
        returnToBilan || reviewReturn || showReview || position?.finished || completed.includes(lesson.assessment.id)) return;
    rememberBookmark(bookmarkKey, { unitId:unit?.id, lessonId:lesson.id, stepId:step?.id, frame,
      taskId: exercise ? task?.id : undefined });
    if (step && !exercise && !reviewReturn && !returnToBilan) saveAnnualLearning(lesson.id,step.id,false);
  }, [screenKey,frame,bookmarkKey]);

  function markVisited(current: AnnualLesson, phase: LearningPhase) {
    const key = current.id + ':' + phase;
    setSeen((old) => old.has(key) ? old : new Set([...old, key]));
  }

  function start(next: Exercise) {
    stopSpeech();
    setOutcomes([]);
    setShowReview(false);
    setRecap(false);
    setReturnToBilan(undefined);
    setExercise(next);
    if (lesson) markVisited(lesson, activePhase);
  }

  function startAssessment(assessment: AnnualAssessment, title: string) {
    start({ assessment, tasks: assessment.tasks, title });
  }

  useEffect(() => {
    if (initial || !entryAssessmentId) return;
    const diagnostic = plan.diagnostic.id === entryAssessmentId ? 'Évaluation de départ' : undefined;
    const final = plan.finalAssessment.id === entryAssessmentId ? 'Bilan du niveau' : undefined;
    const unit = plan.units.find((item) => item.assessment.id === entryAssessmentId);
    const lesson = annualLessons(plan).find((item) => item.assessment.id === entryAssessmentId || item.transfer?.id === entryAssessmentId);
    const assessment = annualAssessments(plan).find((item) => item.id === entryAssessmentId);
    if (!assessment) return;
    if (unit) onLocation({ unitId: unit.id });
    else if (lesson) {
      const parent = plan.units.find((item) => item.sequences.some((sequence) => sequence.lessons.includes(lesson)));
      if (parent) onLocation({ unitId: parent.id, lessonId: lesson.id });
    }
    startAssessment(assessment, diagnostic ?? final ?? (lesson?.transfer?.id === entryAssessmentId ? 'Nouvel exemple' : lesson ? 'À toi de jouer' : 'Bilan de l’unité'));
  }, [entryAssessmentId, plan]);

  function restoreBilan() {
    if (!returnToBilan || !unit || !lesson) return;
    setExercise(returnToBilan.exercise);
    setRecap(returnToBilan.recap);
    setReturnToBilan(undefined);
    onLocation({ unitId: unit.id, lessonId: lesson.id });
  }

  function moveToStep(stepId: string) {
    if (!lesson || !unit) return;
    stopSpeech();
    setFrame(0);
    setExercise(null);
    setRecap(false);
    markVisited(lesson, activePhase);

    onLocation({ unitId: unit.id, lessonId: lesson.id, stepId });
  }

  function advanceStep(returnFromModel = false) {
    if (!lesson || !unit || !step) return;
    if (returnFromModel && returnToBilan) {
      restoreBilan();
      return;
    }
    if (returnFromModel && reviewReturn) {
      moveToStep(reviewReturn);
      return;
    }
    setReviewReturn(undefined);
    if (collection && notion?.stepId) {
      markVisited(lesson, activePhase);
      onClose();
      return;
    }
    const next = steps?.[stepIndex + 1];
    if (next) moveToStep(next.id);
    else {
      markVisited(lesson, activePhase);
      if (!collection) saveAnnualLearning(lesson.id, step.id, true);
      setRecap(true);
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
      type: 'annual_task_submitted', activityId: item.id,
      dedupeKey: `annual:${item.id}:${createPedagogicalSessionId()}`,
      annualResponse: { ...response, outcome: response.outcome },
    });
  }

  function checkButton(assessment: AnnualAssessment, label: string) {
    return <button type="button" data-program-assessment={assessment.id} className={button} onClick={() => startAssessment(assessment, label)}>
      {completed.includes(assessment.id) && <CheckCircle2 aria-label="Réussi" className="mr-2 inline h-4 w-4 text-emerald-700" />}{label}
    </button>;
  }

  function openLesson(item: AnnualLesson, replace = false) {
    const parent = plan.units.find(candidate => candidate.sequences.some(sequence => sequence.lessons.includes(item)));
    if (parent) onOpen({ unitId:parent.id, lessonId:item.id, stepId:item.learningSteps?.[0]?.id }, replace);
  }

  function resumeLesson() {
    if (!steps?.length) {
      start({ title: 'Entraînement', tasks: autonomousPractice });
      return;
    }
    const resumeStep = position?.finished ? undefined : steps.find((item) => item.id === position?.stepId);
    moveToStep((resumeStep ?? steps[0]).id);
  }

  function reviewLesson() {
    const explanation = steps?.find((item) => item.kind === 'explain' || item.kind === 'demonstrate') ?? steps?.[0];
    if (explanation) {
      if (showingResult) setReturnToBilan({ exercise, recap });
      moveToStep(explanation.id);
    }
    else {
      setExercise(null);
      setRecap(false);
      setShowReview(true);
    }
  }

  const phases = allPhases.map(({ phase, index }) => {
    const accessible = index < 0 || index <= stepIndex ||
      stepIndex < 0 && phase !== 'practice' || position?.finished ||
      (steps?.findIndex((item) => item.id === position?.stepId) ?? -1) >= index;
    return {
      phase, active: activePhase === phase,
      visited: Boolean(lesson && (seen.has(lesson.id + ':' + phase) || position?.finished)),
      onSelect: activePhase !== phase && accessible && lesson ? () => {
        if (phase === 'review' && returnToBilan) {
          restoreBilan();
          return;
        }
        if (phase === 'review') startAssessment(lesson.assessment, 'À toi de jouer');
        else if (index >= 0) {
          setReviewReturn(undefined);
          moveToStep(steps![index].id);
        } else if (phase === 'practice') start({ title: 'Entraînement', tasks: autonomousPractice });
        else reviewLesson();
      } : undefined,
    };
  });

  const moreFrames = frames && frame < frames.length - 1;
  const canGoBackInStep = frame > 0 || (!reviewReturn && stepIndex > 0);
  const passed = outcomes.filter((outcome) => outcome === 'correct').length;
  const skipped = outcomes.filter((outcome) => outcome === 'skipped').length;
  const practiced = outcomes.filter((outcome) => outcome === 'practiced').length;
  const needsReview = new Set(exercise?.tasks.filter((_, index) => outcomes[index] !== 'correct').map((item) => item.competencyId));
  const reviewLessons = showingResult
    ? lessons.filter((item) => item !== lesson && annualPracticeTasks(item).some((part) => needsReview.has(part.competencyId))) : [];
  const context = [level, collection?.label ?? unit?.titleFr, notion?.titleFr !== lesson?.titleFr && notion?.titleFr]
    .filter(Boolean).join(' · ');
  const resultNext = lesson && !collection && followingLesson
    ? { label: 'Leçon suivante', action: () => openLesson(followingLesson,true) }
    : { label: 'Retour au parcours', action: onClose };
  const action = showingResult ? resultNext
    : step && !task ? {
      label: moreFrames ? 'Continuer' : returnToBilan ? 'Retour au bilan' : reviewReturn ? 'Réessayer' : collection && notion?.stepId ? 'Aux idées' : 'Suivant',
      accessibleLabel: moreFrames ? 'Voir la suite de l’exemple' : reviewReturn ? 'Réessayer avec l’exemple'
        : collection && notion?.stepId && !returnToBilan ? 'Retour aux idées' : undefined,
      action: () => { if (moreFrames) setFrame(frame + 1); else advanceStep(true); },
    } : lesson && !step && !exercise ? {
      label: position?.finished ? 'Revoir la leçon' : position ? 'Reprendre la leçon' : steps ? 'Commencer la leçon' : 'Continuer',
      action: resumeLesson,
    } : undefined;

  return <LearningPage title={lesson?.titleFr ?? exercise?.title ?? unit?.titleFr ?? collection?.label ?? `Programme ${level}`}
    heading={heading} context={context} lessonPosition={lesson && `${unitLessons.indexOf(lesson) + 1}/${unitLessons.length}`}
    phases={phases} model={model}
    actions={<LearningActions previous={step && canGoBackInStep && !exercise ? () => {
      if (frame > 0) setFrame(frame - 1); else moveToStep(steps![stepIndex - 1].id);
    } : exercise && !exercise.assessment && lesson ? () => {
      if (outcomes.length) setOutcomes(outcomes.slice(0,-1));
      else setExercise(null);
    } : undefined}
      position={task && exercise ? `${outcomes.length + 1}/${exercise.tasks.length}`
        : step && steps && !showingResult ? `${stepIndex + 1}/${steps.length}` : undefined}
      slot={task ? <div ref={setContinueTarget} /> : undefined} next={action} />}>
    <div key={screenKey} data-lesson={lesson?.id} data-task={task?.id} data-learning-step={!exercise ? step?.id : undefined}>
      <SupervisorSource page={`annual:${level}:${screenKey}`} />
      {showingResult ? <article data-learning-bilan className="mx-auto max-w-lg space-y-3 px-1 pt-4 text-center sm:pt-8">
        <Star className="mx-auto h-8 w-8 text-[#d99922]" aria-hidden="true" />
        <h2 className="text-2xl font-semibold tracking-tight text-[#121816]">Ce que j’ai appris</h2>
        {lesson && <div className="[&_p]:text-center"><Arabic text={lesson.modelAr} /></div>}
        {exercise?.assessment && <>
          <p className="font-semibold">{passed} / {outcomes.length - skipped - practiced} tâches réussies</p>
          <p>Repère de réussite · {exercise.assessment.minCorrect} sur {exercise.tasks.length}.</p>
        </>}
        {skipped > 0 && <p>{skipped} à reprendre avec le son ou avec un adulte.</p>}
        {practiced > 0 && <p>{practiced} production(s) à relire sans évaluation enregistrée.</p>}
        <p>{lesson?.instructionFr ?? (!exercise?.assessment && 'Entraînement terminé')}</p>
        {lesson && <div className="flex flex-col items-center gap-2">
          {!exercise?.assessment && checkButton(lesson.assessment,'Évaluation')}
          {lesson.transfer && exercise?.assessment !== lesson.transfer && checkButton(lesson.transfer,'Nouvel exemple')}
          <button type="button" className={recapButton} onClick={reviewLesson}>Revoir l’explication</button>
          <button type="button" className={recapButton}
            onClick={() => exercise?.assessment ? start(exercise) : start({ title: 'Entraînement', tasks: autonomousPractice })}>Refaire l’exercice</button>
        </div>}
        {reviewLessons.length > 0 && <details className="rounded-xl bg-white/60 p-2 text-left">
          <summary className="min-h-[44px] cursor-pointer p-2 font-semibold">Autres explications utiles</summary>
          {reviewLessons.map((item) => <button key={item.id} type="button" className={`${button} block w-full`}
            onClick={() => openLesson(item)}>Revoir · {item.titleFr}</button>)}
        </details>}
      </article> : task ? <>
        {!exercise && step && <h2 data-active-step-title className="mb-2 text-lg font-bold">{step.titleFr}</h2>}
        {!exercise && step?.bodyFr && <p className="mb-2">{step.bodyFr}</p>}
        {!exercise && step?.textAr && <Arabic text={step.textAr} />}
        <AnnualTaskPanel writing={lesson?.domains.includes('writing')} task={task} support={support} layout={model} soundEnabled={progress.soundEnabled}
          lastSkip={lastSkip}
          assisted={exercise ? isGuidedTask(task.id) : isGuidedTask(task.id) || reviewReturn === step?.id ||
            Boolean(pedagogicalProgress.byAnnualTask?.[task.id]?.attempts)}
          onAttempt={(response) => recordAttempt(task, response)}
          onReview={step && 'reviewStepId' in step && step.reviewStepId ? () => {
            setReviewReturn(step.id);
            moveToStep(step.reviewStepId!);
          } : undefined}
          continueTarget={continueTarget} onContinue={exercise ? saveAnswer : () => advanceStep()} />
      </> : step && !('taskId' in step) ? <>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 data-active-step-title className="text-lg font-bold">{step.titleFr}</h2>
          {frames && <span className="shrink-0 text-xs font-medium text-slate-600">Exemple {frame + 1}/{frames.length}</span>}
        </div>
        <AnnualLearningPresentation step={step} support={support} soundEnabled={progress.soundEnabled} frame={frame} />
      </> : lesson ? <div className="space-y-3">

        <Arabic text={lesson.titleAr} />
        <p>{lesson.instructionFr}</p>
        {!steps && <div className="rounded-2xl bg-white/75 px-4 py-2"><Arabic text={lesson.modelAr} /></div>}
        <div className="flex flex-wrap gap-2">
          {canResume && autonomousRemaining.length > 0 && <button type="button" className={button}
            onClick={() => start({ title: 'Entraînement', tasks: autonomousRemaining })}>Reprendre</button>}
          {checkButton(lesson.assessment, 'À toi de jouer')}
          {lesson.transfer && checkButton(lesson.transfer, 'Nouvel exemple')}
          <button type="button" className={button} aria-expanded={showReview} onClick={() => setShowReview(!showReview)}>Réviser</button>
        </div>
        {showReview && <p className="rounded-xl bg-[#eaf3ef] p-3">{lesson.remediationFr}</p>}
      </div> : null}
      {lesson && !exercise && !recap && (!!lesson.activityIds?.length || steps) &&
        <details data-visit-details className="lesson-tools">
          <summary>{steps ? 'Modèle et activités' : 'Activités'}</summary>
          {steps && <><Arabic text={lesson.titleAr} /><p>{lesson.instructionFr}</p><Arabic text={lesson.modelAr} />
            <p>{lesson.remediationFr}</p></>}
          {lesson.activityIds?.map(id => <button key={id} type="button" className={button} data-program-activity={id} data-visit={id}
            onClick={() => onLaunch(id)}>{getActivityConfig(id)?.labelFr}</button>)}
          {lesson.transfer && steps && checkButton(lesson.transfer,'Nouvel exemple')}
        </details>}
    </div>
  </LearningPage>;
}
