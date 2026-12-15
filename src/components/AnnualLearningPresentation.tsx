import { useEffect, useState } from 'react';
import { AudioLines } from 'lucide-react';
import { useCurriculum } from '../curriculum/CurriculumContext';
import type { AnnualLearningStep, AnnualSupport } from '../curriculum/annualPlan';
import { playCatalogAudio, stopSpeech } from '../utils/soundEngine';
import { annualPrimary as primary, annualButton as button, ArabicText, SupportPanel } from './AnnualTaskPanel';

export function AnnualLearningPresentation({ step, support, soundEnabled, onContinue, action }: {
  step: Exclude<AnnualLearningStep, { kind: 'guided' | 'practice' }>;
  support?: AnnualSupport;
  soundEnabled: boolean;
  onContinue: () => void;
  action: string;
}) {
  const [frame, setFrame] = useState(0);
  const [unavailable, setUnavailable] = useState(false);
  const { activeLanguage } = useCurriculum();
  const frames = step.kind === 'demonstrate' ? step.frames : [];
  const lastFrame = frame >= frames.length - 1;
  const [workedExample, ...commentary] = (frames[frame] ?? '').split(' · ');
  const hasArabicExample = commentary.length > 0 && /^[\u0600-\u06ff]/u.test(workedExample);
  const text = support?.textAr ?? step.textAr ?? '';
  const focus = step.focusAr;
  const index = focus ? text.indexOf(focus) : -1;
  const audioId = support?.audioId;
  useEffect(() => stopSpeech, []);
  return <section className="space-y-3" data-learning-presentation={step.kind}>
    {step.bodyFr && <p className="text-base leading-relaxed">{step.bodyFr}</p>}
    {support && <SupportPanel support={index >= 0 ? { ...support, textAr: undefined } : support} />}
    {index >= 0 && focus ? <p lang={activeLanguage.bcp47} dir={activeLanguage.readingDirection}
      className={`${activeLanguage.typography.fontClass} whitespace-pre-line break-words rounded-xl bg-white p-3 text-right text-xl leading-loose sm:text-2xl`}>
      {text.slice(0, index)}<mark className="rounded bg-amber-200 text-slate-950">{focus}</mark>{text.slice(index + focus.length)}
    </p> : step.textAr && <div className="rounded-xl bg-sky-50 p-3"><ArabicText text={step.textAr} /></div>}
    {audioId && soundEnabled && <button type="button" className={button}
      onClick={() => { setUnavailable(false); void playCatalogAudio(audioId, { onError: () => setUnavailable(true) }); }}>
      <AudioLines aria-hidden="true" className="mr-2 inline h-5 w-5" />Écouter le modèle
    </button>}
    {unavailable && <p role="status">Le son est indisponible. Tu peux encore regarder l’exemple.</p>}
    {frames.length > 0 && <div aria-live="polite" className="space-y-2 rounded-xl bg-sky-50 p-3">
      <p className="text-sm font-semibold text-sky-800">Exemple · {frame + 1} sur {frames.length}</p>
      {hasArabicExample ? <><ArabicText text={workedExample} /><p>{commentary.join(' · ')}</p></>
        : <p dir="auto" className="whitespace-pre-line break-words text-lg leading-loose">{frames[frame]}</p>}
    </div>}
    <div className="flex flex-wrap gap-2">
      {frame > 0 && <button type="button" className={button} onClick={() => setFrame(frame - 1)}>Étape précédente</button>}
      <button type="button" className={primary} onClick={() => {
        if (lastFrame) onContinue();
        else setFrame(frame + 1);
      }}>{lastFrame ? action : 'Voir la suite de l’exemple'}</button>
    </div>
  </section>;
}
