import { useRef, useState } from 'react';
import audioCredits from '../../../public/audio/production-credits.json';
import audioLicenses from '../../assets/licenses/audio.json';
import interfaceLicenses from '../../assets/licenses/interface.json';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { AlifLogo } from './AlifLogo';
import { SlidingPanel } from './SlidingPanel';

declare const __ALIF_APP_VERSION__: string;

const panelId = 'alif-about';
const linkClass = 'font-semibold text-sky-800 underline underline-offset-2';

export function AlifAbout({ wordmark = false }: { wordmark?: boolean }) {
  const { t } = useUiLocale();
  const { applicationConfig } = useCurriculum();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const close = () => {
    setCreditsOpen(false);
    setOpen(false);
  };

  return (
    <>
      <button ref={trigger} type="button" data-supervisor-brand onClick={() => setOpen(true)}
        aria-label={t('about.title')} title={t('about.title')}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={panelId}
        className="min-w-[44px] min-h-[44px] rounded-xl shrink-0 inline-flex items-center justify-center hover:bg-slate-50"
      >
        {wordmark ? <span className="px-1 text-lg font-bold tracking-wide text-[#19796c]">Alif</span> : <AlifLogo className="h-9 w-9" />}
      </button>
      <SlidingPanel id={panelId} isOpen={open} onClose={close}
        returnFocus={() => trigger.current} title={t('about.title')}>
        {open && (
          <>
            <div className="mx-auto max-w-sm space-y-2 pb-4 text-center">
              <AlifLogo className="mx-auto h-24 w-24 rounded-2xl sm:h-28 sm:w-28" />
              <p className="font-display text-2xl font-bold text-slate-900">{applicationConfig.name}</p>
              <p className="font-semibold text-sky-800">{t('about.slogan')}</p>
              <p className="text-sm leading-relaxed text-slate-700">{t('about.description')}</p>
              <p className="text-sm tabular-nums text-slate-600">{t('about.version', { version: __ALIF_APP_VERSION__ })}</p>
              <p className="text-sm font-bold text-slate-900">{t('about.developedBy')}</p>
            </div>
            <button type="button" aria-expanded={creditsOpen} aria-controls="alif-about-credits"
              onClick={() => setCreditsOpen(!creditsOpen)}
              className="mx-auto block min-h-[44px] rounded-xl bg-sky-50 px-4 font-semibold text-sky-900 hover:bg-sky-100">
              {t('about.credits')}
            </button>
            <div id="alif-about-credits" hidden={!creditsOpen} className="mt-4 space-y-4 text-sm text-slate-700">
              <h3 className="font-bold text-slate-900">{t('about.audioCredits')}</h3>
              <p>{t('about.audioProcessing')}</p>
              {Object.entries(audioCredits).map(([language, { voice, model, sources }]) => (
                <section key={voice} className="space-y-2 rounded-xl border border-slate-200 p-3">
                  <h4 className="font-semibold">
                    <a href={model} target="_blank" rel="noreferrer" className={linkClass}>{voice}</a>
                  </h4>
                  {language === 'ar' && <p>{t('about.arabicAudioProcessing')}</p>}
                  <ul className="space-y-2">
                    {sources.map((source) => (
                      <li key={source.source}>
                        <a href={source.source} target="_blank" rel="noreferrer" className={linkClass}>{source.title}</a>
                        <p>{source.credit}</p>
                        {'terms' in source ? (
                          <a href={source.terms} target="_blank" rel="noreferrer" className={linkClass}>
                            {t('about.audioTerms')}
                          </a>
                        ) : source.license === 'Public domain' ? (
                          <p>{t('about.publicDomain')}</p>
                        ) : (
                          <a href={source.license} target="_blank" rel="noreferrer" className={linkClass}>
                            {source.license === 'https://creativecommons.org/licenses/by/4.0/' ? t('about.ccBy') :
                              source.license === 'https://creativecommons.org/publicdomain/zero/1.0/' ? 'CC0 1.0' : source.license}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              <LicenseTexts notices={audioLicenses} />
              <h3 className="font-bold text-slate-900">{t('about.interfaceCredits')}</h3>
              <LicenseTexts notices={interfaceLicenses} />
            </div>
          </>
        )}
      </SlidingPanel>
    </>
  );
}

function LicenseTexts({ notices }: { notices: Record<string, string> }) {
  return Object.entries(notices).map(([name, text]) => (
    <details key={name} className="rounded-lg border border-slate-200 px-3">
      <summary tabIndex={0} className="min-h-[44px] cursor-pointer content-center font-semibold">{name}</summary>
      <pre className="pb-3 text-xs leading-relaxed whitespace-pre-wrap break-words" dir="ltr" lang="en">{text}</pre>
    </details>
  ));
}
