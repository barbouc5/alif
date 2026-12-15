import { useId, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, List } from 'lucide-react';
import type { AnnualLearningStep } from '../curriculum/annualPlan';
import { annualButton as button } from './AnnualTaskPanel';

const iconButton = 'inline-flex h-11 min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-700 disabled:opacity-40';

export function LessonDock({ steps, index, example, onBack, onPrevious, onPick, primary, children }: {
  steps: readonly AnnualLearningStep[];
  index: number;
  example?: string;
  onBack: () => void;
  onPrevious?: () => void;
  onPick: (index: number) => void;
  primary: React.ReactNode;
  children?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const opener = useRef<HTMLButtonElement>(null);
  return <nav aria-label="Navigation de la leçon" className="w-full min-w-0 border-t border-slate-200 bg-white pt-1.5"
    onKeyDown={(event) => {
      if (expanded && event.key === 'Escape') {
        setExpanded(false);
        opener.current?.focus();
      }
    }}>
    {expanded && <div id={listId} className="max-h-[29vh] space-y-2 overflow-y-auto overscroll-contain pb-2" data-lesson-dock-list>
      <ol className="grid gap-1 sm:grid-cols-2">
        {steps.map((step, stepIndex) => <li key={step.id}>
          <button type="button" className={`${button} w-full disabled:opacity-60`}
            aria-current={stepIndex === index ? 'step' : undefined}
            disabled={stepIndex >= index}
            onClick={() => { setExpanded(false); onPick(stepIndex); }}>
            {stepIndex + 1}. {step.titleFr}
          </button>
        </li>)}
      </ol>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>}
    <div className="flex min-w-0 items-center gap-1">
      <button type="button" aria-label="Retour" title="Retour au parcours" className={iconButton} onClick={onBack}>
        <ArrowLeft aria-hidden="true" className="h-5 w-5" />
      </button>
      <button type="button" aria-label="Étape précédente" className={iconButton} disabled={!onPrevious} onClick={onPrevious}>
        <ChevronLeft aria-hidden="true" className="h-5 w-5" />
      </button>
      <button ref={opener} type="button" aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
        aria-label={`${expanded ? 'Masquer' : 'Afficher'} les étapes, ${index + 1} sur ${steps.length}`}
        className={`${iconButton} min-w-0 flex-1 gap-1 px-1 text-xs font-bold sm:text-sm`}
        onClick={() => setExpanded(!expanded)}>
        <List aria-hidden="true" className="h-4 w-4 shrink-0 text-sky-800" />
        <span className="leading-tight">{index + 1}/{steps.length}{example && <span className="block font-medium">{example}</span>}</span>
      </button>
      {primary}
    </div>
  </nav>;
}
