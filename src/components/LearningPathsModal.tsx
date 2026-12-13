import { useUiLocale } from '../curriculum/UiLocaleContext';
import { useModalFocus } from './ui/useModalFocus';
import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { resolveCurriculumLearningPaths } from '../curriculum/learningPaths';
import type { ActivityInstanceId } from '../curriculum/types';

interface LearningPathsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLaunchPathStep: (
    pathId: string,
    stepId: string,
    activityId: ActivityInstanceId,
    difficultyId?: string
  ) => void;
}

export const LearningPathsModal: React.FC<LearningPathsModalProps> = ({
  isOpen,
  onClose,
  onLaunchPathStep,
}) => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { activeCurriculum } = useCurriculum();
  const { pedagogicalProgress, resetPathProgress } = useProgress();
  const [confirmResetPathId, setConfirmResetPathId] = useState<string | null>(null);

  const paths = useMemo(
    () => resolveCurriculumLearningPaths(activeCurriculum, pedagogicalProgress),
    [activeCurriculum, pedagogicalProgress]
  );

  const modal = useModalFocus<HTMLDivElement>(isOpen, onClose);
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      ref={modal}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="learning-paths-title"
    >
      <div className="w-full max-w-2xl max-h-[88dvh] bg-white border border-[#E2E8F0] rounded-2xl shadow-xl flex flex-col overflow-hidden">
        <header className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] flex items-center justify-center text-[#0284C7] shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="learning-paths-title"
                className="text-base sm:text-lg font-bold text-[#0F172A] truncate"
              >{uiTranslate("screens.learningPathsModal.text001", { p0: activeCurriculum.metadata.code })}</h2>
              <p className="text-xs text-[#64748B] truncate">{uiTranslate("screens.learningPathsModal.text002")}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={uiTranslate("screens.learningPathsModal.text008")}
            className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#475569] inline-flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {paths.length === 0 ? (
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-5 text-center text-sm text-[#475569]">{uiTranslate("screens.learningPathsModal.text003")}</div>
          ) : (
            paths.map((path) => {
              const targetStep = path.nextStep ?? path.firstAvailableStep;
              const pct = Math.round(path.completionRatio * 100);

              return (
                <section
                  key={path.config.id}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base font-bold text-[#0F172A]">
                        {uiLegacy(path.config.labelFr)}
                      </h3>
                      {path.config.descriptionFr && (
                        <p className="text-xs text-[#475569] mt-0.5">
                          {uiLegacy(path.config.descriptionFr)}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <span className="inline-block px-2.5 py-1 rounded-lg bg-white border border-[#CBD5E1] text-xs font-bold text-[#0F172A] tabular-nums">{uiTranslate("screens.learningPathsModal.text004", { p0: path.completedRequiredCount, p1: path.totalRequiredCount, p2: pct })}</span>
                    </div>
                  </div>

                  {/* Thin progress bar */}
                  <div className="h-2 bg-[#E2E8F0] rounded-lg overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        path.isCompleted ? 'bg-[#059669]' : 'bg-[#0284C7]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Ordered steps */}
                  <ol className="space-y-1.5">
                    {path.steps.map((s) => (
                      <li key={s.step.id}>
                        <button
                          type="button"
                          disabled={!s.available}
                          onClick={() => {
                            if (!s.available) return;
                            onLaunchPathStep(
                              path.config.id,
                              s.step.id,
                              s.step.activityId,
                              s.step.difficultyId
                            );
                            onClose();
                          }}
                          className={`w-full min-h-[46px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 transition-colors ${
                            !s.available
                              ? 'bg-[#F1F5F9] border-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
                              : s.completed
                              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] hover:bg-[#D1FAE5]'
                              : 'bg-white border-[#CBD5E1] text-[#0F172A] hover:border-[#0284C7]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            {s.completed ? (
                              <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                            ) : (
                              <span className="w-5 h-5 rounded-md bg-[#F1F5F9] border border-[#CBD5E1] text-[11px] font-bold text-[#475569] tabular-nums inline-flex items-center justify-center shrink-0">
                                {s.index + 1}
                              </span>
                            )}
                            <span className="text-xs sm:text-sm font-bold truncate">
                              {uiLegacy(s.labelFr)}
                            </span>
                            {s.step.optional && (
                              <span className="text-[10px] font-semibold text-[#64748B]">{uiTranslate("screens.learningPathsModal.text005")}</span>
                            )}
                          </span>

                          <span className="text-xs font-bold shrink-0">
                            {!s.available
                              ? uiTranslate("screens.learningPathsModal.text009")
                              : s.completed
                              ? uiTranslate("screens.learningPathsModal.text010")
                              : uiTranslate("screens.learningPathsModal.text011")}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {targetStep && targetStep.available ? (
                      <button
                        type="button"
                        onClick={() => {
                          onLaunchPathStep(
                            path.config.id,
                            targetStep.step.id,
                            targetStep.step.activityId,
                            targetStep.step.difficultyId
                          );
                          onClose();
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
                      >
                        <Play className="w-4 h-4 shrink-0" />
                        <span>
                          {path.isCompleted
                            ? uiTranslate("screens.learningPathsModal.text012")
                            : path.isStarted
                            ? uiTranslate("screens.learningPathsModal.text013", { p0: targetStep.labelFr })
                            : uiTranslate("screens.learningPathsModal.text014", { p0: targetStep.labelFr })}
                        </span>
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-[#64748B]">{uiTranslate("screens.learningPathsModal.text006")}</span>
                    )}

                    {path.isStarted &&
                      (confirmResetPathId === path.config.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              resetPathProgress(path.config.id);
                              setConfirmResetPathId(null);
                            }}
                            className="min-h-[40px] px-3 rounded-lg bg-[#DC2626] text-white text-xs font-bold"
                          >{uiTranslate("screens.audioConfigModal.text041")}</button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetPathId(null)}
                            className="min-h-[40px] px-2.5 rounded-lg bg-white border border-[#CBD5E1] text-xs font-bold text-[#475569]"
                          >{uiTranslate("actions.cancel")}</button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmResetPathId(path.config.id)}
                          className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#475569] text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                          <span>{uiTranslate("screens.learningPathsModal.text007")}</span>
                        </button>
                      ))}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
