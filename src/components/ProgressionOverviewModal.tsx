import { useUiLocale } from '../curriculum/UiLocaleContext';
import { useModalFocus } from './ui/useModalFocus';
import React, { useMemo } from 'react';
import { BarChart3, CheckCircle2, HelpCircle, Target, X } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { useCurriculum } from '../curriculum/CurriculumContext';
import {
  getStatusLabelFr,
  type CompetencyProgressStatus,
} from '../curriculum/progressionService';
import { buildTutorPedagogicalSnapshot } from '../curriculum/tutorConsultationService';

interface ProgressionOverviewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function getStatusBadgeStyle(status: CompetencyProgressStatus): string {
  switch (status) {
    case 'mastered':
      return 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]';
    case 'to_consolidate':
      return 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]';
    case 'in_progress':
      return 'bg-[#E0F2FE] border-[#BAE6FD] text-[#0369A1]';
    case 'discovering':
      return 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]';
    case 'not_started':
      return 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]';
    case 'not_evaluated':
      return 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569]';
  }
}

export const ProgressionOverviewModal: React.FC<ProgressionOverviewModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t: uiTranslate, legacy: uiLegacy } = useUiLocale();
  const { progress, levelProgress } = useProgress();
  const { activeCurriculum, activeResources } = useCurriculum();

  const snapshot = useMemo(
    () =>
      buildTutorPedagogicalSnapshot(activeCurriculum, activeResources, levelProgress, {
        gamesPlayed: progress.gamesPlayed,
      }),
    [activeCurriculum, activeResources, levelProgress, progress.gamesPlayed]
  );

  const modal = useModalFocus<HTMLDivElement>(isOpen, onClose);
  if (!isOpen) return null;

  const successPercent =
    snapshot.globalSummary.totalAttemptsCount > 0
      ? Math.round(
          ((snapshot.globalSummary.totalAttemptsCount -
            snapshot.globalSummary.totalErrorsCount) /
            snapshot.globalSummary.totalAttemptsCount) *
            100
        )
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      ref={modal}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="progression-overview-title"
    >
      <div className="w-full max-w-3xl max-h-[90dvh] bg-white border border-[#E2E8F0] rounded-2xl shadow-xl flex flex-col overflow-hidden">
        <header className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] border border-[#BAE6FD] flex items-center justify-center text-[#0284C7] shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="progression-overview-title"
                className="text-base sm:text-lg font-bold text-[#0F172A] truncate"
              >{uiTranslate("screens.progressionOverviewModal.text001", { p0: snapshot.curriculumCode, p1: snapshot.curriculumLabelFr })}</h2>
              <p className="text-xs text-[#64748B] truncate">{uiTranslate("screens.progressionOverviewModal.text002")}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={uiTranslate("screens.progressionOverviewModal.text015")}
            className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#475569] inline-flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Summary metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
              <span className="text-[11px] font-medium text-[#64748B] block">{uiTranslate("screens.progressionOverviewModal.text003")}</span>
              <span className="text-xl font-bold text-[#0F172A] tabular-nums">
                {snapshot.globalSummary.totalSessionsCompleted}
              </span>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
              <span className="text-[11px] font-medium text-[#64748B] block">{uiTranslate("screens.progressionOverviewModal.text004")}</span>
              <span className="text-xl font-bold text-[#0F172A] tabular-nums">
                {snapshot.globalSummary.totalAttemptsCount}
              </span>
            </div>

            <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-3">
              <span className="text-[11px] font-medium text-[#065F46] block">{uiTranslate("screens.progressionOverviewModal.text005")}</span>
              <span className="text-xl font-bold text-[#047857] tabular-nums">
                {successPercent !== null ? `${successPercent}%` : '—'}
              </span>
            </div>

            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
              <span className="text-[11px] font-medium text-[#64748B] block">{uiTranslate("screens.progressionOverviewModal.text006")}</span>
              <span className="text-xl font-bold text-[#0F172A] tabular-nums">
                {snapshot.strengthsAndNeeds.masteredCompetenciesCount}/
                {snapshot.competencies.length}
              </span>
            </div>
          </div>

          {/* Competencies */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#0284C7] shrink-0" />
              <h3 className="text-sm font-bold text-[#0F172A]">{uiTranslate("screens.progressionOverviewModal.text007")}</h3>
            </div>

            {snapshot.competencies.length === 0 ? (
              <p className="text-xs text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">{uiTranslate("screens.progressionOverviewModal.text008")}</p>
            ) : (
              <div className="space-y-2">
                {snapshot.competencies.map((comp) => (
                  <div
                    key={comp.competencyId}
                    className="bg-white border border-[#E2E8F0] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[#0F172A]">
                        {uiLegacy(comp.labelFr)}
                      </div>
                      <p className="text-xs text-[#475569] mt-0.5">{uiLegacy(comp.reasonFr)}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {comp.attemptsCount > 0 && (
                        <span className="text-xs font-semibold text-[#475569] tabular-nums">
                          {comp.attemptsCount - comp.errorsCount}/{comp.attemptsCount}
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${getStatusBadgeStyle(
                          comp.status
                        )}`}
                      >
                        {getStatusLabelFr(comp.status)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Learning paths (if declared in this curriculum) */}
          {snapshot.learningPaths.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-bold text-[#0F172A]">{uiTranslate("screens.miniGamesHub.text001")}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {snapshot.learningPaths.map((lp) => (
                  <div
                    key={lp.pathId}
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#0F172A] truncate">
                        {uiLegacy(lp.titleFr)}
                      </span>
                      <span className="text-xs font-bold text-[#0284C7] tabular-nums shrink-0">
                        {lp.completedRequiredCount}/{lp.totalRequiredCount}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569]">
                      {lp.isCompleted
                        ? uiTranslate("screens.progressionOverviewModal.text016")
                        : lp.nextStepLabelFr
                        ? uiTranslate("screens.progressionOverviewModal.text017", { p0: lp.nextStepLabelFr })
                        : uiTranslate("screens.progressionOverviewModal.text018")}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Strengths and consolidation items */}
          {(snapshot.strengthsAndNeeds.masteredResources.length > 0 ||
            snapshot.strengthsAndNeeds.resourcesToConsolidate.length > 0) && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#ECFDF5]/60 border border-[#A7F3D0] rounded-xl p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#065F46]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{uiTranslate("screens.progressionOverviewModal.text009")}</span>
                </div>
                {snapshot.strengthsAndNeeds.masteredResources.length === 0 ? (
                  <p className="text-xs text-[#475569]">{uiTranslate("screens.progressionOverviewModal.text010")}</p>
                ) : (
                  <ul className="space-y-1">
                    {snapshot.strengthsAndNeeds.masteredResources.slice(0, 6).map((r) => (
                      <li
                        key={r.resourceId}
                        className="text-xs text-[#0F172A] flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-medium">
                          {uiLegacy(r.labelFr)}
                          {r.text && r.text !== r.labelFr ? ` · ${r.text}` : ''}
                        </span>
                        <span className="text-[11px] font-bold text-[#047857] tabular-nums shrink-0">
                          {r.stats.firstTrySuccessCount}/{r.stats.attemptsCount}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="bg-[#FFFBEB]/70 border border-[#FDE68A] rounded-xl p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#92400E]">
                  <HelpCircle className="w-4 h-4 shrink-0" />
                  <span>{uiTranslate("screens.progressionOverviewModal.text011")}</span>
                </div>
                {snapshot.strengthsAndNeeds.resourcesToConsolidate.length === 0 ? (
                  <p className="text-xs text-[#475569]">{uiTranslate("screens.progressionOverviewModal.text012")}</p>
                ) : (
                  <ul className="space-y-1">
                    {snapshot.strengthsAndNeeds.resourcesToConsolidate.slice(0, 6).map((r) => (
                      <li
                        key={r.resourceId}
                        className="text-xs text-[#0F172A] flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-medium">
                          {uiLegacy(r.labelFr)}
                          {r.text && r.text !== r.labelFr ? ` · ${r.text}` : ''}
                        </span>
                        <span className="text-[11px] font-bold text-[#B45309] tabular-nums shrink-0">{uiTranslate("screens.progressionOverviewModal.text013", { p0: r.stats.errorsCount })}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          {/* Activities breakdown */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-[#0F172A]">{uiTranslate("screens.progressionOverviewModal.text014")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {snapshot.activities
                .filter((a) => a.enabled)
                .map((act) => {
                  const s = act.stats;
                  return (
                    <div
                      key={act.activityId}
                      className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0F172A] truncate">
                          {uiLegacy(act.labelFr)}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          {s
                            ? uiTranslate("screens.progressionOverviewModal.text019", { p0: s.sessionsCompleted, p1: s.exercisesCompleted })
                            : uiTranslate("screens.progressionOverviewModal.text020")}
                        </div>
                      </div>
                      {s && s.attemptsCount > 0 && (
                        <span className="px-2 py-0.5 rounded-lg bg-white border border-[#CBD5E1] text-[11px] font-bold text-[#0F172A] tabular-nums shrink-0">
                          {s.firstTrySuccessCount + s.multiTrySuccessCount}/{s.attemptsCount}
                        </span>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
