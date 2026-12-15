import { createContext, type ReactNode } from 'react';
import type { ActivityInstanceId } from '../../curriculum/types';
import { learningControl, type LearningPageProps } from './LearningPage';

type InteractionLayout = Pick<LearningPageProps, 'context' | 'navigation'>;

export const LearningInteractionContext = createContext<InteractionLayout | null>(null);

export function LearningInteractionHost({ enabled, context, options, active, onSelect, children }: {
  enabled: boolean;
  context?: string;
  options: readonly { id: ActivityInstanceId; label: string }[];
  active?: string | null;
  onSelect: (id: ActivityInstanceId) => void;
  children: ReactNode;
}) {
  if (!enabled) return children;
  const layout: InteractionLayout = {
    context,
    navigation: options.length > 1 ? {
      title: 'Activités de ce parcours',
      contents: (close) => <ul className="space-y-1">{options.map(item => <li key={item.id}>
        <button type="button" data-activity-id={item.id}
          className={`${learningControl} w-full justify-start text-start aria-[current=page]:bg-[#e0eee7]`}
          aria-current={item.id === active ? 'page' : undefined}
          onClick={() => { close(); if (active !== item.id) onSelect(item.id); }}>{item.label}</button>
      </li>)}</ul>,
    } : undefined,
  };
  return <LearningInteractionContext.Provider value={layout}>{children}</LearningInteractionContext.Provider>;
}
