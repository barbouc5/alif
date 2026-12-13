import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { buildActivePedagogicalContext, type ActivePedagogicalContext, type ActivePedagogicalExercise } from './tutorConsultationService';
import type { ValidatedCurriculum } from './types';

const Reader = createContext<ActivePedagogicalContext | null>(null);
const Writer = createContext<((exercise: ActivePedagogicalExercise) => void) | null>(null);
const empty: ActivePedagogicalExercise = {};

export function ActivePedagogyProvider({ curriculum, activityId, path, children }: {
  curriculum: ValidatedCurriculum;
  activityId: string | null;
  path?: { pathId: string; stepId: string; activityId: string; difficultyId?: string } | null;
  children: ReactNode;
}) {
  const [exercise, setExercise] = useState(empty);
  const active = useMemo(() => buildActivePedagogicalContext(curriculum, activityId, exercise, path),
    [curriculum, activityId, exercise, path]);
  return <Reader.Provider value={active}><Writer.Provider value={setExercise}>{children}</Writer.Provider></Reader.Provider>;
}

export function useActivePedagogicalContext() {
  return useContext(Reader);
}

export function useReportPedagogicalExercise({
  difficultyId, resourceId, contentType, interaction, instructionFr, instructionAudioBlocked, microphoneActive, outcome,
}: ActivePedagogicalExercise) {
  const report = useContext(Writer);
  useEffect(() => {
    if (!report) return;
    report({ difficultyId, resourceId, contentType, interaction, instructionFr, instructionAudioBlocked, microphoneActive, outcome });
    return () => report(empty);
  }, [report, difficultyId, resourceId, contentType, interaction, instructionFr, instructionAudioBlocked, microphoneActive, outcome]);
}
