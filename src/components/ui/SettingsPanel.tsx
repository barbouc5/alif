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
    () => resolveCurriculumLearningPaths(activeCurriculum).length > 0,
    [activeCurriculum]
  );

  return (
    <SlidingPanel
      isOpen={isOpen}
      onClose={() => {
        setConfirmReset(false);
        onClose();
      }}
      title="Réglages & Espace Parents"
      subtitle="Son, voix hors ligne et installation"
      placement="bottom-md-right"
      widthClass="md:w-[440px]"
    >
      <div className="space-y-4">
        <details className="rounded-xl border border-slate-200 px-3">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-sm font-bold">Superviseur Alif</summary>
          <fieldset className="space-y-1 border-t border-slate-200 pb-2">
            <legend className="sr-only">Préférences du superviseur</legend>
            <label className="flex min-h-[44px] items-center justify-between gap-2 text-sm font-semibold">
              Activer le superviseur
              <input type="checkbox" className="size-5 accent-sky-700" checked={supervisorPreferences.enabled}
                onChange={(event) => setSupervisorPreference('enabled', event.target.checked)} />
            </label>
            {supervisorPreferences.enabled && supervisorOptions.map(([key, label]) => (
              <label key={key} className="flex min-h-[44px] items-center justify-between gap-2 text-sm">
                {label}
                <input type="checkbox" className="size-5 accent-sky-700" checked={supervisorPreferences[key]}
                  onChange={(event) => setSupervisorPreference(key, event.target.checked)} />
              </label>
            ))}
          </fieldset>
        </details>
        {/* Progress quick overview */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3">
            <span className="text-[11px] text-[#92400E] block">Étoiles</span>
            <span className="text-lg font-bold text-[#D97706] tabular-nums inline-flex items-center gap-1">
              <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706]" />
              {progress.stars}
            </span>
          </div>
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
            <span className="text-[11px] text-[#64748B] block">Lettres</span>
            <span className="text-lg font-bold text-[#0F172A] tabular-nums">
              {progress.masteredLetterIds.length}/{activeAlphabetCount}
            </span>
          </div>
          <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
            <span className="text-[11px] text-[#64748B] block">Trésors</span>
            <span className="text-lg font-bold text-[#0F172A] tabular-nums inline-flex items-center gap-1">
              <Award className="w-4 h-4 text-[#0284C7]" />
              {progress.unlockedStickerIds.length}/{TREASURE_STICKERS.length}
            </span>
          </div>
        </div>

        {unsavedProgress && (
          <div role="status" className="my-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            La progression de cette session n’est pas sauvegardée.
            <button type="button" className="ml-2 min-h-[44px] font-semibold underline" onClick={retryProgressSave}>
              Réessayer
            </button>
          </div>
        )}
        <p className="text-xs font-medium text-[#64748B]">
          Rang actuel : <strong className="text-[#0F172A]">{rank.title}</strong> · {progress.gamesPlayed} parties jouées
        </p>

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
                  <span>Suivi pédagogique & compétences</span>
                </span>
                <span className="text-xs font-semibold">Ouvrir</span>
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
                  <span>Parcours thématiques</span>
                </span>
                <span className="text-xs font-semibold text-[#0284C7]">Ouvrir</span>
              </button>
            )}
          </div>
        )}

        {/* Global School Level Selector (registry-driven, 1P..8P) */}
        <section
          aria-label="Niveau scolaire"
          className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <GraduationCap className="w-4 h-4 text-[#0284C7] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#0F172A]">Niveau scolaire</h3>
            </div>
            <span className="text-xs font-bold text-[#0369A1] bg-[#E0F2FE] border border-[#BAE6FD] px-2 py-0.5 rounded-lg whitespace-nowrap">
              {activeCurriculum.metadata.code} · {activeCurriculum.metadata.labelFr}
            </span>
          </div>

          {usedLevelFallback && storedSchoolLevelId !== schoolLevelId && (
            <p className="text-[11px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-2.5 py-1.5">
              Niveau mémorisé ({storedSchoolLevelId}) indisponible : programme {schoolLevelId} actif par défaut.
            </p>
          )}

          <div
            role="group"
            aria-label="Choisir le niveau scolaire"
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
                  aria-label={`${option.labelFr} — ${statusLabel}`}
                  onClick={() => {
                    if (!isSelectable || isActive) return;
                    const switched = setSchoolLevelId(option.levelId);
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
                    {statusLabel}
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
            <span>{progress.soundEnabled ? 'Son et voix activés' : 'Son coupé'}</span>
          </span>
          <span className="text-xs px-2.5 py-1 rounded-lg bg-white/80">
            {progress.soundEnabled ? 'ACTIF' : 'MUET'}
          </span>
        </button>

        {/* Offline Audio Pack */}
        <OfflineAudioPackControl variant="banner" />

        {/* Install PWA */}
        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#0F172A]">Application tablette</h3>
            <p className="text-xs text-[#64748B]">
              Installer {applicationConfig.name} sur l’écran d’accueil
            </p>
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
                <span>Réinitialiser la progression</span>
              </button>

              {onRequestExit && (
                <button
                  type="button"
                  onClick={onRequestExit}
                  className="min-h-[46px] px-4 py-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-bold text-[#DC2626] inline-flex items-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <Power className="w-4 h-4 shrink-0" />
                  <span>Fermer l’application</span>
                </button>
              )}
            </div>
          ) : (
            <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#991B1B]">
                Effacer étoiles, lettres et trésors ?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetProgress();
                    setConfirmReset(false);
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold"
                >
                  Oui, effacer
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white border border-[#CBD5E1] text-[#334155] text-xs font-bold"
                >
                  Annuler
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </SlidingPanel>
  );
};
