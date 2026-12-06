import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FlaskConical, Loader2, Volume2 } from 'lucide-react';
import {
  AUDIO_ERROR_EVENT,
  AudioPackStatus,
  AudioPlaybackError,
  getAudioPackStatus,
  speakArabicText,
  speakFrenchAudio,
} from '../utils/soundEngine';
import { AudioQualityComparisonModal } from './AudioQualityComparisonModal';

interface OfflineAudioPackControlProps {
  variant?: 'banner' | 'compact';
}

export const OfflineAudioPackControl: React.FC<OfflineAudioPackControlProps> = ({
  variant = 'banner',
}) => {
  const [status, setStatus] = useState<AudioPackStatus>({
    ready: false,
    loading: true,
    manifest: null,
    error: null,
  });
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [isPocModalOpen, setIsPocModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void getAudioPackStatus().then((res) => {
      if (active) setStatus(res);
    });

    const onAudioError = (ev: Event) => {
      const detail = (ev as CustomEvent<AudioPlaybackError>).detail;
      if (detail?.message) {
        setPlaybackError(detail.message);
      }
    };

    window.addEventListener(AUDIO_ERROR_EVENT, onAudioError);
    return () => {
      active = false;
      window.removeEventListener(AUDIO_ERROR_EVENT, onAudioError);
    };
  }, []);

  const totalCount = status.manifest?.stats?.total ?? 0;
  const totalMb = status.manifest?.stats?.totalBytes
    ? (status.manifest.stats.totalBytes / 1024 / 1024).toFixed(2)
    : null;

  if (variant === 'compact') {
    if (status.loading) {
      return (
        <span className="inline-flex items-center gap-1.5 text-[#64748B] font-medium whitespace-nowrap">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284C7]" />
          Vérification audio...
        </span>
      );
    }

    if (!status.ready) {
      return (
        <span className="inline-flex items-center gap-1.5 text-[#B91C1C] font-medium whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5" />
          Pack audio incomplet
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 text-[#059669] font-medium whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Voix intégrées ({totalCount})
      </span>
    );
  }

  return (
    <section
      aria-label="Pack audio autonome hors ligne"
      className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col gap-3"
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            status.error
              ? 'bg-[#FEF2F2] text-[#DC2626]'
              : status.ready
              ? 'bg-[#ECFDF5] text-[#059669]'
              : 'bg-[#E0F2FE] text-[#0284C7]'
          }`}
        >
          {status.loading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : status.error ? (
            <AlertTriangle className="w-5 h-5" />
          ) : (
            <CheckCircle2 className="w-5 h-5" />
          )}
        </div>

        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-[#0F172A]">
              {status.loading
                ? 'Vérification des voix hors ligne...'
                : status.ready
                ? 'Voix autonomes 100 % hors ligne'
                : 'Pack audio hors ligne indisponible'}
            </h3>
            {status.ready && (
              <span className="text-xs font-semibold text-[#059669] tabular-nums">
                {totalCount} fichiers MP3{totalMb ? ` · ${totalMb} Mo` : ''}
              </span>
            )}
          </div>

          <p className="text-xs text-[#475569] leading-relaxed">
            {status.ready
              ? 'Toutes les lettres, voyelles, mots arabes et consignes en français sont intégrés directement dans l’application, sans Internet.'
              : status.error || 'Les fichiers audio intégrés n’ont pas pu être vérifiés.'}
          </p>

          {playbackError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {playbackError}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {status.ready && (
          <>
            <button
              type="button"
              onClick={() => {
                setPlaybackError(null);
                speakArabicText('أَلِف', { style: 'letter', enabled: true });
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#0369A1] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              <span>Tester Arabe</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaybackError(null);
                speakFrenchAudio('enc_bravo_1', { enabled: true });
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Volume2 className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span>Tester Français</span>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setIsPocModalOpen(true)}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
        >
          <FlaskConical className="w-4 h-4 shrink-0" />
          <span>Comparer les voix (POC)</span>
        </button>
      </div>

      <AudioQualityComparisonModal
        isOpen={isPocModalOpen}
        onClose={() => setIsPocModalOpen(false)}
      />
    </section>
  );
};
