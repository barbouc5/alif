import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { createContext, useCallback, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, LayoutGrid } from 'lucide-react';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import type { ResolvedNavThemeEntry } from '../../curriculum/navigationConfig';
import type { ActivityConfig, ActivityInstanceId } from '../../curriculum/types';
import { SlidingPanel } from './SlidingPanel';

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
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { getActivityConfig } = useCurriculum();
  const navigation = useRef<HTMLElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [isCompact, setIsCompact] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const pickerId = useId();
  const activities = category.activityIds.flatMap((id) => {
    const activity = getActivityConfig(id);
    return activity ? [activity] : [];
  });
  const hasSubnav = activities.length > 1;

  useLayoutEffect(() => {
    const available = navigation.current;
    const required = strip.current;
    if (!available || !required) return;
    const measure = () => {
      const compact = required.getBoundingClientRect().width > available.getBoundingClientRect().width;
      setIsCompact(compact);
      if (!compact) setIsPickerOpen(false);
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    // The intrinsic strip has the same width even when it is out of the layout.
    const observer = new ResizeObserver(measure);
    observer.observe(available);
    observer.observe(required);
    return () => observer.disconnect();
  }, [hasSubnav, category.id]);

  const closePicker = useCallback(() => setIsPickerOpen(false), []);
  const returnFocus = useCallback(() =>
    opener.current ?? navigation.current?.querySelector<HTMLElement>('[aria-current="page"]') ?? null, []);

  if (!hasSubnav) return null;

  return (
    <nav ref={navigation} aria-label={uiTranslate("screens.pedagogicalSubnav.text001", { p0: category.label })} className="relative min-w-0 flex-1">
      <div aria-hidden={isCompact || undefined}
        className={isCompact ? 'invisible pointer-events-none absolute inset-0 overflow-hidden' : 'overflow-hidden'}>
        <div ref={strip} className="flex w-max items-center gap-0.5 rounded-xl bg-[#EEF2F6] px-0.5">
          {activities.map((activity) => {
            const selected = activeActivityId === activity.id;
            return (
              <button
                key={activity.id}
                data-activity-id={activity.id}
                type="button"
                aria-label={uiLegacy(activity.labelFr)}
                title={uiLegacy(activity.labelFr)}
                aria-current={selected ? 'page' : undefined}
                onClick={() => { if (!selected) onSelect(activity.id); }}
                className={`min-h-[44px] min-w-[44px] shrink-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-bold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 sm:text-sm ${
                  selected ? 'bg-[#0284C7] text-white shadow-xs' : 'text-[#334155] hover:bg-[#E2E8F0]'
                }`}
              >
                {uiLegacy(getButtonLabel(activity))}
              </button>
            );
          })}
        </div>
      </div>
      {isCompact && (
        <>
          <button ref={opener} type="button" aria-haspopup="dialog" aria-expanded={isPickerOpen}
            aria-controls={isPickerOpen ? pickerId : undefined} onClick={() => setIsPickerOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-xl border border-[#BAE6FD] bg-[#E0F2FE] px-2 text-xs font-bold text-[#0369A1] hover:bg-[#BAE6FD]/60">
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />{uiTranslate("navigation.activities")}</button>
          {isPickerOpen && createPortal(
            <SlidingPanel id={pickerId} isOpen onClose={closePicker} title={uiTranslate("screens.pedagogicalSubnav.text002")} subtitle={uiLegacy(category.label)}
              returnFocus={returnFocus}>
              <ul className="space-y-2">
                {activities.map((activity) => {
                  const selected = activeActivityId === activity.id;
                  return (
                    <li key={activity.id}>
                      <button type="button" data-activity-id={activity.id} aria-current={selected ? 'page' : undefined}
                        onClick={() => {
                          closePicker();
                          if (!selected) onSelect(activity.id);
                        }}
                        className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm font-bold ${
                          selected ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]' : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-[#F0F9FF]'
                        }`}>
                        <span className="min-w-0 [overflow-wrap:anywhere]">{uiLegacy(activity.labelFr)}</span>
                        {selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </SlidingPanel>, document.body,
          )}
        </>
      )}
    </nav>
  );
}
