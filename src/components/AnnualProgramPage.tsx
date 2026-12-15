import { useEffect, useRef, useState } from 'react';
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
import { AnnualCollectionContents, annualPracticeResume } from './AnnualCollectionContents';
import { AnnualLearningPresentation } from './AnnualLearningPresentation';
import { LearningActions, LearningPage, learningPrimary as primary } from './learning/LearningPage';
import { SupervisorSource } from './ui/SupervisorContext';

type Exercise = { readonly tasks: readonly AnnualTask[]; readonly title: string; readonly assessment?: AnnualAssessment };
const recapButton = 'min-h-[44px] rounded-full border border-[#d5dad4] px-4 text-sm font-semibold text-[#424c46] hover:bg-[#eaf3ef] focus-visible:outline-2 focus-visible:outline-[#19796c]';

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
  const [recap, setRecap] = useState(false);
  const [returnToBilan, setReturnToBilan] = useState<{ exercise: Exercise | null; recap: boolean }>();
  const [showReview, setShowReview] = useState(false);
  const [reviewReturn, setReviewReturn] = useState<string>();
  const [frame, setFrame] = useState(0);
  const [continueTarget, setContinueTarget] = useState<HTMLDivElement | null>(null);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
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
  const nextLesson = lessons.find((item) => item.learningSteps && levelProgress.annualLearning?.[item.id] &&
    !levelProgress.annualLearning[item.id].finished) ?? lessons.find((item) => item.learningSteps && !levelProgress.annualLearning?.[item.id]?.finished);
  const followingLesson = lesson ? lessons[lessons.indexOf(lesson) + 1] : undefined;
  const screenKey = `${lesson?.id ?? unit?.id ?? 'index'}:${exercise?.title ?? ''}:${task?.id ?? step?.id ?? (recap ? 'recap' : '')}`;
  useEffect(() => { heading.current?.focus(); }, [screenKey]);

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

  function back() {
    stopSpeech();
    setFrame(0);
    setShowReview(false);
    setReviewReturn(undefined);
    if (returnToBilan) restoreBilan();
    else if (exercise) setExercise(null);
    else if (recap) setRecap(false);
    else if (entryLessonId !== undefined && entryLessonId === lesson?.id) onClose();
    else if (collection && (lesson || unit)) onLocation({});
    else if (lesson) onLocation({ unitId: unit?.id });
    else if (unit) onLocation({});
    else onClose();
  }

  function restoreBilan() {
    if (!returnToBilan || !unit || !lesson) return;
    setExercise(returnToBilan.exercise);
    setRecap(returnToBilan.recap);
    setReturnToBilan(undefined);
    onLocation({ unitId: unit.id, lessonId: lesson.id });
  }

  function moveToStep(stepId: string, remember = true) {
    if (!lesson || !unit) return;
    stopSpeech();
    setFrame(0);
    setExercise(null);
    setRecap(false);
    markVisited(lesson, activePhase);
    if (remember && !collection && !entryLessonId) saveAnnualLearning(lesson.id, stepId, false);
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
    if (collection) {
      markVisited(lesson, activePhase);
      onLocation({});
      return;
    }
    const next = steps?.[stepIndex + 1];
    if (next) moveToStep(next.id);
    else {
      markVisited(lesson, activePhase);
      if (!entryLessonId) saveAnnualLearning(lesson.id, step.id, true);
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
    return <button type="button" className={button} onClick={() => startAssessment(assessment, label)}>
      {completed.includes(assessment.id) && <CheckCircle2 aria-label="Réussi" className="mr-2 inline h-4 w-4 text-emerald-700" />}{label}
    </button>;
  }

  function openLesson(item: AnnualLesson, stepId?: string) {
    const parent = plan.units.find((candidate) => candidate.sequences.some((sequence) => sequence.lessons.includes(item)));
    if (!parent) return;
    stopSpeech();
    setExercise(null);
    setRecap(false);
    setReturnToBilan(undefined);
    setFrame(0);
    setShowReview(false);
    setReviewReturn(undefined);
    onLocation({ unitId: parent.id, lessonId: item.id, stepId });
  }

  function openUnit(id: string) {
    stopSpeech();
    setExercise(null);
    setRecap(false);
    setReturnToBilan(undefined);
    setFrame(0);
    setReviewReturn(undefined);
    onLocation({ unitId: id });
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
      moveToStep(explanation.id, false);
    }
    else {
      setExercise(null);
      setRecap(false);
      setShowReview(true);
    }
  }

  function showWholeLesson() {
    if (lesson) openLesson(lesson);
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
          moveToStep(steps![index].id, false);
        } else if (phase === 'practice') start({ title: 'Entraînement', tasks: autonomousPractice });
        else reviewLesson();
      } : undefined,
    };
  });

  const openCollection = (close?: () => void) => collection && <AnnualCollectionContents collection={collection} contexts={plan.contexts ?? []}
    contextId={contextId} onContext={onContext} activeLessonId={lesson?.id} activeStepId={step?.id}
    onOpen={(item, _, resume, stepId) => {
      close?.();
      openLesson(item, stepId);
      if (resume) start({ title: 'Entraînement', tasks: annualPracticeResume(item, progressContext).remaining });
    }} />;

  function localAssessments(close: () => void) {
    return lesson && <div className="mb-3 flex flex-wrap gap-2">
      <button type="button" className={button} onClick={() => { close(); startAssessment(lesson.assessment, 'À toi de jouer'); }}>À toi de jouer</button>
      {lesson.transfer && <button type="button" className={button}
        onClick={() => { close(); startAssessment(lesson.transfer!, 'Nouvel exemple'); }}>Nouvel exemple</button>}
    </div>;
  }

  const localNavigation = {
    title: collection ? 'Leçons et notions' : 'Liste des leçons',
    contents: (close: () => void) => collection ? <>
      {lesson && <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => { close(); showWholeLesson(); }}>Voir la leçon entière</button>
        {steps?.[stepIndex + 1] && step && <button type="button" className={button}
          onClick={() => { close(); moveToStep(steps[stepIndex + 1].id, false); }}>Voir la suite de la leçon</button>}
      </div>}
      {localAssessments(close)}
      {openCollection(close)}
    </> : <div className="space-y-2">
      {localAssessments(close)}
      {plan.units.map((item) => <details key={item.id} open={item.id === (unit?.id ?? plan.units[0].id) || undefined}
        className="rounded-xl bg-[#f4f7f2] px-3">
        <summary className="min-h-[44px] cursor-pointer py-3 font-semibold">{item.titleFr}</summary>
        <ul className="space-y-1 pb-2">
          {item.sequences.flatMap((seq) => seq.lessons).map((candidate) => <li key={candidate.id}>
            <button type="button" data-local-lesson={candidate.id} aria-current={candidate.id === lesson?.id ? 'page' : undefined}
              className={`${button} w-full aria-[current=page]:bg-[#e0eee7]`}
              onClick={() => { close(); openLesson(candidate); }}>{candidate.titleFr}</button>
          </li>)}
          <li><button type="button" className={button} onClick={() => { close(); openUnit(item.id); }}>Voir l’unité</button></li>
        </ul>
      </details>)}
    </div>,
  };

  const moreFrames = frames && frame < frames.length - 1;
  const canGoBackInStep = frame > 0 || (!reviewReturn && stepIndex > 0);
  const passed = outcomes.filter((outcome) => outcome === 'correct').length;
  const skipped = outcomes.filter((outcome) => outcome === 'skipped').length;
  const practiced = outcomes.filter((outcome) => outcome === 'practiced').length;
  const needsReview = new Set(exercise?.tasks.filter((_, index) => outcomes[index] !== 'correct').map((item) => item.competencyId));
  const reviewLessons = showingResult
    ? lessons.filter((item) => item !== lesson && annualPracticeTasks(item).some((part) => needsReview.has(part.competencyId))) : [];
  const context = collection ? [collection.label, notion?.titleFr].filter(Boolean).join(' · ')
    : ['Mon programme', unit?.titleFr].filter(Boolean).join(' · ');
  const resultNext = lesson && !collection && followingLesson
    ? { label: 'Leçon suivante', action: () => openLesson(followingLesson) }
    : { label: 'Revenir au parcours', action: back };
  const action = showingResult ? resultNext
    : step && !task ? {
      label: moreFrames ? 'Continuer' : returnToBilan ? 'Retour au bilan' : reviewReturn ? 'Réessayer' : collection ? 'Aux idées' : 'Continuer',
      accessibleLabel: moreFrames ? 'Voir la suite de l’exemple' : reviewReturn ? 'Réessayer avec l’exemple'
        : collection && !returnToBilan ? 'Retour aux idées' : undefined,
      action: () => { if (moreFrames) setFrame(frame + 1); else advanceStep(true); },
    } : lesson && !step && !exercise ? {
      label: position?.finished ? 'Revoir la leçon' : position ? 'Reprendre la leçon' : steps ? 'Commencer la leçon' : 'Continuer',
      action: resumeLesson,
    } : undefined;

  return <LearningPage title={lesson?.titleFr ?? exercise?.title ?? unit?.titleFr ?? collection?.label ?? `Programme ${level}`}
    heading={heading} context={context} lessonPosition={lesson && `${unitLessons.indexOf(lesson) + 1}/${unitLessons.length}`}
    phases={phases} model={model} navigation={localNavigation}
    actions={<LearningActions back={back} previous={step && canGoBackInStep && !exercise ? () => {
      if (frame > 0) setFrame(frame - 1); else moveToStep(steps![stepIndex - 1].id, false);
    } : undefined}
      position={task && exercise ? `${outcomes.length + 1}/${exercise.tasks.length}`
        : lesson && allPhases.length && (step || showingResult) ? `${allPhases.findIndex(({ phase }) => phase === activePhase) + 1}/${allPhases.length}` : undefined}
      slot={task ? <div ref={setContinueTarget} /> : undefined} next={action} />}>
    <div key={screenKey} data-learning-step={!exercise ? step?.id : undefined}>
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
          <button type="button" className={recapButton} onClick={reviewLesson}>Revoir l’explication</button>
          <button type="button" className={recapButton}
            onClick={() => exercise?.assessment ? start(exercise) : start({ title: 'Entraînement', tasks: autonomousPractice })}>Refaire l’exercice</button>
        </div>}
        {reviewLessons.length > 0 && <details className="rounded-xl bg-white/60 p-2 text-left">
          <summary className="min-h-[44px] cursor-pointer p-2 font-semibold">Autres explications utiles</summary>
          {reviewLessons.map((item) => <button key={item.id} type="button" className={`${button} block w-full`}
            onClick={() => { openLesson(item); setShowReview(true); }}>Revoir · {item.titleFr}</button>)}
        </details>}
      </article> : task ? <>
        {!exercise && step && <h2 data-active-step-title className="mb-2 text-lg font-bold">{step.titleFr}</h2>}
        {!exercise && step?.bodyFr && <p className="mb-2">{step.bodyFr}</p>}
        {!exercise && step?.textAr && <Arabic text={step.textAr} />}
        <AnnualTaskPanel task={task} support={support} layout={model} soundEnabled={progress.soundEnabled}
          assisted={exercise ? isGuidedTask(task.id) : isGuidedTask(task.id) || reviewReturn === step?.id ||
            Boolean(pedagogicalProgress.byAnnualTask?.[task.id]?.attempts)}
          onAttempt={(response) => recordAttempt(task, response)}
          onReview={step && 'reviewStepId' in step && step.reviewStepId ? () => {
            setReviewReturn(step.id);
            moveToStep(step.reviewStepId!, false);
          } : undefined}
          continueTarget={continueTarget} onContinue={exercise ? saveAnswer : () => advanceStep()} />
      </> : step && !('taskId' in step) ? <>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <h2 data-active-step-title className="text-lg font-bold">{step.titleFr}</h2>
          {frames && <span className="shrink-0 text-xs font-medium text-slate-600">Exemple {frame + 1}/{frames.length}</span>}
        </div>
        <AnnualLearningPresentation step={step} support={support} soundEnabled={progress.soundEnabled} frame={frame} />
      </> : lesson ? <div className="space-y-3">
        {relatedCollections.length > 0 && <p className="text-xs font-semibold text-slate-600">Aussi dans {relatedCollections.join(' · ')}</p>}
        <Arabic text={lesson.titleAr} />
        <p>{lesson.instructionFr}</p>
        {!steps && <div className="rounded-2xl bg-white/75 px-4 py-2"><Arabic text={lesson.modelAr} /></div>}
        <div className="flex flex-wrap gap-2">
          {autonomousPractice.length > 0 && <button type="button" className={button}
            onClick={() => start({ title: 'Entraînement', tasks: autonomousPractice })}>S’entraîner</button>}
          {canResume && autonomousRemaining.length > 0 && <button type="button" className={button}
            onClick={() => start({ title: 'Entraînement', tasks: autonomousRemaining })}>Reprendre</button>}
          {checkButton(lesson.assessment, 'À toi de jouer')}
          {lesson.transfer && checkButton(lesson.transfer, 'Nouvel exemple')}
          <button type="button" className={button} aria-expanded={showReview} onClick={() => setShowReview(!showReview)}>Réviser</button>
        </div>
        {showReview && <p className="rounded-xl bg-[#eaf3ef] p-3">{lesson.remediationFr}</p>}
        {lesson.activityIds?.map((id) => <button key={id} type="button" className={`${button} mr-2`}
          onClick={() => onLaunch(id)}>{getActivityConfig(id)?.labelFr}</button>)}
      </div> : unit ? <div className="space-y-3">
        <Arabic text={unit.titleAr} />
        <p>{unit.objectiveFr}</p>
        {unit.sequences.map((sequence) => <section key={sequence.id} className="space-y-2">
          <h2 className="font-bold">{sequence.titleFr}</h2>
          {sequence.lessons.map((item) => <button type="button" key={item.id} className={`${button} block w-full`}
            data-guided-lesson={item.id} onClick={() => openLesson(item)}>
            {completed.includes(item.assessment.id) && <CheckCircle2 aria-label="Réussi" className="mr-2 inline h-4 w-4 text-emerald-700" />}{item.titleFr}
          </button>)}
        </section>)}
        {checkButton(unit.assessment, 'Bilan de l’unité')}
      </div> : collection ? openCollection() : <div className="space-y-3">
        {nextLesson && <section className="space-y-2 rounded-2xl bg-[#eaf3ef] p-3" aria-label="Mon prochain apprentissage">
          <p className="text-sm font-semibold text-[#19796c]">Mon prochain apprentissage</p>
          <p className="font-bold">{nextLesson.titleFr}</p>
          <button type="button" className={primary} onClick={() => openLesson(nextLesson)}>
            {levelProgress.annualLearning?.[nextLesson.id] ? 'Reprendre' : 'Commencer'}
          </button>
        </section>}
        <p className="text-sm text-slate-600">{required.filter((id) => completed.includes(id)).length} / {required.length} repères réussis</p>
        <progress className="block w-full accent-teal-700" value={required.filter((id) => completed.includes(id)).length}
          max={required.length} aria-label="Repères réussis" />
        {checkButton(plan.diagnostic, 'Découvrir mon point de départ')}
        <div className="grid gap-2 sm:grid-cols-2">
          {plan.units.map((item) => <button type="button" key={item.id} className={button} onClick={() => openUnit(item.id)}>{item.titleFr}</button>)}
        </div>
        {checkButton(plan.finalAssessment, 'Bilan du niveau')}
        <details className="text-sm text-slate-700">
          <summary className="min-h-[44px] cursor-pointer py-2 font-semibold">Pour l’adulte</summary>
          <p>{plan.approachFr}</p>
          <ul className="ml-5 list-disc">{plan.prerequisitesFr.map((item) => <li key={item}>{item}</li>)}</ul>
        </details>
      </div>}
    </div>
  </LearningPage>;
}
