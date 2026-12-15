import { useUiLocale } from '../curriculum/UiLocaleContext';
import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Sliders, Volume2 } from 'lucide-react';
import {
  AUDIO_ERROR_EVENT,
  AudioPackStatus,
  AudioPlaybackError,
  getAudioPackStatus,
  speakArabicText,
  playAudioFileUrl,
} from '../utils/soundEngine';
import {
  getEffectiveAudioMode,
  getHomeAudioLabel,
  useAudioConfig,
} from '../utils/audioModeConfig';
import { AudioConfigModal } from './AudioConfigModal';

interface OfflineAudioPackControlProps {
  variant?: 'banner' | 'compact';
  hasAnnualProgram?: boolean;
}

export const OfflineAudioPackControl: React.FC<OfflineAudioPackControlProps> = ({
  variant = 'banner',
  hasAnnualProgram = false,
}) => {
  const { t: uiTranslate, audio, legacy } = useUiLocale();
  const encouragementAudio = audio('enc_bravo_1');
  const audioConfig = useAudioConfig();
  const [status, setStatus] = useState<AudioPackStatus>({
    ready: false,
    loading: true,
    manifest: null,
    error: null,
  });
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [isConfigOpen, setIsConfigOpen] = useState(false);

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

  const effectiveMode = getEffectiveAudioMode(audioConfig);
  const effectiveLabel = getHomeAudioLabel(audioConfig);
  const activeModeLabel =
    audioConfig.mode === 'gemini-live'
      ? effectiveMode === 'online-live'
        ? 'Gemini Live — Kore (Voix en ligne)'
        : 'Gemini Live (secours MP3 · Voix hors ligne)'
      : 'MP3 — Hors connexion (Voix hors ligne)';

  if (variant === 'compact') {
    if (status.loading) {
      return (
        <span className="inline-flex items-center gap-1.5 text-[#64748B] font-medium whitespace-nowrap">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284C7]" />{uiTranslate("screens.offlineAudioPackControl.text001")}</span>
      );
    }

    if (!status.ready) {
      return (
        <span className="inline-flex items-center gap-1.5 text-[#B91C1C] font-medium whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5" />{uiTranslate("screens.offlineAudioPackControl.text002")}</span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 text-[#059669] font-medium whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {effectiveLabel} ({totalCount})
      </span>
    );
  }

  return (
    <section
      aria-label={uiTranslate("screens.offlineAudioPackControl.text008")}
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
                ? uiTranslate("screens.offlineAudioPackControl.text009")
                : status.ready
                ? uiTranslate("screens.offlineAudioPackControl.text010")
                : uiTranslate("screens.offlineAudioPackControl.text011")}
            </h3>
            {status.ready && (
              <span className="text-xs font-semibold text-[#059669] tabular-nums">{uiTranslate("screens.offlineAudioPackControl.text003", { p0: totalCount })}{totalMb ? uiTranslate("screens.offlineAudioPackControl.text012", { p0: totalMb }) : ''}
              </span>
            )}
          </div>

          <p className="text-xs text-[#475569] leading-relaxed">{uiTranslate("screens.offlineAudioPackControl.text004") + " "}<strong className="text-[#0F172A]">{activeModeLabel}</strong>.
            {audioConfig.mode === 'mp3'
              ? uiTranslate(hasAnnualProgram ? 'screens.offlineAudioPackControl.annualProgram' : 'screens.offlineAudioPackControl.text013')
              : uiTranslate("screens.offlineAudioPackControl.text014")}
          </p>

          {playbackError && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {legacy(playbackError)}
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
              <span>{uiTranslate("screens.offlineAudioPackControl.text005")}</span>
            </button>
            {encouragementAudio ? <button
              type="button"
              onClick={() => {
                setPlaybackError(null);
                void playAudioFileUrl(encouragementAudio);
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#EEF2F6] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Volume2 className="w-4 h-4 text-[#0284C7] shrink-0" />
              <span>{uiTranslate("screens.offlineAudioPackControl.text006")}</span>
            </button> : <span className="text-xs text-slate-600">{uiTranslate('audio.enc_bravo_1')}</span>}
          </>
        )}
        <button
          type="button"
          onClick={() => setIsConfigOpen(true)}
          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
        >
          <Sliders className="w-4 h-4 shrink-0" />
          <span>{uiTranslate("screens.offlineAudioPackControl.text007")}</span>
        </button>
      </div>

      <AudioConfigModal isOpen={isConfigOpen} onClose={() => setIsConfigOpen(false)} />
    </section>
  );
};
