import React, { useEffect, useState } from 'react';
import { CheckCircle2, Volume2 } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { getOfflineAudioStatus, OfflinePackStatus } from '../utils/offlineAudioCache';
import { playSoundEffect, playVoiceCue } from '../utils/soundEngine';

interface OfflineAudioPackControlProps {
  variant?: 'banner' | 'compact';
}

export const OfflineAudioPackControl: React.FC<OfflineAudioPackControlProps> = ({
  variant = 'banner',
}) => {
  const { progress } = useProgress();
  const [status, setStatus] = useState<OfflinePackStatus>({
    total: 0,
    cached: 0,
    ready: false,
    arabicVoice: null,
    frenchVoice: null,
  });

  useEffect(() => {
    void getOfflineAudioStatus().then(setStatus);
  }, []);

  const handleTestAudio = () => {
    playSoundEffect('success', progress.soundEnabled);
    playVoiceCue('enc_bravo_1', { enabled: progress.soundEnabled });
  };

  if (variant === 'compact') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[#059669] font-medium whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {status.ready ? `Voix hors ligne (${status.total})` : 'Voix intégrées'}
      </span>
    );
  }

  return (
    <section
      aria-label="Audio hors ligne intégré"
      className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 bg-[#ECFDF5] text-[#059669]">
          <CheckCircle2 className="w-5 h-5" />
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
              Mode audio hors ligne prêt à 100 %
            </h2>
            {status.total > 0 && (
              <span className="text-xs font-semibold text-[#059669] tabular-nums">
                {status.total} sons intégrés
              </span>
            )}
          </div>

          <p className="text-xs sm:text-sm text-[#475569]">
            Toutes les lettres, voyelles, mots arabes, consignes et effets sonores sont intégrés directement dans l’application pour fonctionner sans Internet.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleTestAudio}
          className="inline-flex items-center gap-2 px-4 min-h-[44px] py-2 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] border border-[#7DD3FC] text-xs sm:text-sm font-semibold text-[#0369A1] transition-colors whitespace-nowrap"
        >
          <Volume2 className="w-4 h-4" />
          Tester le son
        </button>
      </div>
    </section>
  );
};
