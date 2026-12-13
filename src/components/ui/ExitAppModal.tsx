import { useUiLocale } from '../../curriculum/UiLocaleContext';
import { useModalFocus } from './useModalFocus';
import React from 'react';
import { LogOut, Play, Power, X } from 'lucide-react';
import { useCurriculum } from '../../curriculum/CurriculumContext';

interface ExitAppModalProps {
  mode: 'confirm' | 'closed' | null;
  isExiting?: boolean;
  saveFailed?: boolean;
  onCancel: () => void;
  onConfirmExit: () => void;
  onReopen: () => void;
}

export const ExitAppModal: React.FC<ExitAppModalProps> = ({
  mode,
  isExiting,
  saveFailed,
  onCancel,
  onConfirmExit,
  onReopen,
}) => {
  const { t: uiTranslate } = useUiLocale();
  const { applicationConfig } = useCurriculum();
  const modal = useModalFocus<HTMLDivElement>(mode, mode === 'closed' ? onReopen : onCancel);
  if (!mode) return null;

  if (mode === 'closed') {
    return (
      <div
        ref={modal}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="exit-closed-title"
        className="fixed inset-0 z-[100] bg-[#F7F9FC] flex flex-col items-center justify-center p-6 text-center"
      >
        <div className="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-3xl shadow-xl p-6 flex flex-col items-center gap-4">
          <img
            src="/alif-mba-icon-192.png"
            alt={applicationConfig.name}
            className="w-20 h-20 rounded-2xl shadow-md object-cover"
          />
          <div className="space-y-1.5">
            <h2
              id="exit-closed-title"
              className="font-display text-2xl font-bold text-[#0F172A]"
            >{uiTranslate("screens.exitAppModal.text001")}</h2>
            <p className="text-sm text-[#475569] leading-relaxed">{uiTranslate("screens.exitAppModal.text002")}</p>
          </div>
          <button
            type="button"
            onClick={onReopen}
            className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors active:scale-[0.98]"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>{uiTranslate("screens.exitAppModal.text003", { p0: applicationConfig.name })}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={modal}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-confirm-title"
      className="fixed inset-0 z-[90] bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-3xl shadow-2xl p-5 sm:p-6 flex flex-col items-center text-center gap-4 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCancel}
          aria-label={uiTranslate("actions.cancel")}
          className="absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-xl text-[#64748B] hover:bg-[#F1F5F9] flex items-center justify-center transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative">
          <img
            src="/alif-mba-icon-192.png"
            alt={applicationConfig.name}
            className="w-16 h-16 rounded-2xl shadow-sm object-cover"
          />
          <span className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[#FEF2F2] border-2 border-white text-[#DC2626] flex items-center justify-center shadow-sm">
            <Power className="w-3.5 h-3.5" />
          </span>
        </div>

        <div className="space-y-1">
          <h2
            id="exit-confirm-title"
            className="font-display text-xl font-bold text-[#0F172A]"
          >{uiTranslate("screens.exitAppModal.text004", { p0: applicationConfig.name })}</h2>
          {saveFailed && (
            <p role="alert" className="text-sm text-[#9F1239]">{uiTranslate("screens.exitAppModal.text005")}</p>
          )}
        </div>

        <div className="w-full flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-sm transition-colors active:scale-[0.98]"
          >{uiTranslate("screens.exitAppModal.text006")}</button>
          <button
            type="button"
            onClick={onConfirmExit}
            disabled={isExiting}
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-[#DC2626] font-bold text-sm inline-flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{saveFailed ? uiTranslate("screens.exitAppModal.text007") : uiTranslate("actions.close")}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
