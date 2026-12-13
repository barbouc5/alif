import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { useId, useRef, useState, type ComponentType } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { createPortal } from 'react-dom';
import { SlidingPanel } from './SlidingPanel';

interface ActivityMode<Id extends string> {
  readonly id: Id;
  readonly label: string;
  readonly shortLabel?: string;
  readonly icon: ComponentType<{ className?: string }>;
}

export function ActivityModeSelector<Id extends string>({ modes, activeId, onSelect }: {
  modes: readonly ActivityMode<Id>[];
  activeId: Id;
  onSelect: (id: Id) => void;
}) {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const opener = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const active = modes.find((mode) => mode.id === activeId);
  if (!active) return null;
  const Icon = active.icon;
  return (
    <>
      <button
        ref={opener}
        type="button"
        aria-label={uiTranslate("screens.activityModeSelector.text001", { p0: active.label })}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        onClick={() => setIsOpen(true)}
        className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 text-sm font-bold text-sky-800"
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span>{uiLegacy(active.shortLabel ?? active.label)}</span>
        <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
      </button>
      {isOpen && createPortal(
        <SlidingPanel
          id={id}
          title={uiTranslate("screens.activityModeSelector.text002")}
          isOpen
          onClose={() => setIsOpen(false)}
          returnFocus={() => opener.current}
        >
          <div className="grid gap-2">
            {modes.map(({ id, label, icon: ModeIcon }) => (
              <button
                type="button"
                key={id}
                aria-pressed={id === activeId}
                onClick={() => {
                  setIsOpen(false);
                  if (id !== activeId) onSelect(id);
                }}
                className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-3 text-start text-sm font-bold ${
                  id === activeId ? 'border-sky-300 bg-sky-50 text-sky-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ModeIcon className="h-5 w-5 shrink-0" />
                <span className="flex-1">{uiLegacy(label)}</span>
                {id === activeId && <Check className="h-4 w-4 shrink-0" aria-hidden />}
              </button>
            ))}
          </div>
        </SlidingPanel>,
        document.body
      )}
    </>
  );
}
