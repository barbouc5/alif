import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARABIC_LETTERS } from '../src/data/arabicCurriculum';
import { reportDailyQuotaExhausted, setAudioMode } from '../src/utils/audioModeConfig';
import { clearDynamicCache, putCachedDynamicWord, resetDynamicCacheConnectionForTests } from '../src/utils/dynamicCacheService';
import { requestLetterEnrichment, resetEnrichmentQueue, setDynamicEnrichmentTestHooks, waitForEnrichmentIdle } from '../src/utils/dynamicEnrichmentService';
import { resolveWordAudio } from '../src/utils/resourceResolverService';
import type { FirebaseGeneratedAudio } from '../src/utils/firebaseAiService';

const samples = Buffer.alloc(128, 0x41).toString('base64');
const audio = { audioBase64: samples, mimeType: 'audio/wav', voice: 'Kore', source: 'gemini-tts-https',
  modelUsed: 'mock', durationMs: 1 } as FirebaseGeneratedAudio;
let availabilityChecks = 0;
let unexpectedFetches = 0;
globalThis.fetch = (async (request) => {
  if (String(request).endsWith('/health') || String(request).endsWith('/status')) {
    availabilityChecks += 1;
    return Response.json({ configured: true, enabled: true, liveAvailable: true });
  }
  unexpectedFetches += 1;
  throw new Error('Unexpected request during mocked audio test');
}) as typeof fetch;

test('dix clics, abandon du lecteur précédent et relecture utilisent une seule génération', async () => {
  setAudioMode('gemini-live');
  let calls = 0;
  const arabicWord = 'ثَلَاثَةٌ وَأَرْبَعُونَ';
  const generateAudio = async () => { calls += 1; await new Promise((done) => setTimeout(done, 25)); return audio; };
  const request = (signal?: AbortSignal) => resolveWordAudio({ arabicWord, manifest: null,
    signal, callbacks: { generateAudio } });
  const listeners = Array.from({ length: 10 }, () => new AbortController());
  const clicks = listeners.map((listener, index) => {
    listeners[index - 1]?.abort();
    return request(listener.signal);
  });
  const outcomes = await Promise.all(clicks);
  assert.equal(calls, 1);
  assert.equal(outcomes.filter(Boolean).length, 1);
  assert.equal(outcomes.at(-1)?.origin, 'generated');
  assert.equal((await request())?.origin, 'cache');
  console.log('10 clics rapides → 1 génération simulée');
});

test('le bouton et la file de fond attendent la même génération', async () => {
  const letter = ARABIC_LETTERS.find(({ id }) => id === 'ba')!;
  const arabicWord = 'بُرْكَانٌ';
  await clearDynamicCache({ clearServerCache: false, reason: 'audio-dedup-test' });
  await putCachedDynamicWord({ letterId: letter.id, arabicWord, french: 'Volcan' });
  let calls = 0;
  let release!: (result: FirebaseGeneratedAudio) => void;
  let started!: () => void;
  const entered = new Promise<void>((resolve) => { started = resolve; });
  setDynamicEnrichmentTestHooks({
    isBackendReady: () => true, isTextServiceAvailable: () => false, isAudioServiceAvailable: () => true,
    generateAudio: async () => {
      calls += 1;
      return await new Promise<FirebaseGeneratedAudio>((resolve) => { release = resolve; started(); });
    },
  });
  try {
    requestLetterEnrichment(letter, null);
    await Promise.race([entered, new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('La file ne lance pas l’audio')), 600).unref();
    })]);
    const caller = new AbortController();
    const onDemand = () => { calls += 1; return Promise.resolve(audio); };
    const playback = resolveWordAudio({ arabicWord, manifest: null, signal: caller.signal, callbacks: { generateAudio: onDemand } });
    const otherActivity = resolveWordAudio({ arabicWord, manifest: null, callbacks: { generateAudio: onDemand } });
    caller.abort();
    release(audio);
    assert.equal(await playback, null);
    assert.ok(await otherActivity);
    await waitForEnrichmentIdle();
    assert.equal(calls, 1);
    resetDynamicCacheConnectionForTests();
    assert.equal((await resolveWordAudio({ arabicWord, manifest: null }))?.origin, 'cache');
  } finally {
    setDynamicEnrichmentTestHooks(null);
    resetEnrichmentQueue();
  }
});

test('les échecs temporaires, le quota et le mode Local bloquent les relances immédiates', async () => {
  let calls = 0;
  const errors: string[] = [];
  const request = (arabicWord: string) => resolveWordAudio({ arabicWord, manifest: null,
    callbacks: { generateAudio: async () => { calls += 1; throw new Error('Temporary transport error'); } },
    onUnavailable: (reason) => { errors.push(reason); },
  });
  assert.equal(await request('خَمْسَةٌ وَأَرْبَعُونَ'), null);
  assert.equal(await request('خَمْسَةٌ وَأَرْبَعُونَ'), null);
  assert.deepEqual(errors, ['temporary', 'temporary']);
  assert.equal(calls, 1);
  reportDailyQuotaExhausted('Simulated daily quota');
  assert.equal(await request('سَبْعَةٌ وَأَرْبَعُونَ'), null);
  assert.equal(errors.at(-1), 'quota');
  assert.equal(calls, 1);
  setAudioMode('mp3');
  const before = availabilityChecks;
  assert.equal(await request('تِسْعَةٌ وَأَرْبَعُونَ'), null);
  assert.equal(errors.at(-1), 'missing');
  assert.equal(calls, 1);
  assert.equal(availabilityChecks, before);
  assert.equal(unexpectedFetches, 0);
});
