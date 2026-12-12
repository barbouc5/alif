import React, { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { ARABIC_LETTERS } from '../../data/arabicCurriculum';
import { resolveStaticResourceAudio, type PedagogicalResource } from '../../curriculum/pedagogicalResources';
import type { PracticeDifficulty, ResolvedPracticeConfig } from '../../curriculum/practiceConfig';
import { playAudioFileUrl } from '../../utils/soundEngine';
import { PracticeActivity, PracticeText, practiceButton, usePracticeSession } from '../ui/PracticeActivity';
import { SlateCanvas } from '../ui/SlateCanvas';

const instructions: Partial<Record<ResolvedPracticeConfig['exerciseType'], string>> = {
  'guided-trace': 'Repasse sur le guide ou reproduis le modèle.',
  complete: 'Écris la lettre manquante sur l’ardoise.',
  copy: 'Recopie le modèle sur l’ardoise.',
  dictation: 'Écoute, écris, puis compare avec le modèle.',
};

export function WritingSlateGame(props: { activityId: string; initialDifficultyId?: string; onBack: () => void }) {
  return (
    <PracticeActivity {...props} toolId="writing-slate">
      {(config, difficulty) => <WritingSession config={config} difficulty={difficulty} />}
    </PracticeActivity>
  );
}

function WritingSession({ config, difficulty }: { config: ResolvedPracticeConfig; difficulty: PracticeDifficulty }) {
  const session = usePracticeSession('writing-slate', config, difficulty);
  return !session.item ? <p role="status" className="p-4">Séance terminée.</p> : (
    <WritingExercise key={session.item.id} item={session.item} config={config} difficulty={difficulty}
      index={session.index} total={session.total} next={session.next} complete={() => session.complete(false, true)} />
  );
}

function WritingExercise({ item, config, difficulty, index, total, next, complete }: {
  item: PedagogicalResource;
  config: ResolvedPracticeConfig;
  difficulty: PracticeDifficulty;
  index: number;
  total: number;
  next: () => void;
  complete: () => void;
}) {
  const { activeResources } = useCurriculum();
  const { progress } = useProgress();
  const [hasInk, setHasInk] = useState(false);
  const [heard, setHeard] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [compared, setCompared] = useState(false);
  const audioRequest = useRef(0);
  useEffect(() => () => { audioRequest.current += 1; }, []);
  const dictation = config.exerciseType === 'dictation';
  const tracing = config.exerciseType === 'guided-trace';
  const gap = config.exerciseType === 'complete' && item.slateItemIds?.map(
    (id) => activeResources.completeSlateById.get(id)
  ).find(Boolean);
  const trajectory = tracing && difficulty.showGuide
    ? ARABIC_LETTERS.find((letter) => letter.id === item.id && letter.tracePoints.length > 1)
    : undefined;
  const audio = difficulty.audioEnabled && resolveStaticResourceAudio(item.audioKeys, activeResources);
  const showReference = compared || (!dictation && !gap && difficulty.showModel && (!tracing || Boolean(trajectory)));
  const textOnSlate = tracing && !trajectory && difficulty.showModel;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-2 p-2 text-center">
      <p className="text-sm font-semibold">{index + 1} / {total} · {instructions[config.exerciseType]}</p>
      {(audio || audioError) && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          {audio && <button type="button" className={practiceButton} disabled={!progress.soundEnabled} onClick={() => {
            const request = ++audioRequest.current;
            setAudioError(false);
            void playAudioFileUrl(audio, {
              onEnd: () => { if (request === audioRequest.current) setHeard(true); },
              onError: () => { if (request === audioRequest.current) setAudioError(true); },
            }).catch(() => { if (request === audioRequest.current) setAudioError(true); });
          }}><Volume2 className="mr-1 inline h-4 w-4" aria-hidden />{heard ? 'Réécouter' : 'Écouter'}</button>}
          {dictation && !progress.soundEnabled && !heard && <p role="status">Active le son pour écouter la dictée.</p>}
          {audioError && <p role="status">Impossible de lire cet audio.</p>}
        </div>
      )}
      {gap && !compared && <PracticeText item={{ ...item, text: gap.beforeGap + ' □ ' + gap.afterGap }} />}
      {showReference && <PracticeText item={item} />}
      {textOnSlate && !compared && <p className="text-sm text-slate-600">Modèle à reproduire</p>}
      <SlateCanvas onInkChange={setHasInk} square={item.contentType === 'letter' || Boolean(gap)}>
        {textOnSlate && !compared && (
          <div aria-hidden="true" className="pointer-events-none flex min-w-0 justify-center">
            <PracticeText item={item} subdued />
          </div>
        )}
        {trajectory && !compared && (
          <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
            <polyline points={trajectory.tracePoints.map(({ x, y }) => `${x},${y}`).join(' ')}
              fill="none" stroke="#64748b" strokeWidth="1.2" strokeDasharray="2 2" />
            <circle cx={trajectory.tracePoints[0].x} cy={trajectory.tracePoints[0].y} r="2.5" fill="#d97706" />
            {trajectory.traceDots?.map(({ x, y }) => <circle key={`${x}:${y}`} cx={x} cy={y} r="1.8" fill="#64748b" />)}
          </svg>
        )}
        {difficulty.showGuide && !trajectory && !compared && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[68%] border-t border-dashed border-slate-300" />
        )}
      </SlateCanvas>
      {compared ? (
        <div className="space-y-2">
          <p role="status">Compare ton écriture avec le modèle.</p>
          <button type="button" className={practiceButton} onClick={next}>{index + 1 < total ? 'Suivant' : 'Terminer'}</button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={practiceButton} disabled={!hasInk || (dictation && !heard)}
            onClick={() => { complete(); setCompared(true); }}>{dictation || gap ? 'Révéler le modèle' : 'Comparer'}</button>
          {dictation && audioError && !heard && <button type="button" className={practiceButton} onClick={next}>Passer</button>}
        </div>
      )}
    </div>
  );
}
