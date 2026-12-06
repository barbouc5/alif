export {
  getAudioDiagnostics,
  getAudioPackSummary,
  initAudioService as initAudioUnlock,
  loadAudioManifest,
  playSoundEffect,
  playVoiceCue,
  preloadArabicSpeech,
  speakArabicText,
  stopAllAudioPlayback,
} from '../services/audioService';

export type {
  ArabicSpeechStyle,
  AudioCueId,
  AudioDiagnosticError,
  AudioDiagnosticsSnapshot,
  AudioManifest,
  CueOptions,
  ListenCueType,
  SoundEffectType,
  SpeakOptions,
} from '../services/audioService';
