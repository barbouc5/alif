import { CheckCircle2, Info, Lightbulb, MessageCircle, X } from 'lucide-react';
import type { InterventionKind } from '../ui/SupervisorContext';

const positive = { icon: CheckCircle2, colors: 'border-emerald-200 bg-emerald-50 text-emerald-950' };
const retry = { icon: MessageCircle, colors: 'border-amber-200 bg-amber-50 text-amber-950' };
const guidance = { icon: Lightbulb, colors: 'border-sky-200 bg-sky-50 text-sky-950' };
const info = { icon: Info, colors: 'border-slate-200 bg-white text-slate-900' };

export function LearningNotification({ kind, text, close, children, placement }: {
  placement?: React.CSSProperties;
  kind: InterventionKind;
  text: string;
  close: () => void;
  children?: React.ReactNode;
}) {
  const tone = kind === 'reward' || kind === 'success' ? positive
    : kind === 'failure' || kind === 'warning' || kind === 'technical-error' ? retry
    : kind === 'hint' || kind === 'assistance' ? guidance : info;
  const Icon = tone.icon;
  return <div data-learning-notification={kind} style={placement}
    className={`pointer-events-none fixed right-2 top-[50px] z-30 flex max-w-[calc(100%-4rem)] items-center gap-2 rounded-xl border ps-3 text-sm shadow-sm ${tone.colors}`}>
    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
    <div role="status" aria-live="polite" data-supervisor-feedback className="min-w-0 break-words py-1" dir="auto">
      <strong>{text}</strong>{children}
    </div>
    <button type="button" aria-label="Fermer la notification"
      className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-white/70" onClick={close}>
      <X className="h-4 w-4" aria-hidden="true" />
    </button>
  </div>;
}
