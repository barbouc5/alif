import { useRef, useState } from 'react';
import { BookOpen, CircleHelp, Menu, Star } from 'lucide-react';
import { useUiLocale } from '../../curriculum/UiLocaleContext';
import type { AnnualLocation, AnnualPlan } from '../../curriculum/annualPlan';
import type { ResolvedNavThemeEntry } from '../../curriculum/navigationConfig';
import { getThemeIcon } from '../ui/BottomPedagogicalNav';
import { SlidingPanel } from '../ui/SlidingPanel';
import { learningControl } from './LearningPage';

export function GlobalNavigation({ categories, activeCategory, isProgram, onCategory, onHome,
  onProgram, onHelp, onProgress, programPlan, programLabel, programLocation, onProgramLocation,
  onProgramAssessment, onProgramActivity, programActivityLabel }: {
  categories: readonly ResolvedNavThemeEntry[];
  activeCategory?: string | null;
  isProgram: boolean;
  onCategory: (id: string) => void;
  onHome: () => void;
  onProgram?: () => void;
  onHelp?: () => void;
  onProgress: () => void;
  programPlan?: AnnualPlan;
  programLabel?: string;
  programLocation?: AnnualLocation;
  onProgramLocation?: (location: AnnualLocation) => void;
  onProgramAssessment?: (assessmentId: string, location?: AnnualLocation) => void;
  onProgramActivity?: (activityId: string) => void;
  programActivityLabel?: (activityId: string) => string;
}) {
  const { t, legacy } = useUiLocale();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const itemClass = `${learningControl} w-full justify-start border border-slate-100 bg-white text-start aria-[current=page]:bg-sky-50`;
  const iconClass = 'h-5 w-5 shrink-0 text-sky-800';
  const HomeIcon = getThemeIcon('home');
  const title = t('navigation.global');
  function select(action: () => void) {
    close();
    action();
  }

  function programDestinations() {
    if (!isProgram || !programPlan || !onProgramLocation || !onProgramAssessment) return null;
    return <section aria-label="Programme pédagogique" data-program-navigation>
      <h2 className="px-1 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">{programLabel ?? 'Mon programme'}</h2>
      <button type="button" className={itemClass} data-program-diagnostic
        onClick={() => select(() => onProgramAssessment(programPlan.diagnostic.id))}>
        <BookOpen className={iconClass} aria-hidden="true" />Évaluation de départ
      </button>
      <div className="space-y-1.5">
        {programPlan.units.map((unit) => <details key={unit.id} open={unit.id === programLocation?.unitId || undefined}
          className="rounded-xl border border-slate-100 bg-white px-2">
          <summary className="min-h-[44px] cursor-pointer py-3 text-sm font-bold text-slate-800">{unit.titleFr}</summary>
          <div className="space-y-1 pb-2">
            <button type="button" className={`${itemClass} text-sm`} data-program-unit={unit.id}
              aria-current={unit.id === programLocation?.unitId && !programLocation.lessonId ? 'page' : undefined}
              onClick={() => select(() => onProgramLocation({ unitId: unit.id }))}>Ouvrir l’unité</button>
            {unit.sequences.map((sequence) => <details key={sequence.id}
              open={sequence.lessons.some((lesson) => lesson.id === programLocation?.lessonId) || undefined}
              className="rounded-lg bg-[#f4f7f2] px-2">
              <summary className="min-h-[40px] cursor-pointer py-2 text-sm font-semibold">{sequence.titleFr}</summary>
              <ul className="space-y-1 pb-2">
                {sequence.lessons.map((lesson) => {
                  const firstStep = lesson.learningSteps?.[0]?.id;
                  const location = { unitId: unit.id, lessonId: lesson.id, ...(firstStep ? { stepId: firstStep } : {}) };
                  const active = lesson.id === programLocation?.lessonId;
                  return <li key={lesson.id} className="space-y-1">
                    <button type="button" className={`${itemClass} text-sm aria-[current=page]:bg-sky-50`}
                      data-program-lesson={lesson.id} data-local-lesson={lesson.id}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => select(() => onProgramLocation(location))}>
                      {active && <span aria-hidden="true" className="text-emerald-700">●</span>}{lesson.titleFr}
                    </button>
                    {lesson.activityIds?.map((id) => <button key={id} type="button" className={`${itemClass} pl-7 text-xs`}
                      data-program-activity={id} onClick={() => select(() => onProgramActivity?.(id))}>Activité · {programActivityLabel?.(id) ?? id}</button>)}
                    <div className="flex flex-wrap gap-1">
                      <button type="button" className="min-h-[38px] rounded-lg px-2 text-xs font-semibold text-slate-700 hover:bg-white"
                        data-program-assessment={lesson.assessment.id}
                        onClick={() => select(() => onProgramAssessment(lesson.assessment.id, { unitId: unit.id, lessonId: lesson.id }))}>Évaluation</button>
                      {lesson.transfer && <button type="button" className="min-h-[38px] rounded-lg px-2 text-xs font-semibold text-slate-700 hover:bg-white"
                        data-program-assessment={lesson.transfer.id}
                        onClick={() => select(() => onProgramAssessment(lesson.transfer!.id, { unitId: unit.id, lessonId: lesson.id }))}>Nouvel exemple</button>}
                    </div>
                  </li>;
                })}
              </ul>
            </details>)}
            <button type="button" className={`${itemClass} text-sm`} data-program-assessment={unit.assessment.id}
              onClick={() => select(() => onProgramAssessment(unit.assessment.id, { unitId: unit.id }))}>Bilan de l’unité</button>
          </div>
        </details>)}
      </div>
      <button type="button" className={itemClass} data-program-final-assessment
        onClick={() => select(() => onProgramAssessment(programPlan.finalAssessment.id))}>
        <Star className={iconClass} aria-hidden="true" />Bilan du niveau
      </button>
    </section>;
  }

  return <>
    <button ref={trigger} type="button" className={`${learningControl} px-1`} aria-label={title}
      data-global-menu aria-haspopup="dialog" aria-expanded={open}
      aria-controls={open ? 'alif-global-navigation' : undefined} onClick={() => setOpen(true)}>
      <Menu className={iconClass} aria-hidden="true" />
    </button>
    {open && <SlidingPanel id="alif-global-navigation" isOpen title={title} placement="bottom-md-left"
      onClose={close} returnFocus={() => trigger.current}>
      <nav aria-label={t('navigation.pedagogical')} className="space-y-2">
        {programDestinations()}
        {isProgram && programPlan && <div aria-hidden="true" className="border-t border-slate-200 pt-2" />}
        <h2 className="px-1 pb-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">Navigation globale</h2>
        <button type="button" className={itemClass} data-global-home onClick={() => select(onHome)}>
          <HomeIcon className={iconClass} />{t('navigation.home')}
        </button>
        {onProgram && <button type="button" className={itemClass} data-global-program
          aria-current={isProgram ? 'page' : undefined} onClick={() => select(onProgram)}>
          <BookOpen className={iconClass} aria-hidden="true" />{t('navigation.annualProgram')}
        </button>}
        {categories.filter(item => item.targetSection !== 'home').map(item => {
          const Icon = getThemeIcon(item.iconId);
          const label = legacy(item.label);
          return <button type="button" key={item.id} data-category-id={item.id} title={label}
            aria-current={activeCategory === item.id ? 'page' : undefined}
            className={itemClass} onClick={() => select(() => onCategory(item.id))}>
            <Icon className={iconClass} />{label}
          </button>;
        })}
        <button type="button" className={itemClass} onClick={() => select(onProgress)}>
          <Star className={iconClass} aria-hidden="true" />{t('navigation.progress')}
        </button>
        {onHelp && <button type="button" className={itemClass} onClick={() => select(onHelp)}>
          <CircleHelp className={iconClass} aria-hidden="true" />{t('screens.pedagogicalSupervisor.text003')}
        </button>}
      </nav>
    </SlidingPanel>}
  </>;
}
