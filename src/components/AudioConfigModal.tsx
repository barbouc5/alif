import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  HardDrive,
  Loader2,
  Radio,
  ShieldCheck,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  AudioMode,
  checkLiveAvailability,
  setAudioMode,
  useAudioConfig,
} from '../utils/audioModeConfig';
import { clearLiveWordCache, getLiveWordCacheStats } from '../utils/alifWordBank';
import { SlidingPanel } from './ui/SlidingPanel';

interface AudioConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AudioConfigModal: React.FC<AudioConfigModalProps> = ({ isOpen, onClose }) => {
  const audioConfig = useAudioConfig();
  const [cacheStats, setCacheStats] = useState(() => getLiveWordCacheStats());

  useEffect(() => {
    if (!isOpen) return;
    setCacheStats(getLiveWordCacheStats());
    if (audioConfig.mode === 'gemini-live') {
      void checkLiveAvailability();
    }
  }, [isOpen, audioConfig.mode]);

  const handleSelectMode = (nextMode: AudioMode) => {
    setAudioMode(nextMode);
    setCacheStats(getLiveWordCacheStats());
  };

  const handleClearCache = () => {
    clearLiveWordCache();
    setCacheStats(getLiveWordCacheStats());
  };

  const statusBadge = (() => {
    if (audioConfig.mode === 'mp3') {
      return {
        label: 'Mode MP3 actif',
        tone: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]',
        icon: <HardDrive className="w-4 h-4 text-[#059669] shrink-0" />,
        detail: 'Fonctionnement 100 % hors connexion. Aucun appel Gemini effectué.',
      };
    }
    if (audioConfig.liveStatus === 'live_checking') {
      return {
        label: 'Vérification du service Live…',
        tone: 'bg-[#E0F2FE] border-[#BAE6FD] text-[#0369A1]',
        icon: <Loader2 className="w-4 h-4 text-[#0284C7] animate-spin shrink-0" />,
        detail: 'Contrôle de la disponibilité du serveur Gemini Live (voix Kore).',
      };
    }
    if (audioConfig.liveStatus === 'live_available') {
      return {
        label: 'Live disponible',
        tone: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]',
        icon: <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />,
        detail: 'Gemini Live (voix Kore) actif uniquement pour les mots dynamiques de la page Alif.',
      };
    }
    return {
      label: 'Secours MP3 actif',
      tone: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
      icon: <WifiOff className="w-4 h-4 text-[#D97706] shrink-0" />,
      detail:
        audioConfig.lastFallbackReason
          ? `Repli automatique vers les fichiers MP3 locaux (${audioConfig.lastFallbackReason}).`
          : 'Repli automatique vers les fichiers MP3 locaux tant que le service Live est indisponible.',
    };
  })();

  const cacheKb = Math.round(cacheStats.totalBytes / 1024);

  const panel = (
    <SlidingPanel
      isOpen={isOpen}
      onClose={onClose}
      title="Configuration audio"
      subtitle="Choix exclusif du mode vocal · Appliqué immédiatement"
      placement="bottom-md-right"
      widthClass="md:w-[500px]"
    >
      <div className="space-y-4 pb-6">
        {/* Status summary */}
        <div
          className={`rounded-2xl border p-3.5 flex items-start gap-3 ${statusBadge.tone}`}
          role="status"
          aria-live="polite"
        >
          <div className="mt-0.5">{statusBadge.icon}</div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold">{statusBadge.label}</p>
            <p className="text-[11px] leading-relaxed mt-0.5 opacity-90">{statusBadge.detail}</p>
          </div>
        </div>

        {/* Exclusive mode selector */}
        <fieldset className="space-y-2.5">
          <legend className="text-xs font-bold text-[#64748B] mb-1">
            Mode audio (choix exclusif)
          </legend>

          {/* Option 1: MP3 offline (default) */}
          <button
            type="button"
            role="radio"
            aria-checked={audioConfig.mode === 'mp3'}
            onClick={() => handleSelectMode('mp3')}
            className={`w-full text-left rounded-2xl border-2 p-4 transition-colors flex items-start gap-3 ${
              audioConfig.mode === 'mp3'
                ? 'border-[#0284C7] bg-[#F0F9FF]'
                : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
            }`}
          >
            <span
              className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                audioConfig.mode === 'mp3' ? 'border-[#0284C7]' : 'border-[#CBD5E1]'
              }`}
              aria-hidden="true"
            >
              {audioConfig.mode === 'mp3' && (
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
              )}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <HardDrive className="w-4 h-4 text-[#0369A1] shrink-0" />
                <span className="text-sm font-extrabold text-[#0F172A]">
                  MP3 — Hors connexion
                </span>
                <span className="text-[11px] font-bold text-[#059669]">Par défaut</span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Utilise uniquement les fichiers MP3 intégrés dans l’application. Fonctionne sans
                Internet, avec zéro appel réseau et une latence minimale sur tablette.
              </p>
            </div>
          </button>

          {/* Option 2: Gemini Live Kore (experimental) */}
          <button
            type="button"
            role="radio"
            aria-checked={audioConfig.mode === 'gemini-live'}
            onClick={() => handleSelectMode('gemini-live')}
            className={`w-full text-left rounded-2xl border-2 p-4 transition-colors flex items-start gap-3 ${
              audioConfig.mode === 'gemini-live'
                ? 'border-[#0284C7] bg-[#F0F9FF]'
                : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
            }`}
          >
            <span
              className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                audioConfig.mode === 'gemini-live' ? 'border-[#0284C7]' : 'border-[#CBD5E1]'
              }`}
              aria-hidden="true"
            >
              {audioConfig.mode === 'gemini-live' && (
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
              )}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Radio className="w-4 h-4 text-[#B45309] shrink-0" />
                <span className="text-sm font-extrabold text-[#0F172A]">
                  Gemini Live — Kore (expérimental)
                </span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Active uniquement dans la page <strong>Alif</strong> pour diversifier les mots
                arabes proposés et les prononcer avec la voix <strong>Kore</strong> (Internet
                requis). Les lettres, les voyelles et toutes les autres activités restent en MP3.
              </p>
            </div>
          </button>
        </fieldset>

        {/* Scope & privacy reminder */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
            <ShieldCheck className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span>Sécurité et périmètre</span>
          </div>
          <ul className="text-[11px] text-[#475569] leading-relaxed space-y-1 list-disc pl-4">
            <li>Repli automatique vers les MP3 locaux si le réseau ou le service Live échoue.</li>
            <li>Aucune clé API stockée dans l’application ; aucun enregistrement vocal de l’enfant envoyé.</li>
            <li>Le retour en mode MP3 ferme immédiatement toute session Live active.</li>
          </ul>
        </div>

        {/* Bounded local Live cache control */}
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F172A]">Cache mémoire Live (session)</p>
            <p className="text-[11px] text-[#64748B] tabular-nums">
              {cacheStats.count} / {cacheStats.maxCount} mots en cache
              {cacheKb > 0 ? ` · ${cacheKb} Ko` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClearCache}
            disabled={cacheStats.count === 0}
            className="min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9] disabled:opacity-40 text-xs font-bold text-[#334155] inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Vider</span>
          </button>
        </div>
      </div>
    </SlidingPanel>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(panel, document.body);
};
