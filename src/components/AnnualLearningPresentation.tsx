import { useEffect, useState } from 'react';
import type { AnnualLearningStep, AnnualSupport } from '../curriculum/annualPlan';
import { playCatalogAudio, stopSpeech } from '../utils/soundEngine';
import { ArabicText, SupportPanel } from './AnnualTaskPanel';

export function AnnualLearningPresentation({ step, support, soundEnabled, frame }: {
  step: Exclude<AnnualLearningStep, { kind: 'guided' | 'practice' }>;
  support?: AnnualSupport;
  soundEnabled: boolean;
  frame: number;
}) {
  const [unavailable, setUnavailable] = useState(false);
  const frames = step.kind === 'demonstrate' ? step.frames : [];
  const [workedExample, ...commentary] = (frames[frame] ?? '').split(' · ');
  const hasArabicExample = commentary.length > 0 && /^[\u0600-\u06ff]/u.test(workedExample);
  useEffect(() => stopSpeech, []);
  return <section className="space-y-2" data-learning-presentation={step.kind}>
    {step.bodyFr && <p className="text-base leading-relaxed">{step.bodyFr}</p>}
    {support && <SupportPanel support={support} focus={step.focusAr} hideTitle={support.titleFr === step.titleFr} onPlay={soundEnabled ? (id) => {
      setUnavailable(false);
      void playCatalogAudio(id, { onError: () => setUnavailable(true) });
    } : undefined} />}
    {step.textAr && <div className="rounded-xl bg-sky-50 p-2"><ArabicText text={step.textAr} focus={step.focusAr} /></div>}
    {unavailable && <p role="status">Le son est indisponible. Tu peux encore regarder l’exemple.</p>}
    {frames.length > 0 && <div aria-live="polite" className="space-y-1 rounded-xl bg-sky-50 p-2 sm:p-3">
      {hasArabicExample ? <><ArabicText text={workedExample} /><p>{commentary.join(' · ')}</p></>
        : <p dir="auto" className="whitespace-pre-line break-words text-lg leading-loose">{frames[frame]}</p>}
    </div>}
  </section>;
}
