import { getAudioPackSummary } from '../services/audioService';

export const AUDIO_CACHE_UPDATED_EVENT = 'alif-audio-cache-updated';

export interface OfflinePackStatus {
  total: number;
  cached: number;
  ready: boolean;
  arabicVoice: string | null;
  frenchVoice: string | null;
}

export async function getOfflineAudioStatus(): Promise<OfflinePackStatus> {
  const summary = await getAudioPackSummary();
  return {
    total: summary.totalClips,
    cached: summary.ready ? summary.totalClips : 0,
    ready: summary.ready,
    arabicVoice: summary.arabicVoice,
    frenchVoice: summary.frenchVoice,
  };
}
