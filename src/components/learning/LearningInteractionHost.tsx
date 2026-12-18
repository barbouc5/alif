import { createContext, type ReactNode } from 'react';

export const LearningInteractionContext = createContext<{ context: string } | null>(null);

export function LearningInteractionHost({ enabled, context, children }: {
  enabled: boolean; context: string; children: ReactNode;
}) {
  return enabled ? <LearningInteractionContext.Provider value={{ context }}>{children}</LearningInteractionContext.Provider> : children;
}
