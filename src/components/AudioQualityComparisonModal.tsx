import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  KeyRound,
  Loader2,
  Square,
  Volume2,
} from 'lucide-react';
import { playAudioFileUrl, stopSpeech } from '../utils/soundEngine';
import { SlidingPanel } from './ui/SlidingPanel';

type PocCategory = 'all' | 'letter' | 'vowel' | 'word' | 'sentence';

interface PocTestItem {
  id: string;
  category: 'letter' | 'vowel' | 'word' | 'sentence';
  text: string;
  labelFr: string;
  focusFr: string;
}

interface PocEngineMeta {
  id: string;
  label: string;
  provider: string;
  voice: string;
  paramsLabel: string;
  requiresEnv: string[];
  status: 'ready' | 'partial' | 'missing_api_key' | 'error';
  noteFr: string;
}

interface PocSampleEntry {
  itemId: string;
  engineId: string;
  file: string;
  bytes: number;
  durationSec: number | null;
  leadingSilenceSec: number | null;
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
  format: string;
}

interface PocManifest {
  generatedAt: string;
  items: PocTestItem[];
  engines: PocEngineMeta[];
  samples: Record<string, PocSampleEntry>;
}

interface AudioQualityComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORY_LABELS: Array<{ id: PocCategory; label: string }> = [
  { id: 'all', label: 'Tout (14)' },
  { id: 'letter', label: 'Lettres (5)' },
  { id: 'vowel', label: 'Voyelles (3)' },
  { id: 'word', label: 'Mots (4)' },
  { id: 'sentence', label: 'Phrases (2)' },
];

function resolveAssetUrl(rel: string): string {
  const cleanRel = rel.replace(/^\/+/, '');
  const base =
    typeof import.meta !== 'undefined' &&
    typeof import.meta.env !== 'undefined' &&
    typeof import.meta.env.BASE_URL === 'string'
      ? import.meta.env.BASE_URL
      : '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${cleanRel}`;
}

