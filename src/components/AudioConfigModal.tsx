import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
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
import { AudioManifest } from '../utils/audioInventory';
import {
  AudioMode,
  checkLiveAvailability,
  setAudioMode,
  useAudioConfig,
} from '../utils/audioModeConfig';
import { clearLiveWordCache } from '../utils/alifWordBank';
import {
  BrowserStorageEstimate,
  clearDynamicCache,
  DEFAULT_DYNAMIC_CACHE_MAX_BYTES,
  DYNAMIC_CACHE_CAPACITY_PRESETS,
  DynamicCacheDetailedStats,
  estimateBrowserStorageCapacity,
  getDynamicCacheDetailedStats,
  setDynamicCacheMaxBytes,
  subscribeDynamicCache,
} from '../utils/dynamicCacheService';
import { useEnrichmentStatus } from '../utils/dynamicEnrichmentService';
import {
  FirebaseServiceDiagnostics,
  PerServiceHealthStatus,
  getFirebaseServiceDiagnostics,
  subscribeFirebaseDiagnostics,
} from '../utils/firebaseAiService';
import { loadAudioManifest } from '../utils/soundEngine';
import { getStaticResourceSummary } from '../utils/staticResourceService';
import { SlidingPanel } from './ui/SlidingPanel';

interface AudioConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const EMPTY_STATS: DynamicCacheDetailedStats = {
  wordCount: 0,
  svgCount: 0,
  audioCount: 0,
  completeWordCount: 0,
  partialWordCount: 0,
  eligibleWordCount: 0,
  usableWithoutAudioCount: 0,
  pendingVisualCount: 0,
  pendingAudioCount: 0,
  totalBytes: 0,
  maxTotalBytes: DEFAULT_DYNAMIC_CACHE_MAX_BYTES,
  persistentBackend: 'indexeddb',
  storagePersisted: null,
  limitReached: false,
  configuredLimitReached: false,
  physicalQuotaReached: false,
  limitReason: null,
};

function formatByteSize(bytes: number): string {
  if (bytes <= 0) return '0 Ko';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} Mo`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace(/\.?0+$/, '')} Go`;
}

function formatServiceStatus(status: PerServiceHealthStatus): {
  label: string;
  tone: string;
} {
  switch (status) {
    case 'available':
      return { label: 'Opérationnel', tone: 'text-[#047857] bg-[#ECFDF5] border-[#A7F3D0]' };
    case 'cooldown':
      return { label: 'Pause temporaire', tone: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]' };
    case 'daily-quota':
      return { label: 'Quota journalier atteint', tone: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]' };
    case 'auth-blocked':
      return { label: 'Refusé (App Check / clé)', tone: 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]' };
    case 'incompatible':
      return { label: 'Incompatible (désactivé)', tone: 'text-[#475569] bg-[#F1F5F9] border-[#CBD5E1]' };
    case 'unavailable':
      return { label: 'Indisponible', tone: 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]' };
    case 'unconfigured':
    default:
      return { label: 'Non configuré', tone: 'text-[#64748B] bg-[#F8FAFC] border-[#E2E8F0]' };
  }
}

