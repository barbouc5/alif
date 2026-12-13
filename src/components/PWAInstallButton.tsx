import { useUiLocale } from '../curriculum/UiLocaleContext';
import { useModalFocus } from './ui/useModalFocus';
import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'subtle';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'primary' }) => {
  const { t: uiTranslate } = useUiLocale();
  const { applicationConfig } = useCurriculum();
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  const modal = useModalFocus<HTMLDivElement>(showGuideModal && !isInstalled, () => setShowGuideModal(false));
  if (isInstalled) {
    return null;
  }

  const buttonClasses =
    variant === 'primary'
      ? 'inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] font-semibold transition-colors whitespace-nowrap'
      : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-semibold transition-colors whitespace-nowrap';

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  // Show native one-tap install when available, or guided install on Android / iOS / desktop
  return (
    <>
      <button onClick={handleClick} className={buttonClasses}>
        {isInstallable ? (
          <Download className={variant === 'primary' ? 'w-5 h-5 text-[#D97706]' : 'w-3.5 h-3.5 text-[#0284C7]'} />
        ) : (
          <Smartphone className={variant === 'primary' ? 'w-5 h-5 text-[#D97706]' : 'w-3.5 h-3.5 text-[#0284C7]'} />
        )}
        <span>{isInstallable ? uiTranslate("screens.pWAInstallButton.text026") : uiTranslate("screens.pWAInstallButton.text016")}</span>
      </button>

      {showGuideModal && (
        <div
          ref={modal}
      tabIndex={-1}
      role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4"
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 mb-3">
              <h3 id="pwa-install-title" className="text-lg font-bold text-[#0F172A]">
                {isIOS ? uiTranslate("screens.pWAInstallButton.text027") : uiTranslate("screens.pWAInstallButton.text028")}
              </h3>
              <button
                onClick={() => setShowGuideModal(false)}
                aria-label={uiTranslate("actions.close")}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#EEF2F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#475569] leading-relaxed mb-6">
                <li>{uiTranslate("screens.pWAInstallButton.text001") + " "}<strong>{uiTranslate("screens.pWAInstallButton.text002")}</strong>.</li>
                <li>{uiTranslate("screens.pWAInstallButton.text003") + " "}<strong>{uiTranslate("screens.pWAInstallButton.text005")}</strong>{" " + uiTranslate("screens.pWAInstallButton.text004")}</li>
                <li>{uiTranslate("screens.pWAInstallButton.text006") + " "}<strong>{uiTranslate("screens.pWAInstallButton.text008")}</strong>{" " + uiTranslate("screens.pWAInstallButton.text007")}</li>
              </ol>
            ) : isAndroid ? (
              <ol className="space-y-2.5 text-sm text-[#475569] leading-relaxed mb-6">
                <li>{uiTranslate("screens.pWAInstallButton.text009") + " "}<strong>{uiTranslate("screens.pWAInstallButton.text011")}</strong>{" " + uiTranslate("screens.pWAInstallButton.text010")}</li>
                <li>{uiTranslate("screens.pWAInstallButton.text012") + " "}<strong>⋮</strong>{" " + uiTranslate("screens.pWAInstallButton.text013")}</li>
                <li>{uiTranslate("screens.pWAInstallButton.text014") + " "}<strong>{uiTranslate("screens.pWAInstallButton.text016")}</strong>{" " + uiTranslate("screens.pWAInstallButton.text015") + " "}<strong>{uiTranslate("screens.pWAInstallButton.text017")}</strong>.</li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[#475569] leading-relaxed mb-6">
                <li>{uiTranslate("screens.pWAInstallButton.text018") + " "}<strong>{uiTranslate("screens.pWAInstallButton.text020")}</strong>{" " + uiTranslate("screens.pWAInstallButton.text019")}</li>
                <li>{uiTranslate("screens.pWAInstallButton.text021") + " "}<strong>{uiTranslate("screens.pWAInstallButton.text022")}</strong>.</li>
                <li>{uiTranslate("screens.pWAInstallButton.text023") + " "}<strong>{applicationConfig.name}</strong>{" " + uiTranslate("screens.pWAInstallButton.text024")}</li>
              </ol>
            )}

            <button
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors"
            >{uiTranslate("screens.pWAInstallButton.text025")}</button>
          </div>
        </div>
      )}
    </>
  );
};
