import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Lightbulb, Volume2, X } from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { useActivePedagogicalContext } from '../../curriculum/ActivePedagogyContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { resolvePedagogicalCompanion } from '../../curriculum/tutorConsultationService';
import { playAudioFileUrl } from '../../utils/soundEngine';

const buttonClass = 'inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

export function PedagogicalCompanion({ renderHeading }: { renderHeading: (launcher: ReactNode) => ReactNode }) {
  const context = useActivePedagogicalContext();
  const [open, setOpen] = useState(false);
  const id = useId();
  const launcher = useRef<HTMLButtonElement>(null);
  if (!context) return renderHeading(null);

  const scope = JSON.stringify([
    context.activityId, context.difficultyId, context.resourceId, context.interaction,
    context.exerciseType, context.instructionFr,
  ]);
  const close = () => {
    setOpen(false);
    launcher.current?.focus({ preventScroll: true });
  };

  return (
    <>
      {renderHeading(
        <button type="button" ref={launcher} aria-label="Compagnon Alif" aria-expanded={open}
          aria-controls={open ? id : undefined} title="Compagnon Alif" onClick={() => setOpen(!open)}
          className="ml-auto inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-sky-50 aria-expanded:bg-sky-100">
          <img src="/assets/home/hero-lion.webp" alt="" className="h-8 w-8 object-contain" />
        </button>
      )}
      {open && <CompanionPanel key={scope} id={id} response={resolvePedagogicalCompanion(context)} onClose={close} />}
    </>
  );
}

function CompanionPanel({ id, response, onClose }: {
  id: string;
  response: ReturnType<typeof resolvePedagogicalCompanion>;
  onClose: () => void;
}) {
  const { progress } = useProgress();
  const { activeResources } = useCurriculum();
  const [showHint, setShowHint] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const playback = useRef<AbortController | null>(null);
  const audioPath = response.instructionAudio && activeResources.audioCatalog.resolveFrench(response.instructionAudio)?.path;

  useEffect(() => () => { playback.current?.abort(); }, [audioPath]);

  function listen() {
    if (!audioPath || !progress.soundEnabled || playback.current) return;
    const controller = new AbortController();
    playback.current = controller;
    setAudioError(false);
    void playAudioFileUrl(audioPath, {
      signal: controller.signal,
      onError: () => setAudioError(true),
    }).finally(() => {
      if (playback.current === controller) playback.current = null;
    });
  }

  return (
    <section id={id} aria-label="Compagnon Alif"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
        }
      }}
      className="mb-1.5 max-h-[32dvh] min-w-0 shrink-0 overflow-y-auto overscroll-contain rounded-xl border border-sky-200 bg-sky-50 px-2 py-1.5 text-sm text-slate-900 sm:px-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {audioPath && (
          <button type="button" className={buttonClass} disabled={!progress.soundEnabled} onClick={listen}>
            <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" /> Écouter la consigne
          </button>
        )}
        <button type="button" className={buttonClass} aria-expanded={showHint}
          aria-controls={showHint ? `${id}-indice` : undefined} onClick={() => setShowHint(!showHint)}>
          <Lightbulb className="h-4 w-4 shrink-0" aria-hidden="true" /> {showHint ? 'Masquer l’indice' : 'Un indice'}
        </button>
        <button type="button" className={`${buttonClass} ml-auto min-w-[44px] justify-center`}
          aria-label="Fermer le compagnon" title="Fermer le compagnon" onClick={onClose}>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 font-semibold">{response.instructionFr}</p>
      {showHint && <p id={`${id}-indice`} role="status" className="mt-1">{response.hintFr}</p>}
      {response.encouragementFr && <p className="mt-1 font-medium text-sky-900">{response.encouragementFr}</p>}
      {audioError && <p role="status" className="mt-1">Cet audio est indisponible.</p>}
    </section>
  );
}