export const AudioConfigModal: React.FC<AudioConfigModalProps> = ({ isOpen, onClose }) => {
  const audioConfig = useAudioConfig();
  const enrichmentStatus = useEnrichmentStatus();
  const [manifest, setManifest] = useState<AudioManifest | null>(null);
  const [cacheStats, setCacheStats] = useState<DynamicCacheDetailedStats>(EMPTY_STATS);
  const [browserStorage, setBrowserStorage] = useState<BrowserStorageEstimate>({
    supported: false,
    usageBytes: null,
    quotaBytes: null,
  });
  const [fbDiag, setFbDiag] = useState<FirebaseServiceDiagnostics>(() =>
    getFirebaseServiceDiagnostics()
  );
  const [confirmingClear, setConfirmingClear] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isUpdatingCapacity, setIsUpdatingCapacity] = useState(false);
  const [clearFeedback, setClearFeedback] = useState<string | null>(null);

  const refreshStats = useCallback(
    (activeManifest: AudioManifest | null, modeOverride?: AudioMode) => {
      void getDynamicCacheDetailedStats(activeManifest, modeOverride ?? audioConfig.mode)
        .then((stats) => setCacheStats(stats))
        .catch(() => {});
      void estimateBrowserStorageCapacity()
        .then((est) => setBrowserStorage(est))
        .catch(() => {});
      setFbDiag(getFirebaseServiceDiagnostics());
    },
    [audioConfig.mode]
  );

  useEffect(() => {
    if (!isOpen) {
      setConfirmingClear(false);
      setClearFeedback(null);
      return;
    }

    let cancelled = false;
    let latestManifest: AudioManifest | null = manifest;

    void loadAudioManifest()
      .then((loaded) => {
        if (cancelled) return;
        latestManifest = loaded;
        setManifest(loaded);
        refreshStats(loaded, audioConfig.mode);
      })
      .catch(() => {
        if (!cancelled) refreshStats(null, audioConfig.mode);
      });

    refreshStats(latestManifest, audioConfig.mode);
    const unsubCache = subscribeDynamicCache(() =>
      refreshStats(latestManifest, audioConfig.mode)
    );
    const unsubFb = subscribeFirebaseDiagnostics(() =>
      setFbDiag(getFirebaseServiceDiagnostics())
    );

    if (audioConfig.mode === 'gemini-live') {
      void checkLiveAvailability();
    }

    return () => {
      cancelled = true;
      unsubCache();
      unsubFb();
    };
  }, [isOpen, audioConfig.mode, refreshStats]);

  const handleSelectMode = (nextMode: AudioMode) => {
    setAudioMode(nextMode);
    refreshStats(manifest, nextMode);
  };

  const handleConfirmClearCache = async () => {
    setIsClearing(true);
    setClearFeedback(null);
    try {
      clearLiveWordCache();
      await clearDynamicCache({
        clearServerCache: true,
        reason: 'user-confirmed-settings-clear',
      });
      const fresh = await getDynamicCacheDetailedStats(manifest, audioConfig.mode);
      setCacheStats(fresh);
      setConfirmingClear(false);
      setClearFeedback(
        'Cache dynamique vidé. Les ressources statiques, votre progression et vos réglages ont été conservés.'
      );
    } finally {
      setIsClearing(false);
    }
  };

  const handleSelectCapacityPreset = async (nextBytes: number) => {
    setIsUpdatingCapacity(true);
    setClearFeedback(null);
    try {
      await setDynamicCacheMaxBytes(nextBytes);
      const fresh = await getDynamicCacheDetailedStats(manifest, audioConfig.mode);
      setCacheStats(fresh);
    } catch {
      setClearFeedback('Impossible de modifier la capacité du cache. Vous pouvez réessayer.');
    } finally {
      setIsUpdatingCapacity(false);
    }
  };

  const staticSummary = getStaticResourceSummary(manifest);
  const requestedModeLabel =
    audioConfig.mode === 'gemini-live' ? 'En ligne (enrichissement arrière-plan)' : 'Local (hors connexion)';
  const isDeviceOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;
  const isGeminiQuotaReached =
    fbDiag.services.geminiText.status === 'daily-quota' ||
    fbDiag.services.geminiTtsHttps.status === 'daily-quota' ||
    (enrichmentStatus.state === 'suspended' &&
      !cacheStats.limitReached &&
      /quota/i.test(enrichmentStatus.detail || ''));

  const statusBadge = (() => {
    if (audioConfig.mode === 'mp3') {
      return {
        label: 'Mode Local actif',
        tone: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]',
        icon: <HardDrive className="w-4 h-4 text-[#059669] shrink-0" />,
        detail:
          'Fonctionnement 100 % hors connexion sur le catalogue statique embarqué. Aucun appel Gemini effectué.',
      };
    }
    if (isDeviceOffline || enrichmentStatus.detail === 'Appareil hors connexion') {
      return {
        label: 'Mode Live sans connexion',
        tone: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
        icon: <WifiOff className="w-4 h-4 text-[#D97706] shrink-0" />,
        detail:
          'Appareil hors ligne : votre choix En ligne est conservé et l’app utilise le catalogue statique et le cache dynamique déjà enregistré.',
      };
    }
    if (cacheStats.physicalQuotaReached) {
      return {
        label: 'Capacité physique du navigateur insuffisante',
        tone: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]',
        icon: <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />,
        detail:
          'L’appareil ou le navigateur manque d’espace de stockage. Aucun contenu existant n’a été supprimé ; libérez de l’espace ou videz le cache.',
      };
    }
    if (cacheStats.configuredLimitReached) {
      return {
        label: 'Capacité maximale configurée atteinte',
        tone: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
        icon: <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />,
        detail: `Le plafond configuré (${formatByteSize(cacheStats.maxTotalBytes)}) est atteint. Aucun contenu existant n’a été supprimé ; augmentez la capacité ci-dessous ou videz le cache pour reprendre.`,
      };
    }
    if (isGeminiQuotaReached) {
      return {
        label: 'Quota Gemini atteint',
        tone: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
        icon: <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />,
        detail:
          enrichmentStatus.detail ||
          'Le quota gratuit Gemini est temporairement atteint. L’enrichissement reprendra automatiquement au renouvellement du quota.',
      };
    }
    if (enrichmentStatus.state === 'active') {
      return {
        label: 'Cache disponible · enrichissement actif',
        tone: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]',
        icon: <Loader2 className="w-4 h-4 text-[#059669] animate-spin shrink-0" />,
        detail:
          enrichmentStatus.detail ||
          'Cache dynamique prêt. Enrichissement silencieux de la lettre active en arrière-plan sans jamais bloquer l’enfant.',
      };
    }
    if (enrichmentStatus.state === 'waiting') {
      return {
        label: 'Cache disponible · prêt en arrière-plan',
        tone: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]',
        icon: <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />,
        detail:
          enrichmentStatus.detail ||
          'Affichage instantané depuis les catalogues statique et dynamique, avec enrichissement en arrière-plan pour la lettre active.',
      };
    }
    if (enrichmentStatus.state === 'suspended') {
      return {
        label: 'En ligne · enrichissement en pause',
        tone: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
        icon: <WifiOff className="w-4 h-4 text-[#D97706] shrink-0" />,
        detail:
          enrichmentStatus.detail ||
          'Votre choix En ligne est conservé. Les mots statiques et déjà en cache restent immédiatement disponibles.',
      };
    }
    return {
      label: 'En ligne · service Gemini indisponible',
      tone: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
      icon: <WifiOff className="w-4 h-4 text-[#D97706] shrink-0" />,
      detail:
        enrichmentStatus.detail ||
        'Votre choix En ligne est conservé. L’application continue avec les ressources statiques et le cache local.',
    };
  })();

  const usagePercent = Math.min(
    100,
    Math.round((cacheStats.totalBytes / Math.max(1, cacheStats.maxTotalBytes)) * 100)
  );

  const hasDynamicItems =
    cacheStats.wordCount > 0 || cacheStats.svgCount > 0 || cacheStats.audioCount > 0;

  const serviceRows: Array<{
    id: string;
    label: string;
    status: PerServiceHealthStatus;
    meta?: string;
  }> = [
    {
      id: 'appcheck',
      label: 'Firebase App Check',
      status: fbDiag.services.appCheck.status,
      meta: fbDiag.services.appCheck.reason || `mode ${fbDiag.appCheckMode}`,
    },
    {
      id: 'text',
      label: 'Gemini Texte (mots & SVG)',
      status: fbDiag.services.geminiText.status,
      meta: fbDiag.services.geminiText.model || fbDiag.services.geminiText.reason,
    },
    {
      id: 'tts',
      label: 'Gemini TTS HTTPS (voix Kore)',
      status: fbDiag.services.geminiTtsHttps.status,
      meta: fbDiag.services.geminiTtsHttps.reason || fbDiag.services.geminiTtsHttps.model,
    },
    {
      id: 'livews',
      label: 'Gemini Live WebSocket',
      status: fbDiag.services.geminiLiveWs.status,
      meta: fbDiag.services.geminiLiveWs.reason || fbDiag.services.geminiLiveWs.model,
    },
  ];

  const panel = (
    <SlidingPanel
      isOpen={isOpen}
      onClose={onClose}
      title="Configuration en ligne & cache"
      subtitle="Mode choisi, enrichissement arrière-plan et diagnostic"
      placement="bottom-md-right"
      widthClass="md:w-[540px]"
    >
      <div className="space-y-4 pb-6">
        {/* Status summary distinguishing persistent user preference vs background enrichment state */}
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
                Préférence : <strong>{requestedModeLabel}</strong>
              </span>
              <span>
                Enrichissement : <strong>{enrichmentStatus.label}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Exclusive mode selector */}
        <fieldset className="space-y-2.5">
          <legend className="text-xs font-bold text-[#64748B] mb-1">
            Mode de fonctionnement (choix persistant)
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
                  Local — Hors connexion
                </span>
                <span className="text-[11px] font-bold text-[#059669]">Par défaut</span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Utilise exclusivement les ressources statiques embarquées ({staticSummary.staticWords} mots,
                {' '}{staticSummary.staticSvgs} SVG, {staticSummary.staticAudioFiles} MP3). Aucun appel réseau.
              </p>
            </div>
          </button>

          {/* Option 2: Online background enrichment */}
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
                  En ligne — Enrichissement dynamique (Kore)
                </span>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">
                Affichage immédiat sans attente réseau. Génère en arrière-plan 6 nouveaux mots par lettre active,
                puis complète séparément les SVG et audios <strong>Kore</strong> manquants (Spark gratuit uniquement).
              </p>
            </div>
          </button>
        </fieldset>

        {/* Catalog & Dynamic Cache Detailed Counters */}
        <section
          aria-labelledby="dynamic-cache-heading"
          className="rounded-2xl bg-white border border-[#E2E8F0] p-4 space-y-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#0284C7] shrink-0" />
                <h3 id="dynamic-cache-heading" className="text-xs font-extrabold text-[#0F172A]">
                  Catalogues &amp; cache dynamique
                </h3>
              </div>
              <span className="text-[11px] font-bold text-[#0F172A] tabular-nums">
                {formatByteSize(cacheStats.totalBytes)} / {formatByteSize(cacheStats.maxTotalBytes)}
              </span>
            </div>

            <div
              className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden"
              role="progressbar"
              aria-label="Occupation du cache dynamique"
              aria-valuemin={0}
              aria-valuemax={cacheStats.maxTotalBytes}
              aria-valuenow={Math.min(cacheStats.totalBytes, cacheStats.maxTotalBytes)}
            >
              <div
                className={`h-full transition-all duration-300 ${
                  cacheStats.physicalQuotaReached
                    ? 'bg-[#DC2626]'
                    : cacheStats.configuredLimitReached
                    ? 'bg-[#D97706]'
                    : 'bg-[#0284C7]'
                }`}
                style={{ width: `${usagePercent}%` }}
              />
            </div>

            {browserStorage.supported && browserStorage.quotaBytes !== null && (
              <p className="text-[10px] text-[#64748B] tabular-nums">
                Estimation navigateur (origine complète) :{' '}
                <strong>{formatByteSize(browserStorage.usageBytes ?? 0)}</strong> utilisés /{' '}
                <strong>{formatByteSize(browserStorage.quotaBytes)}</strong> disponibles
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#475569]">
                Capacité maximale du cache dynamique
              </span>
              <span className="text-[11px] font-semibold text-[#0284C7] tabular-nums">
                Plafond : {formatByteSize(cacheStats.maxTotalBytes)}
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Capacité maximale du cache dynamique"
              className="grid grid-cols-3 sm:grid-cols-5 gap-1.5"
            >
              {DYNAMIC_CACHE_CAPACITY_PRESETS.map((preset) => {
                const isSelected = cacheStats.maxTotalBytes === preset.bytes;
                return (
                  <button
                    key={preset.bytes}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isUpdatingCapacity}
                    onClick={() => void handleSelectCapacityPreset(preset.bytes)}
                    className={`min-h-[44px] px-2 rounded-xl border text-xs font-extrabold tabular-nums transition-colors ${
                      isSelected
                        ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]'
                        : 'border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#334155]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            {cacheStats.totalBytes > cacheStats.maxTotalBytes && (
              <p className="text-[10px] text-[#92400E] leading-relaxed">
                Les données déjà enregistrées ({formatByteSize(cacheStats.totalBytes)}) sont conservées
                sans suppression ; l’enrichissement reste en pause tant que l’usage dépasse ce plafond.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#64748B]">
                <HardDrive className="w-3 h-3 text-[#475569] shrink-0" />
                <span>Mots statiques</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold text-[#0F172A] tabular-nums">
                {staticSummary.staticWords}
              </p>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#64748B]">
                <BookOpen className="w-3 h-3 text-[#0284C7] shrink-0" />
                <span>Mots dynamiques</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold text-[#0F172A] tabular-nums">
                {cacheStats.wordCount}
              </p>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#64748B]">
                <Shapes className="w-3 h-3 text-[#7C3AED] shrink-0" />
                <span>SVG enregistrés</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold text-[#0F172A] tabular-nums">
                {cacheStats.svgCount}
              </p>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-2">
              <div className="flex items-center gap-1 text-[10px] font-bold text-[#64748B]">
                <Volume2 className="w-3 h-3 text-[#D97706] shrink-0" />
                <span>Audios Kore</span>
              </div>
              <p className="mt-0.5 text-base font-extrabold text-[#0F172A] tabular-nums">
                {cacheStats.audioCount}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[#475569]">Contenus complets</span>
              <strong className="text-[#059669] tabular-nums">{cacheStats.completeWordCount}</strong>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[#475569]">Contenus partiels</span>
              <strong className="text-[#0284C7] tabular-nums">{cacheStats.partialWordCount}</strong>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[#475569]">
                Éligibles maintenant{audioConfig.mode === 'mp3' ? ' (Local)' : ''}
              </span>
              <strong
                className={`tabular-nums ${
                  audioConfig.mode === 'mp3' ? 'text-[#64748B]' : 'text-[#059669]'
                }`}
              >
                {cacheStats.eligibleWordCount}
              </strong>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 flex items-center justify-between gap-2">
              <span className="text-[#475569]">En attente SVG / audio</span>
              <strong className="text-[#D97706] tabular-nums">
                {cacheStats.pendingVisualCount} / {cacheStats.pendingAudioCount}
              </strong>
            </div>
          </div>

          {audioConfig.mode === 'mp3' && hasDynamicItems && (
            <div
              role="status"
              className="rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] px-3 py-2 text-[11px] text-[#0369A1] leading-relaxed"
            >
              Votre cache dynamique ({cacheStats.wordCount} mots, {cacheStats.svgCount} SVG,{' '}
              {cacheStats.audioCount} audios Kore) est <strong>conservé intact</strong> sur
              l’appareil et sera réutilisé immédiatement dès le retour en mode En ligne.
            </div>
          )}

          {cacheStats.physicalQuotaReached && (
            <div
              role="status"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-[11px] text-[#991B1B] leading-relaxed flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <span>
                <strong>Capacité physique du navigateur insuffisante :</strong> l’appareil n’a plus
                assez de stockage disponible pour enregistrer de nouveaux contenus. Aucun contenu
                existant n’a été supprimé.
              </span>
            </div>
          )}

          {!cacheStats.physicalQuotaReached && cacheStats.configuredLimitReached && (
            <div
              role="status"
              className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3 py-2 text-[11px] text-[#92400E] leading-relaxed flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <span>
                <strong>Capacité maximale configurée atteinte :</strong>{' '}
                {formatByteSize(cacheStats.totalBytes)} / {formatByteSize(cacheStats.maxTotalBytes)}.
                Aucun contenu existant n’a été supprimé ; augmentez le plafond ci-dessus ou videz le
                cache pour reprendre l’enrichissement.
              </span>
            </div>
          )}

          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Stockage persistant ({cacheStats.persistentBackend === 'indexeddb' ? 'IndexedDB local' : 'mémoire'}).
            Les mots validés, leurs SVG et leurs audios Kore sont conservés durablement sans suppression
            automatique, et affichés ensemble dès qu’ils sont complets. Les ressources statiques, la
            progression, les dessins et vos réglages ne sont jamais supprimés.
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
                  dynamiquement seront supprimés et les requêtes en cours seront annulées. Le pack
                  statique, les dessins de l’enfant, la progression et les préférences restent intacts.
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

        {/* Per-Service Operational Diagnostics & Request Counters */}
        <section
          aria-labelledby="gemini-services-heading"
          className="rounded-2xl bg-white border border-[#E2E8F0] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#0284C7] shrink-0" />
              <h3 id="gemini-services-heading" className="text-xs font-extrabold text-[#0F172A]">
                Diagnostic des services Gemini
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
              File : {enrichmentStatus.queuedTasks}
            </span>
          </div>

          {/* Request counters */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-2">
              <div className="text-[10px] font-bold text-[#047857]">Réussies</div>
              <div className="text-base font-extrabold text-[#065F46] tabular-nums">
                {fbDiag.requests.succeeded}
              </div>
            </div>
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-2 py-2">
              <div className="text-[10px] font-bold text-[#B91C1C]">Échouées</div>
              <div className="text-base font-extrabold text-[#991B1B] tabular-nums">
                {fbDiag.requests.failed}
              </div>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-2">
              <div className="text-[10px] font-bold text-[#475569]">Annulées</div>
              <div className="text-base font-extrabold text-[#0F172A] tabular-nums">
                {fbDiag.requests.cancelled}
              </div>
            </div>
          </div>

          {/* Per-service health rows */}
          <div className="space-y-1.5">
            {serviceRows.map((row) => {
              const badge = formatServiceStatus(row.status);
              return (
                <div
                  key={row.id}
                  className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#0F172A] truncate">{row.label}</p>
                    {row.meta && (
                      <p className="text-[10px] text-[#64748B] truncate">{row.meta}</p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-lg border ${badge.tone}`}
                  >
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Scope & privacy reminder */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
            <ShieldCheck className="w-4 h-4 text-[#0284C7] shrink-0" />
            <span>Sécurité et périmètre</span>
          </div>
          <ul className="text-[11px] text-[#475569] leading-relaxed space-y-1 list-disc pl-4">
            <li>Forfait gratuit Spark uniquement — aucun basculement automatique vers un modèle payant.</li>
            <li>Aucune clé secrète ni jeton de débogage permanent embarqué ; aucun audio micro envoyé.</li>
            <li>SVG dynamiques assainis (aucun script, événement ou ressource externe autorisé).</li>
          </ul>
        </div>
      </div>
    </SlidingPanel>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(panel, document.body);
};
