import { useUiLocale } from '../../curriculum/UiLocaleContext';
import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Compass,
  GraduationCap,
  Power,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { useCurriculum } from '../../curriculum/CurriculumContext';
import { buildSchoolLevelOptions } from '../../curriculum/curriculumRegistry';
import { resolveAlphabetConfig } from '../../curriculum/activityConfig';
import { resolveCurriculumLearningPaths } from '../../curriculum/learningPaths';
import { getExplorerRank, TREASURE_STICKERS } from '../../data/arabicCurriculum';
import { playSoundEffect, stopSpeech } from '../../utils/soundEngine';
import { OfflineAudioPackControl } from '../OfflineAudioPackControl';
import { PWAInstallButton } from '../PWAInstallButton';
import { SlidingPanel } from './SlidingPanel';
import type { SupervisorPreference } from '../../context/supervisorPreferences';

const supervisorOptions: readonly [SupervisorPreference, string][] = [
  ['text', 'Messages textuels'],
  ['audio', 'Messages audio'],
  ['animated', 'Animation du fennec'],
  ['congratulations', 'Félicitations automatiques'],
  ['encouragements', 'Encouragements automatiques'],
  ['instructions', 'Consignes'],
  ['assistance', 'Indices et assistance'],
  ['compact', 'Toujours réduit'],
];

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onRequestExit?: () => void;
  onSchoolLevelChanged?: () => void;
  onOpenProgression?: () => void;
  onOpenLearningPaths?: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  onRequestExit,
  onSchoolLevelChanged,
  onOpenProgression,
  onOpenLearningPaths,
}) => {
  const { t: uiTranslate, legacy: uiLegacy, locale, locales, selectLocale } = useUiLocale();
  const {
    progress,
    schoolLevelId,
    storedSchoolLevelId,
    usedLevelFallback,
    toggleSound,
    setSchoolLevelId,
    resetProgress,
    unsavedProgress,
    retryProgressSave,
    supervisorPreferences,
    setSupervisorPreference,
  } = useProgress();
  const { activeCurriculum, availableCurricula, applicationConfig } = useCurriculum();
  const [confirmReset, setConfirmReset] = useState(false);
  const rank = getExplorerRank(progress.totalEarnedStars);

  const schoolLevelOptions = useMemo(
    () => buildSchoolLevelOptions(availableCurricula),
    [availableCurricula]
  );
  const activeAlphabetCount = useMemo(
    () => resolveAlphabetConfig(activeCurriculum).letters.length,
    [activeCurriculum]
  );
  const hasLearningPaths = useMemo(
    () => Boolean(activeCurriculum.annualPlan) || resolveCurriculumLearningPaths(activeCurriculum).length > 0,
    [activeCurriculum]
  );

  return (
    <SlidingPanel
      isOpen={isOpen}
      onClose={() => {
        setConfirmReset(false);
        onClose();
      }}
      title={uiTranslate("screens.settingsPanel.text016")}
      subtitle={uiTranslate("screens.settingsPanel.text017")}
      placement="bottom-md-right"
      widthClass="md:w-[440px]"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 p-3">
          <label className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
            {uiTranslate('settings.language')}
            <select value={locale.id} onChange={(event) => selectLocale(event.target.value)}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium">
              {locales.map((option) => <option key={option.id} value={option.id} lang={option.id}>{option.name}</option>)}
            </select>
          </label>
          <p className="mt-1 text-xs text-slate-600">{uiTranslate('settings.languageHelp')}</p>
        </div>
        <details className="rounded-xl border border-slate-200 px-3">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-bold">{uiTranslate("screens.pedagogicalSupervisor.text003")}</summary>
          <fieldset className="space-y-1 border-t border-slate-200 pb-2">
            <legend className="sr-only">{uiTranslate("screens.settingsPanel.text001")}</legend>
            <label className="flex min-h-[44px] items-center justify-between gap-2 text-sm font-semibold">{uiTranslate("screens.settingsPanel.text002")}<input type="checkbox" className="size-5 accent-sky-700" checked={supervisorPreferences.enabled}
                onChange={(event) => setSupervisorPreference('enabled', event.target.checked)} />
            </label>
            {supervisorPreferences.enabled && supervisorOptions.map(([key, label]) => (
              <label key={key} className="flex min-h-[44px] items-center justify-between gap-2 text-sm">
                {uiTranslate(`settings.supervisor.${key}`, undefined, label)}
                <input type="checkbox" className="size-5 accent-sky-700" checked={supervisorPreferences[key]}
                  onChange={(event) => setSupervisorPreference(key, event.target.checked)} />
              </label>
            ))}
          </fieldset>
        </details>
        {/* Progress quick overview */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">
            <span className="text-[11px] text-[#92400E] block">{uiTranslate("screens.letterHuntGame.text004")}</span>
            <span className="text-lg font-bold text-[#D97706] tabular-nums inline-flex items-center gap-1">
              <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706]" />
              {progress.stars}
            </span>
          </div>
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
            <span className="text-[11px] text-[#64748B] block">{uiTranslate("screens.settingsPanel.text003")}</span>
            <span className="text-lg font-bold text-[#0F172A] tabular-nums">
              {progress.masteredLetterIds.length}/{activeAlphabetCount}
            </span>
          </div>
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
            <span className="text-[11px] text-[#64748B] block">{uiTranslate("screens.treasureChestView.text021")}</span>
            <span className="text-lg font-bold text-[#0F172A] tabular-nums inline-flex items-center gap-1">
              <Award className="w-4 h-4 text-[#0284C7]" />
              {progress.unlockedStickerIds.length}/{TREASURE_STICKERS.length}
            </span>
          </div>
        </div>

        {unsavedProgress && (
          <div role="status" className="my-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{uiTranslate("screens.settingsPanel.text004")}<button type="button" className="ml-2 min-h-[44px] font-semibold underline" onClick={retryProgressSave}>{uiTranslate("actions.retry")}</button>
          </div>
        )}
        <p className="text-xs font-medium text-[#64748B]">{uiTranslate("screens.settingsPanel.text005") + " "}<strong className="text-[#0F172A]">{uiLegacy(rank.title)}</strong>{" " + uiTranslate("screens.settingsPanel.text006", { p0: progress.gamesPlayed })}</p>

        {/* Progression Overview & Thematic Learning Paths */}
        {(onOpenProgression || (hasLearningPaths && onOpenLearningPaths)) && (
          <div className="grid grid-cols-1 gap-2">
            {onOpenProgression && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProgression();
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[#BAE6FD] bg-[#E0F2FE]/65 hover:bg-[#E0F2FE] text-[#0369A1] text-xs sm:text-sm font-bold flex items-center justify-between gap-2 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 shrink-0" />
                  <span>{uiTranslate("screens.settingsPanel.text007")}</span>
                </span>
                <span className="text-xs font-semibold">{uiTranslate("actions.open")}</span>
              </button>
            )}

            {hasLearningPaths && onOpenLearningPaths && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLearningPaths();
                }}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs sm:text-sm font-bold flex items-center justify-between gap-2 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span>{uiTranslate("screens.miniGamesHub.text001")}</span>
                </span>
                <span className="text-xs font-semibold text-[#0284C7]">{uiTranslate("actions.open")}</span>
              </button>
            )}
          </div>
        )}

        {/* Global School Level Selector (registry-driven, 1P..8P) */}
        <section
          aria-label={uiTranslate("screens.settingsPanel.text008")}
          className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <GraduationCap className="w-4 h-4 text-[#0284C7] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F172A]">{uiTranslate("screens.settingsPanel.text008")}</h3>
            </div>
            <span className="text-xs font-bold text-[#0369A1] bg-[#E0F2FE] border border-[#BAE6FD] px-2 py-0.5 rounded-lg whitespace-nowrap">
              {activeCurriculum.metadata.code} · {uiLegacy(activeCurriculum.metadata.labelFr)}
            </span>
          </div>

          {usedLevelFallback && storedSchoolLevelId !== schoolLevelId && (
            <p className="text-[11px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-2.5 py-1.5">{uiTranslate("screens.settingsPanel.text009", { p0: storedSchoolLevelId, p1: schoolLevelId })}</p>
          )}

          <div
            role="group"
            aria-label={uiTranslate("screens.settingsPanel.text018")}
            className="grid grid-cols-4 gap-1.5"
          >
            {schoolLevelOptions.map((option) => {
              const isActive = option.levelId === schoolLevelId;
              const isSelectable = option.selectable;
              const statusLabel = isActive
                ? 'Actif'
                : isSelectable
                ? 'Disponible'
                : option.status === 'disabled' || option.status === 'invalid'
                ? 'Indisponible'
                : 'À venir';

              return (
                <button
                  key={option.levelId}
                  type="button"
                  disabled={!isSelectable}
                  aria-pressed={isActive}
                  aria-label={`${uiLegacy(option.labelFr)} — ${uiLegacy(statusLabel)}`}
                  onClick={async () => {
                    if (!isSelectable || isActive) return;
                    const switched = await setSchoolLevelId(option.levelId);
                    if (switched) {
                      onSchoolLevelChanged?.();
                    }
                  }}
                  className={`min-h-[46px] px-1.5 py-1.5 rounded-xl border text-center flex flex-col items-center justify-center transition-colors ${
                    isActive
                      ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1] font-bold shadow-xs'
                      : isSelectable
                      ? 'bg-white border-[#CBD5E1] hover:border-[#0284C7] hover:bg-[#F0F9FF] text-[#0F172A] font-bold active:scale-[0.98]'
                      : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
                  }`}
                >
                  <span className="text-xs font-extrabold leading-tight">{option.code}</span>
                  <span className="text-[10px] font-semibold leading-tight mt-0.5 truncate max-w-full">
                    {uiLegacy(statusLabel)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Sound Toggle */}
        <button
          type="button"
          onClick={() => {
            const next = !progress.soundEnabled;
            toggleSound();
            if (next) {
              playSoundEffect('success', true);
            } else {
              stopSpeech();
            }
          }}
          className={`w-full min-h-[54px] px-4 py-3 rounded-2xl border-2 flex items-center justify-between gap-3 font-bold text-sm transition-colors ${
            progress.soundEnabled
              ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1]'
              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155]'
          }`}
        >
          <span className="inline-flex items-center gap-2.5">
            {progress.soundEnabled ? (
              <Volume2 className="w-5 h-5 shrink-0" />
            ) : (
              <VolumeX className="w-5 h-5 shrink-0" />
            )}
            <span>{progress.soundEnabled ? uiTranslate("screens.settingsPanel.text019") : uiTranslate("screens.settingsPanel.text020")}</span>
          </span>
          <span className="text-xs px-2.5 py-1 rounded-lg bg-white/80">
            {progress.soundEnabled ? uiTranslate("screens.settingsPanel.text021") : uiTranslate("screens.settingsPanel.text022")}
          </span>
        </button>

        {/* Offline Audio Pack */}
        <OfflineAudioPackControl variant="banner" hasAnnualProgram={Boolean(activeCurriculum.annualPlan)} />

        {/* Install PWA */}
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#0F172A]">{uiTranslate("screens.settingsPanel.text010")}</h3>
            <p className="text-xs text-[#64748B]">{uiTranslate("screens.settingsPanel.text011", { p0: applicationConfig.name })}</p>
          </div>
          <PWAInstallButton variant="primary" />
        </div>

        {/* Protected Progress Reset & Exit App */}
        <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
          {!confirmReset ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[46px] px-4 py-2 rounded-xl border border-[#E2E8F0] hover:bg-[#FEF2F2] hover:border-[#FCA5A5] text-xs font-semibold text-[#64748B] hover:text-[#B91C1C] inline-flex items-center gap-2 transition-colors"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>{uiTranslate("screens.settingsPanel.text012")}</span>
              </button>

              {onRequestExit && (
                <button
                  type="button"
                  onClick={onRequestExit}
                  className="min-h-[46px] px-4 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-bold text-[#DC2626] inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <Power className="w-4 h-4 shrink-0" />
                  <span>{uiTranslate("screens.settingsPanel.text013")}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#991B1B]">{uiTranslate("screens.settingsPanel.text014")}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetProgress();
                    setConfirmReset(false);
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold"
                >{uiTranslate("screens.settingsPanel.text015")}</button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-[#334155] text-xs font-bold"
                >{uiTranslate("actions.cancel")}</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </SlidingPanel>
  );
};
