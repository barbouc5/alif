import { useRef, useState } from 'react';
import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { AlifLogo } from './AlifLogo';
import { createLazyView, LazyViewBoundary } from './LazyViewBoundary';

const panelId = 'alif-about';

const lazyAboutContent = createLazyView(
  'about-panel',
  () => import('./AlifAboutContent').then((module) => module.AlifAboutContent),
);
const LazyAboutContent = lazyAboutContent.Component;

export function AlifAbout({ wordmark = false }: { wordmark?: boolean }) {
  const { t } = useUiLocale();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-supervisor-brand
        onClick={() => setOpen(true)}
        aria-label={t('about.title')}
        title={t('about.title')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        className="min-w-[44px] min-h-[44px] rounded-xl shrink-0 inline-flex items-center justify-center hover:bg-slate-50"
      >
        {wordmark ? <span className="px-1 text-lg font-bold tracking-wide text-[#19796c]">Alif</span> : <AlifLogo className="h-9 w-9" />}
      </button>
      {open && (
        <LazyViewBoundary
          viewKey="about-panel"
          variant="modal"
          onBack={close}
          onRetry={lazyAboutContent.resetForRetry}
        >
          <LazyAboutContent
            panelId={panelId}
            isOpen={open}
            onClose={close}
            returnFocus={() => trigger.current}
          />
        </LazyViewBoundary>
      )}
    </>
  );
}
