import { useEffect, useState } from 'react';
import type { AnnualLearningStep, AnnualSupport } from '../curriculum/annualPlan';
import { playCatalogAudio, stopSpeech } from '../utils/soundEngine';
import { ArabicText, SupportPanel } from './AnnualTaskPanel';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { WordVisual } from './WordVisual';
import { PedagogicalFeedback } from './ui/SupervisorContext';

export function AnnualLearningPresentation({ step, support, soundEnabled, frame }: {
  step: Exclude<AnnualLearningStep, { kind: 'guided' | 'practice' }>;
  support?: AnnualSupport;
  soundEnabled: boolean;
  frame: number;
}) {
  const [unavailable, setUnavailable] = useState(false);
  const { activeResources } = useCurriculum();
  const illustration = step.kind === 'discover' && !support?.illustration
    ? activeResources.lexicalCatalog.getVisualsForEntry(support?.textAr ?? step.textAr ?? '')[0] : undefined;
  const frames = step.kind === 'demonstrate' ? step.frames : [];
  const [workedExample, ...commentary] = (frames[frame] ?? '').split(' · ');
  const hasArabicExample = commentary.length > 0 && /^[\u0600-\u06ff]/u.test(workedExample);
  useEffect(() => stopSpeech, []);
  return <section className="space-y-2" data-learning-presentation={step.kind}>
    {illustration && <figure className="rounded-2xl bg-[#eaf3ef] py-3 text-center sm:py-5"
      aria-label={support?.titleFr ?? step.titleFr} data-learning-illustration>
      <WordVisual visual={illustration.visual} className="mx-auto h-40 w-40 max-w-full object-contain sm:h-56 sm:w-56" />
    </figure>}
    {step.kind !== 'discover' && step.bodyFr && <p className="text-base leading-relaxed">{step.bodyFr}</p>}
    {support && <SupportPanel support={support} focus={step.focusAr} hideTitle={support.titleFr === step.titleFr} onPlay={soundEnabled ? (id) => {
      setUnavailable(false);
      void playCatalogAudio(id, { onError: () => setUnavailable(true) });
    } : undefined} />}
    {step.textAr && <div className="rounded-xl bg-sky-50 p-2"><ArabicText text={step.textAr} focus={step.focusAr} /></div>}
    {step.kind === 'discover' && step.bodyFr && <p className="text-base leading-relaxed">{step.bodyFr}</p>}
    {unavailable && <PedagogicalFeedback kind="warning" text="Son indisponible. Tu peux encore regarder l’exemple." />}
    {frames.length > 0 && <div aria-live="polite" className="space-y-1 rounded-xl bg-sky-50 p-2 sm:p-3">
      {hasArabicExample ? <><ArabicText text={workedExample} /><p>{commentary.join(' · ')}</p></>
        : <p dir="auto" className="whitespace-pre-line break-words text-lg leading-loose">{frames[frame]}</p>}
    </div>}
  </section>;
}
