import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Palette } from 'lucide-react';
import { SlidingPanel } from './SlidingPanel';

export function DrawingOptions({ children }: { children: ReactNode }) {
  const { t: uiTranslate } = useUiLocale();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const returnFocus = useCallback(() => trigger.current, []);

  return (
    <>
      <button ref={trigger} type="button" aria-label={uiTranslate("screens.drawingOptions.text001")} title={uiTranslate("screens.drawingOptions.text001")}
        aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 rounded-xl border border-[#CBD5E1] bg-white px-2 text-xs font-bold text-[#334155]">
        <Palette className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">{uiTranslate("screens.drawAnimalsView.text009")}</span>
      </button>
      {open && (
        <SlidingPanel isOpen onClose={close} returnFocus={returnFocus} title={uiTranslate("screens.drawingOptions.text001")}>
          <div className="flex flex-wrap items-center gap-2">{children}</div>
        </SlidingPanel>
      )}
    </>
  );
}
