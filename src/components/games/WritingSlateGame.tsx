import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { useReportPedagogicalExercise } from '../../curriculum/ActivePedagogyContext';
import React, { useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { ARABIC_LETTERS } from '../../data/arabicCurriculum';
import { resolveStaticResourceAudio, type PedagogicalResource } from '../../curriculum/pedagogicalResources';
import type { PracticeDifficulty, ResolvedPracticeConfig } from '../../curriculum/practiceConfig';
import { practiceInstructions } from '../../curriculum/resources/instructions/fr/companion.json';
import { playAudioFileUrl } from '../../utils/soundEngine';
import { PracticeActivity, PracticeText, practiceButton, usePracticeSession } from '../ui/PracticeActivity';
import { SlateCanvas } from '../ui/SlateCanvas';
import { allowsIntervention, PedagogicalFeedback, useSupervisor } from '../ui/SupervisorContext';

const instructions: Partial<Record<ResolvedPracticeConfig['exerciseType'], string>> = practiceInstructions.writing;

export function WritingSlateGame(props: { activityId: string; initialDifficultyId?: string; onBack: () => void }) {
  return (
    <PracticeActivity {...props} toolId="writing-slate">
      {(config, difficulty) => <WritingSession config={config} difficulty={difficulty} />}
    </PracticeActivity>
  );
}

function WritingSession({ config, difficulty }: { config: ResolvedPracticeConfig; difficulty: PracticeDifficulty }) {
  const session = usePracticeSession('writing-slate', config, difficulty);
  return !session.item ? <p role="status" className="p-4"><PedagogicalFeedback kind="information" text="Séance terminée." essential /></p> : (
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
  const { t: uiTranslate, legacy: uiLegacy, audioKeyForText } = useUiLocale();
  const supervisor = useSupervisor();
  const comparison = 'Compare avec le modèle.';
  const compareAudio = audioKeyForText(comparison);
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
  const instructionFr = instructions[config.exerciseType];
  useReportPedagogicalExercise({
    difficultyId: difficulty.id, resourceId: item.id, contentType: item.contentType,
    instructionFr, outcome: compared ? 'practiced' : undefined,
  });

  const showReference = compared || (!dictation && !gap && difficulty.showModel && (!tracing || Boolean(trajectory)));
  const textOnSlate = tracing && !trajectory && difficulty.showModel;

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-1 pt-1 text-center">
      <SlateCanvas onInkChange={setHasInk} square={item.contentType === 'letter' || Boolean(gap)}
        prompt={
          <>
            <p className="text-sm font-semibold">{index + 1} / {total} · {uiLegacy(instructionFr)}</p>
            {dictation && !progress.soundEnabled && !heard && <p role="status">{uiTranslate("screens.writingSlateGame.text001")}</p>}
            {audioError && <p role="status">{uiTranslate("screens.writingSlateGame.text002")}</p>}
            {gap && !compared && <PracticeText compact item={{ ...item, text: gap.beforeGap + ' □ ' + gap.afterGap }} />}
            {showReference && <PracticeText compact item={item} />}
            {textOnSlate && !compared && <p className="text-sm text-slate-600">{uiTranslate("screens.writingSlateGame.text003")}</p>}
          </>
        }
        controls={
          <>
            {audio && <button type="button" className={`${practiceButton} min-w-[44px]`}
              aria-label={heard ? uiTranslate("actions.listenAgain") : uiTranslate("actions.listen")} disabled={!progress.soundEnabled} onClick={() => {
              const request = ++audioRequest.current;
              setAudioError(false);
              void playAudioFileUrl(audio, {
                onEnd: () => { if (request === audioRequest.current) setHeard(true); },
                onError: () => { if (request === audioRequest.current) setAudioError(true); },
              }).catch(() => { if (request === audioRequest.current) setAudioError(true); });
            }}><Volume2 className="inline h-4 w-4 sm:mr-1" aria-hidden />
              <span className="hidden sm:inline">{heard ? uiTranslate("actions.listenAgain") : uiTranslate("actions.listen")}</span>
            </button>}
            {compared ? (
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <p role="status" className="text-xs"><PedagogicalFeedback kind="assistance" text={comparison} essential /></p>
                {compareAudio && supervisor?.preferences.audio && allowsIntervention(supervisor.preferences, 'assistance') &&
                  <button type="button" className={practiceButton} disabled={!progress.soundEnabled}
                    aria-label={`${uiTranslate('actions.listen')} · ${uiLegacy(comparison)}`}
                    onClick={() => supervisor.publish({ id: `compare:${performance.now()}`, kind: 'assistance',
                      audio: compareAudio, context: null }, true)}>
                    <Volume2 className="h-4 w-4" aria-hidden />
                  </button>}
                <button type="button" className={practiceButton} onClick={next}>{index + 1 < total ? uiTranslate("actions.next") : uiTranslate("screens.writingSlateGame.text005")}</button>
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" className={practiceButton} disabled={!hasInk || (dictation && !heard)}
                  onClick={() => { complete(); setCompared(true); }}>{dictation || gap ? uiTranslate("screens.writingSlateGame.text006") : uiTranslate("screens.writingSlateGame.text007")}</button>
                {dictation && audioError && !heard && <button type="button" className={practiceButton} onClick={next}>{uiTranslate("screens.writingSlateGame.text004")}</button>}
              </div>
            )}
          </>
        }>
        {textOnSlate && !compared && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center p-2">
            <PracticeText item={item} onSlate />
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
    </div>
  );
}