export const AudioQualityComparisonModal: React.FC<AudioQualityComparisonModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [manifest, setManifest] = useState<PocManifest | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [category, setCategory] = useState<PocCategory>('all');
  const [activeSampleKey, setActiveSampleKey] = useState<string | null>(null);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [abCandidateId, setAbCandidateId] = useState<string>('edge-zariyah');

  useEffect(() => {
    if (!isOpen || manifest) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    fetch(resolveAssetUrl('audio-poc/poc-manifest.json'), { cache: 'default' })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return (await res.json()) as PocManifest;
      })
      .then((data) => {
        if (cancelled) return;
        setManifest(data);
        const preferred =
          data.engines.find((e) => e.id === 'gemini-tts' && (e.status === 'ready' || e.status === 'partial')) ||
          data.engines.find((e) => e.id === 'edge-zariyah' && e.status === 'ready') ||
          data.engines.find((e) => e.id !== 'edge-current' && (e.status === 'ready' || e.status === 'partial'));
        if (preferred) {
          setAbCandidateId(preferred.id);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, manifest]);

  useEffect(() => {
    if (!isOpen) {
      stopSpeech();
      setActiveSampleKey(null);
    }
  }, [isOpen]);

  const readyEngines = useMemo(
    () =>
      (manifest?.engines || []).filter(
        (e) => e.status === 'ready' || e.status === 'partial'
      ),
    [manifest]
  );

  const unavailableEngines = useMemo(
    () =>
      (manifest?.engines || []).filter(
        (e) => e.status === 'missing_api_key' || e.status === 'error'
      ),
    [manifest]
  );

  const readySampleCount = useMemo(
    () => (manifest ? Object.keys(manifest.samples || {}).length : 0),
    [manifest]
  );

  const geminiEngine = useMemo(
    () => (manifest?.engines || []).find((e) => e.id === 'gemini-tts') || null,
    [manifest]
  );

  const visibleItems = useMemo(() => {
    if (!manifest) return [];
    if (category === 'all') return manifest.items;
    return manifest.items.filter((i) => i.category === category);
  }, [manifest, category]);

  const handlePlaySample = (sample: PocSampleEntry) => {
    const key = `${sample.engineId}:${sample.itemId}`;
    setActiveSampleKey(key);
    void playAudioFileUrl(sample.file, {
      enabled: true,
      onStart: (ms) => setLastLatencyMs(ms),
      onEnd: () => {
        setActiveSampleKey((prev) => (prev === key ? null : prev));
      },
      onError: () => {
        setActiveSampleKey((prev) => (prev === key ? null : prev));
      },
    });
  };

  const handleCompareAB = (itemId: string) => {
    if (!manifest) return;
    const baseline = manifest.samples[`edge-current:${itemId}`];
    const candidate = manifest.samples[`${abCandidateId}:${itemId}`];
    if (!baseline || !candidate) return;

    const baseKey = `edge-current:${itemId}`;
    const candKey = `${abCandidateId}:${itemId}`;
    setActiveSampleKey(baseKey);
    void playAudioFileUrl(baseline.file, {
      enabled: true,
      onStart: (ms) => setLastLatencyMs(ms),
      onEnd: () => {
        setActiveSampleKey(candKey);
        window.setTimeout(() => {
          void playAudioFileUrl(candidate.file, {
            enabled: true,
            onStart: (ms) => setLastLatencyMs(ms),
            onEnd: () => setActiveSampleKey((prev) => (prev === candKey ? null : prev)),
          });
        }, 280);
      },
    });
  };

  const panel = (
    <SlidingPanel
      isOpen={isOpen}
      onClose={onClose}
      title="Comparatif Voix POC (Hors ligne)"
      subtitle="Écoute comparative sur PC et Fire 7 Kids · Pack principal inchangé"
      placement="right"
      widthClass="md:w-[760px]"
      headerExtra={
        <button
          type="button"
          onClick={() => {
            stopSpeech();
            setActiveSampleKey(null);
          }}
          className="min-h-[44px] px-3 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
          <span>Stop</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Notice Banner */}
        <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-[#1E3A8A]">
          <FlaskConical className="w-4 h-4 shrink-0 mt-0.5 text-[#0284C7]" />
          <div className="space-y-1">
            <p className="font-bold">
              Outil temporaire de validation hors ligne · {readySampleCount} échantillons prêts (pack principal 254 MP3 inchangé)
            </p>
            <p className="text-[#1E40AF] leading-relaxed">
              Tous les extraits disponibles sont lus localement avec le lecteur optimisé Fire 7.
              {geminiEngine && geminiEngine.status === 'missing_api_key' && (
                <span className="block mt-1 font-semibold text-[#92400E]">
                  Gemini TTS Kore (Réf. Live) : prêt à être généré en local sur PC avec GEMINI_API_KEY (14 échantillons).
                </span>
              )}
              {lastLatencyMs !== null && (
                <span className="ml-1.5 font-bold tabular-nums text-[#0369A1]">
                  · Dernière latence lecture : {lastLatencyMs} ms
                </span>
              )}
            </p>
          </div>
        </div>

        {loading && (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#475569]">
            <Loader2 className="w-5 h-5 animate-spin text-[#0284C7]" />
            <span>Chargement des échantillons POC...</span>
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-4 flex items-center gap-2.5 text-xs text-[#991B1B]"
          >
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>
              Impossible de charger le manifeste POC ({loadError}). Exécutez{' '}
              <code>npm run generate:poc</code>.
            </span>
          </div>
        )}

        {manifest && (
          <>
            {/* Controls Row: Category Filter + A/B Target Engine */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_LABELS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border transition-colors ${
                      category === cat.id
                        ? 'bg-[#0284C7] border-[#0284C7] text-white'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:bg-[#EEF2F6]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {readyEngines.length > 1 && (
                <label className="flex items-center gap-2 text-xs font-semibold text-[#334155]">
                  <span>Comparaison A/B vs :</span>
                  <select
                    value={abCandidateId}
                    onChange={(e) => setAbCandidateId(e.target.value)}
                    className="min-h-[44px] px-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs font-bold text-[#0F172A]"
                  >
                    {readyEngines
                      .filter((e) => e.id !== 'edge-current')
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.label}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>

            {/* Engine Legend */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {readyEngines.map((eng) => (
                <div
                  key={eng.id}
                  className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-2.5 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0F172A] truncate">{eng.label}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#059669] shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Prêt
                    </span>
                  </div>
                  <p className="text-[11px] text-[#475569]">{eng.paramsLabel}</p>
                </div>
              ))}
            </div>

            {/* Sample Comparison Cards */}
            <div className="space-y-2.5">
              {visibleItems.map((item) => (
                <article
                  key={item.id}
                  className="bg-white border border-[#E2E8F0] rounded-2xl p-3 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span
                        dir="rtl"
                        lang="ar"
                        className="text-xl sm:text-2xl font-bold text-[#0F172A] leading-tight"
                      >
                        {item.text}
                      </span>
                      <span className="text-xs font-bold text-[#0369A1]">{item.labelFr}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[#64748B] hidden sm:inline">
                        {item.focusFr}
                      </span>
                      {manifest.samples[`edge-current:${item.id}`] &&
                        manifest.samples[`${abCandidateId}:${item.id}`] && (
                          <button
                            type="button"
                            onClick={() => handleCompareAB(item.id)}
                            className="min-h-[44px] px-3 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] text-xs font-bold whitespace-nowrap"
                          >
                            A → B
                          </button>
                        )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {readyEngines.map((eng) => {
                      const sampleKey = `${eng.id}:${item.id}`;
                      const sample = manifest.samples[sampleKey];
                      const isPlaying = activeSampleKey === sampleKey;
                      const isBaseline = eng.id === 'edge-current';

                      if (!sample) {
                        return (
                          <div
                            key={eng.id}
                            className="min-h-[48px] px-3 py-2 rounded-xl border border-dashed border-[#CBD5E1] text-[11px] text-[#94A3B8] flex items-center"
                          >
                            {eng.label} : absent
                          </div>
                        );
                      }

                      return (
                        <button
                          key={eng.id}
                          type="button"
                          onClick={() => handlePlaySample(sample)}
                          className={`min-h-[52px] px-3 py-2 rounded-xl border text-left transition-colors active:scale-[0.98] flex flex-col justify-center gap-0.5 ${
                            isPlaying
                              ? 'bg-[#0284C7] border-[#0284C7] text-white'
                              : isBaseline
                              ? 'bg-[#F8FAFC] border-[#CBD5E1] text-[#334155] hover:bg-[#EEF2F6]'
                              : 'bg-[#F0F9FF] border-[#BAE6FD] text-[#0F172A] hover:bg-[#E0F2FE]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold leading-tight">
                            <Volume2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{eng.label}</span>
                          </span>
                          <span
                            className={`text-[10px] tabular-nums ${
                              isPlaying ? 'text-white/90' : 'text-[#64748B]'
                            }`}
                          >
                            {sample.durationSec !== null ? `${sample.durationSec.toFixed(2)}s` : '—'}
                            {' · '}
                            {sample.leadingSilenceSec !== null
                              ? `sil. ${Math.round(sample.leadingSilenceSec * 1000)}ms`
                              : ''}
                            {' · '}
                            {sample.meanVolumeDb !== null ? `${sample.meanVolumeDb} dB` : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>

            {/* Cloud Engines Requiring Local API Key */}
            {unavailableEngines.length > 0 && (
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-2">
                <h3 className="text-xs font-bold text-[#334155] flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-[#64748B]" />
                  <span>Moteurs cloud prêts à tester sur PC avec clé API (.env local)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {unavailableEngines.map((eng) => (
                    <div
                      key={eng.id}
                      className="bg-white border border-[#E2E8F0] rounded-xl p-2.5 text-[11px] space-y-1"
                    >
                      <div className="font-bold text-[#0F172A]">{eng.label}</div>
                      <p className="text-[#475569]">{eng.noteFr}</p>
                      <p className="font-mono text-[10px] text-[#0369A1]">
                        Variables : {eng.requiresEnv.join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </SlidingPanel>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(panel, document.body);
};
