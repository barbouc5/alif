let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type SoundEffectType = 'pop' | 'success' | 'tryAgain' | 'unlock' | 'fanfare';

export function playSoundEffect(type: SoundEffectType, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playNote = (freq: number, startOffset: number, duration: number, gainPeak: number, oscType: OscillatorType = 'sine') => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  };

  if (type === 'pop') {
    playNote(520, 0, 0.09, 0.12, 'triangle');
  } else if (type === 'success') {
    playNote(523.25, 0, 0.14, 0.14, 'triangle'); // C5
    playNote(659.25, 0.08, 0.16, 0.14, 'triangle'); // E5
    playNote(783.99, 0.16, 0.24, 0.16, 'sine'); // G5
  } else if (type === 'tryAgain') {
    playNote(329.63, 0, 0.15, 0.1, 'sine'); // E4
    playNote(293.66, 0.12, 0.22, 0.1, 'sine'); // D4
  } else if (type === 'unlock') {
    playNote(587.33, 0, 0.14, 0.15, 'triangle'); // D5
    playNote(739.99, 0.09, 0.14, 0.15, 'triangle'); // F#5
    playNote(880, 0.18, 0.18, 0.16, 'triangle'); // A5
    playNote(1174.66, 0.27, 0.35, 0.18, 'sine'); // D6
  } else if (type === 'fanfare') {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playNote(n, idx * 0.09, 0.28, 0.15, 'triangle');
    });
  }
}

export function speakArabicText(arabicText: string, enabled = true, onEnd?: () => void): boolean {
  if (!enabled) {
    onEnd?.();
    return false;
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    playSoundEffect('pop', enabled);
    onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(arabicText);
    const voices = window.speechSynthesis.getVoices();
    const arabicVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('ar-sa')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('ar'));

    if (arabicVoice) {
      utterance.voice = arabicVoice;
    }
    utterance.lang = arabicVoice?.lang || 'ar-SA';
    utterance.rate = 0.82;
    utterance.pitch = 1.05;

    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    playSoundEffect('pop', enabled);
    onEnd?.();
    return false;
  }
}
