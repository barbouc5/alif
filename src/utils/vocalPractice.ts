import type { VocalTarget } from '../curriculum/languages/linguisticAdapter';
import {
  evaluatePronunciationViaFirebaseAi,
  FirebaseVocalEvaluationError,
  getGeminiVocalServiceStatus,
  isFirebaseAiConfigured,
} from './firebaseAiService';
import { getAudioConfigSnapshot } from './audioModeConfig';
import type { VocalCapture } from './vocalCapture';
import { blobToBase64, readStoredVoiceConsent } from './vocalPronunciation';

export type VocalPracticeAccess = 'ready' | 'local' | 'consent' | 'offline' | 'quota' | 'unavailable';
export type VocalPracticeOutcome = {
  readonly status: 'correct' | 'incorrect' | 'uncertain' | 'not-evaluated' | 'technical';
  readonly reason?: Exclude<VocalPracticeAccess, 'ready'> | 'microphone' | 'silence' | 'recording' | 'invalid-response';
};

export function getVocalPracticeAccess(): VocalPracticeAccess {
  if (getAudioConfigSnapshot().mode !== 'gemini-live') return 'local';
  if (!readStoredVoiceConsent()) return 'consent';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  if (!isFirebaseAiConfigured()) return 'unavailable';
  const service = getGeminiVocalServiceStatus().status;
  if (service === 'daily-quota' || service === 'cooldown') return 'quota';
  return service === 'available' ? 'ready' : 'unavailable';
}

function blockedOutcome(reason: Exclude<VocalPracticeAccess, 'ready'>): VocalPracticeOutcome {
  return { status: reason === 'local' || reason === 'consent' ? 'not-evaluated' : 'technical', reason };
}

export async function evaluateVocalPractice(
  capture: VocalCapture,
  target: VocalTarget,
  signal: AbortSignal,
  getAccess = getVocalPracticeAccess,
  evaluate = evaluatePronunciationViaFirebaseAi
): Promise<VocalPracticeOutcome | null> {
  if (signal.aborted) return null;
  if (!capture.hasVoice) return { status: 'uncertain', reason: 'silence' };
  const access = getAccess();
  if (access !== 'ready') return blockedOutcome(access);
  if (!capture.audio || capture.audio.size <= 200) return { status: 'technical', reason: 'recording' };

  try {
    const audioBase64 = await blobToBase64(capture.audio);
    if (signal.aborted) return null;
    const currentAccess = getAccess();
    if (currentAccess !== 'ready') return blockedOutcome(currentAccess);
    const result = await evaluate({ audioBase64, mimeType: capture.audio.type, target, signal });
    if (signal.aborted) return null;
    const finalAccess = getAccess();
    if (finalAccess === 'consent' || finalAccess === 'local') return blockedOutcome(finalAccess);
    if (result.reason === 'invalid-response') return { status: 'technical', reason: result.reason };
    if (result.reason === 'silence') return { status: 'uncertain', reason: result.reason };
    return { status: result.status };
  } catch (error) {
    if (signal.aborted || (error instanceof FirebaseVocalEvaluationError && error.kind === 'aborted')) return null;
    if (error instanceof FirebaseVocalEvaluationError) {
      if (error.kind === 'quota-daily' || error.kind === 'quota-rate') return blockedOutcome('quota');
      if (error.kind === 'network') return blockedOutcome('offline');
    }
    return blockedOutcome('unavailable');
  }
}
