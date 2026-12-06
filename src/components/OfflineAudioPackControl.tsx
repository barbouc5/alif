import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CloudDownload, Loader2, Square, Volume2 } from 'lucide-react';
import {
  AUDIO_CACHE_UPDATED_EVENT,
  downloadOfflineAudioPack,
  getOfflineAudioStatus,
  OfflinePackProgress,
} from '../utils/offlineAudioCache';
import { useOnlineStatus } from './OfflineIndicator';

const APP_IMAGE_ASSETS = [
  '/src/assets/images/hero_arabic_mascot_1796453063479.jpg',
  '/src/assets/images/game_arabic_challenge_1796500468925.jpg',
  '/src/assets/images/game_letter_hunt_1796453062443.jpg',
  '/src/assets/images/game_word_builder_1796453063457.jpg',
  '/src/assets/images/game_calligraphy_trace_1796453063879.jpg',
  '/src/assets/images/reward_treasure_chest_1796453063653.jpg',
];

interface OfflineAudioPackControlProps {
  variant?: 'banner' | 'compact';
}

export const OfflineAudioPackControl: React.FC<OfflineAudioPackControlProps> = ({
  variant = 'banner',
}) => {
  const isOnline = useOnlineStatus();
  const [status, setStatus] = useState<OfflinePackProgress>({
    total: 0,
    cached: 0,
    failed: 0,
    inProgress: false,
  });
  const abortRef = useRef<AbortController | null>(null);

  const refreshStatus = () => {
    void getOfflineAudioStatus().then(({ total, cached }) => {
      setStatus((prev) =>
        prev.inProgress ? prev : { ...prev, total, cached }
      );
    });
  };

  useEffect(() => {
    refreshStatus();
    const onUpdated = () => refreshStatus();
    window.addEventListener(AUDIO_CACHE_UPDATED_EVENT, onUpdated);
    return () => {
      window.removeEventListener(AUDIO_CACHE_UPDATED_EVENT, onUpdated);
      abortRef.current?.abort();
    };
  }, []);

  const isComplete = status.total > 0 && status.cached >= status.total;
  const percent =
    status.total > 0 ? Math.min(100, Math.round((status.cached / status.total) * 100)) : 0;

  const handleStartDownload = async () => {
    if (!isOnline || status.inProgress) return;
    const controller = new AbortController();
    abortRef.current = controller;

    // Warm image cache via Service Worker runtimeCaching in parallel
    void Promise.allSettled(
      APP_IMAGE_ASSETS.map((url) => fetch(url, { signal: controller.signal }))
    );

    await downloadOfflineAudioPack({
      signal: controller.signal,
      onProgress: (next) => setStatus(next),
    });

    abortRef.current = null;
  };

  const handleStopDownload = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus((prev) => ({ ...prev, inProgress: false }));
  };

  if (variant === 'compact') {
    if (isComplete) {
      return (
        <span className="inline-flex items-center gap-1.5 text-[#059669] font-medium whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Voix prêtes hors ligne
        </span>
      );
    }

    if (status.inProgress) {
      return (
        <button
          onClick={handleStopDownload}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] font-medium transition-colors whitespace-nowrap"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284C7]" />
          Cache audio {status.cached}/{status.total}
        </button>
      );
    }

    return (
      <button
        onClick={handleStartDownload}
        disabled={!isOnline}
        className="inline-flex items-center gap-1.5 px-3 min-h-[40px] py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] hover:bg-[#EEF2F6] disabled:opacity-50 text-[#334155] font-medium transition-colors whitespace-nowrap"
      >
        <CloudDownload className="w-3.5 h-3.5 text-[#0284C7]" />
        Voix hors ligne ({status.cached}/{status.total || '...'})
      </button>
    );
  }

  return (
    <section
      aria-label="Cache audio hors ligne"
      className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4"
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 ${
            isComplete
              ? 'bg-[#ECFDF5] text-[#059669]'
              : 'bg-[#E0F2FE] text-[#0284C7]'
          }`}
        >
          {isComplete ? (
            <CheckCircle2 className="w-5 h-5" />
          ) : (
            <Volume2 className="w-5 h-5" />
          )}
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm sm:text-base font-bold text-[#0F172A]">
              {isComplete
                ? 'Mode hors ligne prêt à 100 %'
                : 'Préparer les voix arabes sans connexion'}
            </h2>
            <span className="text-xs font-semibold text-[#0284C7] tabular-nums">
              {status.cached} / {status.total || '—'} audios enregistrés
            </span>
          </div>

          <p className="text-xs sm:text-sm text-[#475569]">
            {isComplete
              ? 'Toutes les lettres, voyelles et mots arabes sont enregistrés sur cet appareil pour jouer partout sans internet.'
              : status.inProgress
              ? 'Enregistrement des prononciations arabes dans le stockage local de votre appareil...'
              : 'Enregistre une seule fois toutes les voix arabes (lettres, voyelles et mots) pour jouer en voiture ou sans Wi-Fi.'}
          </p>

          {(status.inProgress || (status.cached > 0 && !isComplete)) && (
            <div className="pt-1.5 max-w-md">
              <div className="w-full h-2 bg-[#E2E8F0] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#0284C7] transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${percent / 100})` }}
                />
              </div>
            </div>
          )}

          {status.rateLimited && !status.inProgress && !isComplete && (
            <p className="text-xs text-[#D97706]">
              Limite temporaire du service vocal atteinte. Réessaie dans 1 minute pour continuer le téléchargement.
            </p>
          )}

          {!status.rateLimited && status.failed > 0 && !status.inProgress && !isComplete && (
            <p className="text-xs text-[#D97706]">
              {status.failed} audio(s) n’ont pas pu être récupérés — réessaie avec une connexion stable.
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isComplete ? (
          <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs sm:text-sm font-semibold text-[#065F46] whitespace-nowrap">
            <CheckCircle2 className="w-4 h-4 text-[#059669]" />
            Enregistré hors ligne
          </span>
        ) : status.inProgress ? (
          <button
            onClick={handleStopDownload}
            className="inline-flex items-center gap-2 px-4 sm:px-5 min-h-[44px] py-2.5 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Square className="w-4 h-4 fill-current text-[#475569]" />
            Arrêter ({percent}%)
          </button>
        ) : (
          <button
            onClick={handleStartDownload}
            disabled={!isOnline}
            className="inline-flex items-center gap-2 px-4 sm:px-5 min-h-[44px] py-2.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <CloudDownload className="w-4 h-4" />
            {status.cached > 0
              ? 'Compléter le cache hors ligne'
              : 'Télécharger les voix hors ligne'}
          </button>
        )}
      </div>
    </section>
  );
};
