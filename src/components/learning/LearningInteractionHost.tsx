import type { ReactNode } from 'react';
import { LearningPage, learningControl } from './LearningPage';

export function LearningInteractionHost({ enabled, title, context, options, active, onSelect, children }: {
  enabled: boolean;
  title: string;
  context: string;
  options: readonly { id: string; label: string }[];
  active?: string | null;
  onSelect: (id: string) => void;
  children: ReactNode;
}) {
  if (!enabled) return children;
  return <LearningPage title={title} context={context} model="workshop" embedded
    navigation={options.length ? { title: 'Activités de ce parcours', contents: (close) =>
      <ul className="space-y-1">{options.map(item => <li key={item.id}>
        <button type="button" className={`${learningControl} w-full justify-start text-left aria-[current=page]:bg-[#e0eee7]`}
          aria-current={item.id === active ? 'page' : undefined}
          onClick={() => { close(); if (active !== item.id) onSelect(item.id); }}>{item.label}</button>
      </li>)}</ul> } : undefined}>
    {children}
  </LearningPage>;
}
