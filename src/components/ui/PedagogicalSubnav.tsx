import { createContext, useLayoutEffect, useRef } from 'react';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import type { ResolvedNavThemeEntry } from '../../curriculum/navigationConfig';
import type { ActivityConfig, ActivityInstanceId } from '../../curriculum/types';

interface PedagogicalSubnavProps {
  category: ResolvedNavThemeEntry;
  activeActivityId: ActivityInstanceId;
  onSelect: (activityId: ActivityInstanceId) => void;
}

export const PedagogicalSubnavContext = createContext<PedagogicalSubnavProps | null>(null);

function getButtonLabel(activity: ActivityConfig): string {
  const difficulty = activity.difficulties.length === 1 ? activity.difficulties[0] : undefined;
  const rangeLabel = difficulty?.params?.rangeLabelFr;
  if (typeof rangeLabel === 'string' && rangeLabel.trim()) return rangeLabel.trim();
  if (difficulty?.labelFr === activity.labelFr && difficulty.shortLabel) return difficulty.shortLabel;
  return activity.labelFr;
}

export function PedagogicalSubnav({ category, activeActivityId, onSelect }: PedagogicalSubnavProps) {
  const { getActivityConfig } = useCurriculum();
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = scroller.current;
    const selected = container?.querySelector('[aria-current="page"]');
    if (!container || !selected) return;
    const { left, right } = selected.getBoundingClientRect();
    const bounds = container.getBoundingClientRect();
    if (left < bounds.left) container.scrollLeft += left - bounds.left;
    else if (right > bounds.right) container.scrollLeft += right - bounds.right;
  }, [activeActivityId, category.id]);

  if (category.activityIds.length < 2) return null;

  return (
    <nav aria-label={`Activités de la catégorie ${category.label}`} className="min-w-0 flex-1">
      <div ref={scroller} className="flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-xl bg-[#EEF2F6] px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {category.activityIds.map((id) => {
          const activity = getActivityConfig(id);
          if (!activity) return null;
          const selected = activeActivityId === id;
          return (
            <button
              key={id}
              type="button"
              aria-label={activity.labelFr}
              title={activity.labelFr}
              aria-current={selected ? 'page' : undefined}
              onClick={() => { if (!selected) onSelect(id); }}
              className={`min-h-[44px] min-w-[44px] max-w-[min(16rem,85%)] shrink-0 truncate rounded-lg px-2.5 text-xs font-bold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 sm:text-sm ${
                selected ? 'bg-[#0284C7] text-white shadow-xs' : 'text-[#334155] hover:bg-[#E2E8F0]'
              }`}
            >
              {getButtonLabel(activity)}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
