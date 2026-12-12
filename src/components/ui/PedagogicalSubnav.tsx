import { useLayoutEffect, useRef } from 'react';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import type { ResolvedNavThemeEntry } from '../../curriculum/navigationConfig';
import type { ActivityInstanceId } from '../../curriculum/types';

interface PedagogicalSubnavProps {
  category: ResolvedNavThemeEntry;
  activeActivityId: ActivityInstanceId;
  onSelect: (activityId: ActivityInstanceId) => void;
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
    <nav aria-label={`Activités de la catégorie ${category.label}`}
      className="flex w-full shrink-0 items-center gap-2 border-b border-slate-200 bg-slate-50 px-2 sm:px-4">
      <span className="max-w-[25%] shrink-0 line-clamp-2 text-xs font-bold leading-tight text-slate-700">
        {category.label}
      </span>
      <div ref={scroller} className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto scroll-px-1">
        {category.activityIds.map((id) => {
          const activity = getActivityConfig(id);
          if (!activity) return null;
          const selected = activeActivityId === id;
          return (
            <button
              key={id}
              type="button"
              title={activity.labelFr}
              aria-current={selected ? 'page' : undefined}
              onClick={() => { if (!selected) onSelect(id); }}
              className={`min-h-[44px] max-w-[min(16rem,65vw)] shrink-0 truncate border-b-2 px-2.5 text-xs font-bold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 sm:text-sm ${
                selected ? 'border-sky-600 bg-sky-100 text-sky-900' : 'border-transparent text-slate-700 hover:bg-slate-200'
              }`}
            >
              {activity.labelFr}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
