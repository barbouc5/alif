import type { ReactNode, Ref } from 'react';
import { ChevronLeft, ChevronRight, Eye, Lightbulb, PencilLine, Trophy } from 'lucide-react';
import { FennecSlot } from './NavigationCards';
import { learningPhaseLabels, type LearningPhase, type LearningModel } from '../../curriculum/learningPresentation';
export const learningControl = 'inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 font-semibold text-[#1a312d] hover:bg-[#e1eee8] focus-visible:outline-2 focus-visible:outline-[#19796c] disabled:opacity-45';
export const learningPrimary = 'inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#131614] px-4 text-sm font-bold text-white hover:bg-[#25423a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#19796c] disabled:opacity-50';

export type PhaseLink = { phase: LearningPhase; active: boolean; visited?: boolean; onSelect?: () => void };

export function LearningPhaseNavigation({ phases }: { phases: readonly PhaseLink[] }) {
  const icons = { discover: Eye, understand: Lightbulb, practice: PencilLine, review: Trophy };
  return <nav aria-label="Phases de la leçon" className="tabs">
    {phases.map(({ phase, active, visited, onSelect }) => {
      const Icon = icons[phase];
      return <button key={phase} type="button" data-learning-phase={phase} disabled={!onSelect && !active}
        data-visited={visited} aria-current={active ? 'step' : undefined} onClick={onSelect}>
        <Icon aria-hidden="true" />{learningPhaseLabels[phase]}
      </button>;
    })}
  </nav>;
}

export function LearningActions({ previous, position, next, slot }: {
  previous?: () => void;
  position?: string;
  next?: { label: string; accessibleLabel?: string; action: () => void };
  slot?: ReactNode;
}) {
  return <nav aria-label="Navigation de la leçon" data-learning-actions className="stepbar">
    <button type="button" aria-label="Étape précédente" disabled={!previous} onClick={previous}>
      <ChevronLeft aria-hidden="true" />Précédent
    </button>
    {position && <small aria-label={'Position '+position}>{position}</small>}
    {slot ?? (next && <button type="button" className="primary" aria-label={next.accessibleLabel}
      onClick={next.action}><ChevronRight aria-hidden="true" />{next.label}</button>)}
  </nav>;
}

export interface LearningPageProps {
  title: string;
  titleId?: string;
  heading?: Ref<HTMLHeadingElement>;
  context?: string;
  detail?: string;
  headerActions?: ReactNode;
  lessonPosition?: string;
  phases?: readonly PhaseLink[];
  model: LearningModel;
  actions?: ReactNode;
  children: ReactNode;
  embedded?: boolean;
}

export function LearningPage({ title, titleId, heading, context, detail, headerActions,
  lessonPosition, phases, model, actions, children, embedded }: LearningPageProps) {
  const headingId = titleId ?? (embedded ? 'learning-tool-title' : 'annual-program-title');
  const head = <>
    <div className="heading" data-learning-context>
      <div>
        <small aria-label="Contexte pédagogique">{context}{lessonPosition && ' · Leçon '+lessonPosition}</small>
        <h1 ref={heading} tabIndex={-1} id={headingId}>{title}</h1>
        {detail && <p data-learning-tool-detail>{detail}</p>}
      </div>
      <FennecSlot />
    </div>
    {phases?.length ? <LearningPhaseNavigation phases={phases} /> : null}
  </>;
  return <section aria-labelledby={headingId} data-learning-page className={(embedded ? 'embedded ' : '')+'flex min-h-0 flex-1 flex-col'}>
    {embedded ? <>
      <div className="alif-nav"><div className="tool">{head}</div></div>
      {headerActions && <div className="flex flex-wrap justify-end gap-1 px-2">{headerActions}</div>}
      <div data-learning-region data-learning-model={model} className="tool-body flex min-h-0 flex-1 flex-col">
        {children}
      </div>
    </> :
      <div data-visit-scroll className="alif-scroll lesson">
        <div className="lesson-wrap">
          <div className="alif-nav"><div className="lesson">{head}</div></div>
          <div data-learning-region data-learning-model={model} className="lesson-body">{children}</div>
          <div className="alif-nav"><div className="lesson">{actions}</div></div>
        </div>
      </div>}
  </section>;
}
