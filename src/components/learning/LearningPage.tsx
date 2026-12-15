import { useRef, useState, type ReactNode, type Ref } from 'react';
import { ChevronLeft, ChevronRight, List } from 'lucide-react';
import { learningPhaseLabels, type LearningPhase, type LearningModel } from '../../curriculum/learningPresentation';
import { useSupervisor } from '../ui/SupervisorContext';
import { SlidingPanel } from '../ui/SlidingPanel';

export const learningControl = 'inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 font-semibold text-[#1a312d] hover:bg-[#e1eee8] focus-visible:outline-2 focus-visible:outline-[#19796c] disabled:opacity-45';
export const learningPrimary = 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#131614] px-4 text-sm font-bold text-white hover:bg-[#25423a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#19796c] disabled:opacity-50';

export type PhaseLink = { phase: LearningPhase; active: boolean; visited?: boolean; onSelect?: () => void };

export function LearningPhaseNavigation({ phases }: { phases: readonly PhaseLink[] }) {
  return <nav aria-label="Phases de la leçon" className="flex shrink-0 items-stretch gap-2 px-3 sm:px-4">
    {phases.map(({ phase, active, visited, onSelect }) => {
      return <button key={phase} type="button" data-learning-phase={phase} disabled={!onSelect && !active}
        aria-current={active ? 'step' : undefined} aria-disabled={active || !onSelect || undefined} onClick={onSelect}
        className={`flex min-h-[44px] min-w-0 flex-1 flex-col items-center gap-1.5 rounded-lg px-0.5 pt-1 text-center text-xs leading-tight sm:text-sm ${
          active ? 'font-bold text-[#19796c]' : 'text-[#555e5a] enabled:hover:bg-[#eef4ef]'
        } focus-visible:outline-2 focus-visible:outline-[#19796c]`}>
        <span aria-hidden="true" className={`h-[5px] w-full rounded-full ${active || visited ? 'bg-[#319982]' : 'bg-[#dbe6df]'}`} />
        <span>{learningPhaseLabels[phase]}</span>
      </button>;
    })}
  </nav>;
}

const modelWidth: Record<LearningModel, string> = {
  discovery: 'max-w-4xl', cards: 'max-w-4xl', demonstration: 'max-w-3xl', reading: 'max-w-4xl',
  workshop: 'max-w-6xl', listening: 'max-w-3xl', review: 'max-w-2xl',
};

export function LearningActions({ back, previous, position, next, slot }: {
  back: () => void;
  previous?: () => void;
  position?: string;
  next?: { label: string; accessibleLabel?: string; action: () => void };
  slot?: ReactNode;
}) {
  return <nav aria-label="Navigation de la leçon" data-learning-actions
    className="flex min-h-[50px] shrink-0 items-center justify-between gap-1 border-t border-[#e4ede8] bg-[#eaf3ef] px-2 py-0.5 sm:px-4 sm:py-1 [@media(max-height:500px)]:py-0.5!">
    <button type="button" aria-label="Retour" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#ccd8d2] px-3 text-sm font-semibold text-[#424c46] hover:bg-[#dcebe3] focus-visible:outline-2 focus-visible:outline-[#19796c]" onClick={back}>
      <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />Retour
    </button>
    <div className="flex min-w-0 flex-1 items-center justify-center gap-1 text-center text-xs font-semibold text-slate-600">
      {previous && <button type="button" aria-label="Étape précédente" onClick={previous}
        className={`${learningControl} px-1`}><ChevronRight className="h-4 w-4 rotate-180" aria-hidden="true" /></button>}
      {position && <span aria-label={`Position ${position}`}>{position}</span>}
    </div>
    {slot ?? (next && <button type="button" className={learningPrimary}
      aria-label={next.accessibleLabel} onClick={next.action}>{next.label}<ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" /></button>)}
  </nav>;
}

export interface LearningPageProps {
  title: string;
  titleId?: string;
  heading?: Ref<HTMLHeadingElement>;
  context?: string;
  detail?: string;
  headerBack?: { label: string; action: () => void };
  headerActions?: ReactNode;
  lessonPosition?: string;
  phases?: readonly PhaseLink[];
  model: LearningModel;
  actions?: ReactNode;
  navigation?: { title: string; contents: (close: () => void) => ReactNode };
  children: ReactNode;
  embedded?: boolean;
}

export function LearningPage({ title, titleId, heading, context, detail, headerBack, headerActions,
  lessonPosition, phases, model, actions, navigation, children, embedded }: LearningPageProps) {
  const showAvatar = useSupervisor()?.preferences.enabled;
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const headingId = titleId ?? (embedded ? 'learning-tool-title' : 'annual-program-title');
  return <section aria-labelledby={headingId} data-learning-page className="relative flex min-h-0 flex-1 flex-col bg-[#fdfbf5]">
    <div data-learning-context className="shrink-0 px-2 sm:px-4">
      <div className="mx-auto flex min-h-[48px] max-w-6xl items-center gap-2 sm:min-h-[64px] [@media(max-height:500px)]:min-h-[46px]!">
        {headerBack && <button type="button" className={`${learningControl} shrink-0 px-1`}
          aria-label={headerBack.label} title={headerBack.label} onClick={headerBack.action}>
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>}
        {navigation && <button ref={opener} type="button" aria-label={navigation.title} aria-haspopup="dialog"
          aria-expanded={open} data-local-nav className={`${learningControl} bg-[#e0eee7] px-1.5`}
          onClick={() => setOpen(true)}><List className="h-5 w-5 text-[#19796c]" aria-hidden="true" /></button>}
        <div className="min-w-0 flex-1 py-0.5">
          {context && <p aria-label="Contexte pédagogique" className="truncate text-xs font-medium text-[#505e58] sm:text-sm">{context}</p>}
          <h1 tabIndex={heading ? -1 : undefined} ref={heading} id={headingId}
            className="break-words text-base font-extrabold leading-tight text-slate-950 max-[365px]:text-[15px] sm:text-lg">{title}</h1>
          {detail && <p data-learning-tool-detail className="break-words text-xs leading-tight text-[#505e58]">{detail}</p>}
        </div>
        {showAvatar && <div aria-hidden="true" data-supervisor-learning-anchor className="h-11 w-11 shrink-0" />}
        {lessonPosition && <span className="shrink-0 px-1 py-0.5 text-sm font-medium text-[#505e58]"
          aria-label={`Leçon ${lessonPosition}`}>{lessonPosition}</span>}
      </div>
      {headerActions && <div className="mx-auto flex max-w-6xl flex-wrap justify-end gap-1.5 pb-1">{headerActions}</div>}
    </div>
    {phases && phases.length > 0 && <LearningPhaseNavigation phases={phases} />}
    <div data-learning-region data-learning-model={model} className={`min-h-0 flex-1 ${embedded ? 'flex flex-col overflow-hidden' : 'overflow-y-auto overscroll-y-contain'}`}>
      {embedded ? children : <div className={`mx-auto w-full px-3 py-3 sm:px-5 sm:py-5 ${modelWidth[model]}`}>{children}</div>}
    </div>
    {actions}
    {navigation && open && <SlidingPanel id="learning-local-navigation" isOpen onClose={close} title={navigation.title}
      placement="bottom-md-left" returnFocus={() => opener.current}>
      {navigation.contents(close)}
    </SlidingPanel>}
  </section>;
}
