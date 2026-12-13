import { useModalFocus } from './ui/useModalFocus';
import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useCurriculum } from '../curriculum/CurriculumContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'subtle';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'primary' }) => {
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
        <span>{isInstallable ? 'Installer sur Android' : 'Installer l’application'}</span>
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
                {isIOS ? 'Installer sur iPhone / iPad' : 'Installer sur mobile Android'}
              </h3>
              <button
                onClick={() => setShowGuideModal(false)}
                aria-label="Fermer"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-[#EEF2F6]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#475569] leading-relaxed mb-6">
                <li>1. Ouvrez le jeu dans <strong>Safari</strong>.</li>
                <li>2. Appuyez sur le bouton <strong>Partager</strong> en bas de l’écran.</li>
                <li>3. Choisissez <strong>Sur l’écran d’accueil</strong> puis validez.</li>
              </ol>
            ) : isAndroid ? (
              <ol className="space-y-2.5 text-sm text-[#475569] leading-relaxed mb-6">
                <li>1. Ouvrez ce lien directement dans <strong>Google Chrome</strong> sur votre téléphone Android.</li>
                <li>2. Appuyez sur le menu <strong>⋮</strong> en haut à droite de Chrome.</li>
                <li>3. Touchez <strong>Installer l’application</strong> ou <strong>Ajouter à l’écran d’accueil</strong>.</li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[#475569] leading-relaxed mb-6">
                <li>1. Ouvrez ce lien dans <strong>Chrome</strong> sur votre smartphone Android (ou votre ordinateur).</li>
                <li>2. Appuyez sur l’icône d’installation dans la barre d’adresse ou sur le menu <strong>⋮ → Installer l’application</strong>.</li>
                <li>3. L’icône <strong>{applicationConfig.name}</strong> apparaîtra sur votre écran d’accueil et fonctionnera même hors ligne.</li>
              </ol>
            )}

            <button
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold transition-colors"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
