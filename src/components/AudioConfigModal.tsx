import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Database,
  HardDrive,
  Loader2,
  Radio,
  Shapes,
  ShieldCheck,
  Trash2,
  Volume2,
  WifiOff,
} from 'lucide-react';
import {
  AudioMode,
  checkLiveAvailability,
  getEffectiveAudioMode,
  getHomeAudioLabel,
  setAudioMode,
  useAudioConfig,
} from '../utils/audioModeConfig';
import { clearLiveWordCache } from '../utils/alifWordBank';
import {
  clearDynamicCache,
  DynamicCacheStats,
  getDynamicCacheStats,
  subscribeDynamicCache,
} from '../utils/dynamicCacheService';
import { SlidingPanel } from './ui/SlidingPanel';

interface AudioConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const EMPTY_STATS: DynamicCacheStats = {
  wordCount: 0,
  svgCount: 0,
  audioCount: 0,
  totalBytes: 0,
  maxTotalBytes: 12 * 1024 * 1024,
  persistentBackend: 'indexeddb',
};

function formatByteSize(bytes: number): string {
  if (bytes <= 0) return '0 Ko';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export const AudioConfigModal: React.FC<AudioConfigModalProps> = ({ isOpen, onClose }) => {
  const audioConfig = useAudioConfig();
  const [cacheStats, setCacheStats] = useState<DynamicCacheStats>(EMPTY_STATS);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearFeedback, setClearFeedback] = useState<string | null>(null);

  const refreshStats = useCallback(() => {
    void getDynamicCacheStats()
      .then((stats) => setCacheStats(stats))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setConfirmingClear(false);
      setClearFeedback(null);
      return;
    }
    refreshStats();
    const unsub = subscribeDynamicCache(refreshStats);
    if (audioConfig.mode === 'gemini-live') {
      void checkLiveAvailability();
    }
    return () => {
      unsub();
    };
  }, [isOpen, audioConfig.mode, refreshStats]);

  const handleSelectMode = (nextMode: AudioMode) => {
    setAudioMode(nextMode);
    refreshStats();
  };

  const handleConfirmClearCache = async () => {
    setIsClearing(true);
    setClearFeedback(null);
    try {
      clearLiveWordCache();
      await clearDynamicCache({ clearServerCache: true });
      const fresh = await getDynamicCacheStats();
      setCacheStats(fresh);
      setConfirmingClear(false);
      setClearFeedback(
        'Cache dynamique vidé. Les ressources statiques, votre progression et vos réglages ont été conservés.'
      );
    } finally {
      setIsClearing(false);
    }
  };

  const effectiveMode = getEffectiveAudioMode(audioConfig);
  const effectiveHomeLabel = getHomeAudioLabel(audioConfig);
  const requestedModeLabel =
    audioConfig.mode === 'gemini-live' ? 'Gemini Live — Kore' : 'MP3 — Hors connexion';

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
    if (effectiveMode === 'online-live') {
      return {
        label: 'Live disponible',
        tone: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]',
        icon: <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />,
        detail:
          'Priorité automatique : ressources statiques → cache dynamique local → génération à la volée uniquement si manquante.',
      };
    }
    const recoverySuffix = audioConfig.recoveryCondition
      ? ` ${audioConfig.recoveryCondition}.`
      : '';
    return {
      label:
        audioConfig.operationalState === 'daily_quota_suspended'
          ? 'Quota journalier atteint — secours MP3'
          : 'Secours MP3 temporaire actif',
      tone: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
      icon: <WifiOff className="w-4 h-4 text-[#D97706] shrink-0" />,
      detail: audioConfig.lastFallbackReason
        ? `Votre choix en ligne est conservé. Repli local temporaire (${audioConfig.lastFallbackReason}).${recoverySuffix}`
        : `Votre choix en ligne est conservé. Repli temporaire vers les fichiers MP3 statiques.${recoverySuffix}`,
    };
  })();

  const hasDynamicItems =
    cacheStats.wordCount > 0 || cacheStats.svgCount > 0 || cacheStats.audioCount > 0;

  const panel = (
    <SlidingPanel
      isOpen={isOpen}
      onClose={onClose}
      title="Configuration audio"
      subtitle="Mode vocal et gestion du cache dynamique"
      placement="bottom-md-right"
      widthClass="md:w-[520px]"
    >
      <div className="space-y-4 pb-6">
        {/* Status summary distinguishing requested mode vs effective mode */}
        <div
          className={`rounded-2xl border p-3.5 flex items-start gap-3 ${statusBadge.tone}`}
          role="status"
          aria-live="polite"
        >
          <div className="mt-0.5">{statusBadge.icon}</div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs font-extrabold">{statusBadge.label}</p>
            <p className="text-[11px] leading-relaxed opacity-90">{statusBadge.detail}</p>
            <div className="pt-1.5 mt-1.5 border-t border-current/15 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              <span>
                Mode demandé : <strong>{requestedModeLabel}</strong>
              </span>
              <span>
                Mode effectif : <strong>{effectiveHomeLabel}</strong>
              </span>
            </div>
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
                Utilise exclusivement les ressources statiques embarquées (mots, illustrations SVG
                et MP3 Kore/Sana/Yvette). Autonome sans Internet et indépendant du cache dynamique.
              </p>
            </div>
          </button>

          {/* Option 2: Gemini Live Kore (online) */}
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
                  Gemini Live — Kore (en ligne)
                </span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Permet de découvrir de nouveaux mots arabes dans toutes les activités compatibles.
                Réutilise d’abord les ressources statiques et le cache local, puis génère uniquement
                les SVG ou audios manquants (voix <strong>Kore</strong>).
              </p>
            </div>
          </button>
        </fieldset>

        {/* Dynamic Cache Management Section (ALIF-DYNAMIC-03 §7) */}
        <section
          aria-labelledby="dynamic-cache-heading"
          className="rounded-2xl bg-white border border-[#E2E8F0] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#0284C7] shrink-0" />
              <h3 id="dynamic-cache-heading" className="text-xs font-extrabold text-[#0F172A]">
                Gestion du cache dynamique
              </h3>
            </div>
            <span className="text-[11px] font-bold text-[#64748B] tabular-nums">
              {formatByteSize(cacheStats.totalBytes)} / {formatByteSize(cacheStats.maxTotalBytes)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#64748B]">
                <BookOpen className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                <span>Mots</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold text-[#0F172A] tabular-nums">
                {cacheStats.wordCount}
              </p>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#64748B]">
                <Shapes className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                <span>SVG</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold text-[#0F172A] tabular-nums">
                {cacheStats.svgCount}
              </p>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#64748B]">
                <Volume2 className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                <span>Audios</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold text-[#0F172A] tabular-nums">
                {cacheStats.audioCount}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Stockage persistant séparé pour les contenus générés à la volée. Les ressources
            statiques (lettres, voyelles, 89 SVG, 254 MP3), la progression, les dessins de l’enfant
            et vos préférences ne sont jamais supprimés.
          </p>

          {clearFeedback && (
            <div
              role="status"
              className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 text-[11px] font-medium text-[#065F46]"
            >
              {clearFeedback}
            </div>
          )}

          {!confirmingClear ? (
            <button
              type="button"
              onClick={() => {
                setClearFeedback(null);
                setConfirmingClear(true);
              }}
              disabled={!hasDynamicItems || isClearing}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] disabled:opacity-45 disabled:bg-[#F8FAFC] disabled:border-[#E2E8F0] disabled:text-[#64748B] text-xs font-extrabold text-[#B91C1C] inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>Vider le cache dynamique</span>
            </button>
          ) : (
            <div
              role="alertdialog"
              aria-label="Confirmation de suppression du cache dynamique"
              className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 space-y-2.5"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                <p className="text-[11px] text-[#7F1D1D] leading-relaxed">
                  <strong>Confirmer la suppression ?</strong> Seuls les mots, SVG et audios générés
                  dynamiquement seront supprimés (les générations en cours seront annulées). Le
                  pack statique, les dessins de l’enfant, la progression et les préférences restent
                  intacts.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingClear(false)}
                  disabled={isClearing}
                  className="flex-1 min-h-[40px] rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#334155] transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmClearCache()}
                  disabled={isClearing}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  {isClearing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>Confirmer</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Scope & privacy reminder */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
            <ShieldCheck className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span>Sécurité et périmètre</span>
          </div>
          <ul className="text-[11px] text-[#475569] leading-relaxed space-y-1 list-disc pl-4">
            <li>Repli automatique vers les ressources statiques si Gemini est indisponible.</li>
            <li>Aucune clé API dans l’application ; aucun enregistrement vocal de l’enfant transmis.</li>
            <li>SVG dynamiques filtrés (aucun script, événement ou ressource externe autorisé).</li>
          </ul>
        </div>
      </div>
    </SlidingPanel>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(panel, document.body);
};
