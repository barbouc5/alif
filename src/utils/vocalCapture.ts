import {
  encodePcm16ToWavBlob,
  getVocalAudioContextConstructor,
  getVocalRms,
  VOCAL_ACTIVE_FRAME_RMS,
  VOCAL_MIC_CONSTRAINTS,
} from './vocalPronunciation';

interface VocalCaptureOptions {
  readonly signal: AbortSignal;
  readonly durationMs: number;
  readonly captureAudio: boolean;
  readonly onListening: () => void;
}

export interface VocalCapture {
  readonly hasVoice: boolean;
  readonly audio?: Blob;
}

interface CaptureDevice {
  getStream: () => Promise<MediaStream>;
  createContext: () => AudioContext;
}

const browserDevice: CaptureDevice = {
  getStream: () => navigator.mediaDevices.getUserMedia(VOCAL_MIC_CONSTRAINTS),
  createContext: () => {
    const AudioContext = getVocalAudioContextConstructor();
    if (!AudioContext) throw new Error('AudioContext unavailable');
    return new AudioContext();
  },
};

export function startVocalCapture(
  { signal, durationMs, captureAudio, onListening }: VocalCaptureOptions,
  device = browserDevice
) {
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let processor: ScriptProcessorNode | undefined;
  let meter: ReturnType<typeof setInterval> | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let ended = false;
  let voiceFrames = 0;
  let writtenSamples = 0;
  const chunks: Float32Array[] = [];

  function cleanup() {
    ended = true;
    clearInterval(meter);
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
    if (processor) {
      processor.onaudioprocess = null;
      processor.disconnect();
    }
    stream?.getTracks().forEach((track) => track.stop());
    if (context) void context.close().catch(() => {});
    chunks.length = 0;
  }

  let finish = () => {};
  let cancel = () => {};
  const result = new Promise<VocalCapture>((resolve, reject) => {
    cancel = () => {
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    if (signal.aborted) {
      cancel();
      return;
    }
    signal.addEventListener('abort', cancel, { once: true });

    async function open() {
      const granted = await device.getStream();
      if (ended) {
        granted.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = granted;
      context = device.createContext();
      const ctx = context;
      // Bound microphone access even if the audio context fails to resume.
      timeout = setTimeout(() => {
        cleanup();
        reject(new Error('AudioContext resume timeout'));
      }, 3000);
      if (ctx.state === 'suspended') await ctx.resume();
      if (ended) return;
      clearTimeout(timeout);

      const input = ctx.createMediaStreamSource(granted);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      input.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      meter = setInterval(() => {
        if (getVocalRms(analyser, samples) > VOCAL_ACTIVE_FRAME_RMS) voiceFrames += 1;
      }, 40);

      if (captureAudio) {
        processor = ctx.createScriptProcessor(2048, 1, 1);
        const mute = ctx.createGain();
        mute.gain.value = 0;
        const maxSamples = Math.floor(ctx.sampleRate * durationMs / 1000);
        processor.onaudioprocess = (event) => {
          const channel = event.inputBuffer.getChannelData(0);
          const count = Math.min(channel.length, maxSamples - writtenSamples);
          if (count <= 0) return;
          chunks.push(channel.slice(0, count));
          writtenSamples += count;
        };
        input.connect(processor);
        processor.connect(mute);
        mute.connect(ctx.destination);
      }

      finish = () => {
        if (ended) return;
        const hasVoice = voiceFrames >= 2;
        try {
          const audio = hasVoice && chunks.length ? encodePcm16ToWavBlob(chunks, ctx.sampleRate) : undefined;
          cleanup();
          resolve({ hasVoice, audio });
        } catch (error) {
          cleanup();
          reject(error);
        }
      };
      timeout = setTimeout(finish, durationMs);
      onListening();
    }

    void open().catch((error: unknown) => {
      if (ended) return;
      cleanup();
      reject(error);
    });
  });
  return { result, finish: () => finish() };
}
