import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleRate } from '@samplerealm/modules/testing/engine.ts';
import { bandDecaySeconds, decaySecondsFor, delaySecondsFor, ReverbType } from '../../src/eclipse/decay.ts';
import { engine } from '../engine.ts';

const SETTINGS = { mix: 1, highpassFreq: 20, lowpassFreq: 20000, width: 1 };

// The reverb alone, from an impulse
function impulseResponse(set: Record<string, number>, seconds: number, rate = sampleRate) {
  const reverb = engine(2, rate);
  Object.entries({ ...SETTINGS, ...set }).forEach(([id, value]) => reverb.set(id, value));
  const impulse = new Float32Array(Math.round(seconds * rate));
  impulse[0] = 0.5;
  const [left, right] = reverb.processBlocks([impulse, impulse.slice()]);
  return Float64Array.from(left!, (sample, i) => sample + right![i]!);
}

// Two narrow bandpasses, so the band's own edges, which ring longer or shorter, count for little
function band(signal: Float64Array, hz: number, rate: number) {
  let out = signal;
  for (let pass = 0; pass < 2; pass++) {
    const omega = (2 * Math.PI * hz) / rate;
    const alpha = Math.sin(omega) / 24;
    const [b0, b2, a1, a2] = [alpha, -alpha, -2 * Math.cos(omega), 1 - alpha].map((c) => c / (1 + alpha)) as [number, number, number, number];
    const filtered = new Float64Array(out.length);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    out.forEach((x, i) => {
      const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      filtered[i] = y;
    });
    out = filtered;
  }
  return out;
}

// From the fall from -5 to -25 dB of what's left to come, three times over
function decayOf(signal: Float64Array, rate: number) {
  const left = new Float64Array(signal.length);
  let sum = 0;
  for (let i = signal.length - 1; i >= 0; i--) left[i] = sum += signal[i]! ** 2;
  const db = (i: number) => 10 * Math.log10(left[i]! / left[0]!);
  let from = 0;
  while (db(from) > -5) from++;
  let to = from;
  while (to < signal.length - 1 && db(to) > -25) to++;
  return (3 * (to - from)) / rate;
}

const within = (actual: number, expected: number, share: number, what: string) =>
  assert.ok(Math.abs(actual / expected - 1) < share, `${what}: measured ${actual.toFixed(2)} s, worked out ${expected.toFixed(2)} s`);

test("each reverb's decay at 8 kHz is about what the picture works out", () => {
  for (const reverbType of [ReverbType.Classic, ReverbType.Plate, ReverbType.Hall]) {
    for (const [roomSize, damping] of [[0.8, 0], [0.8, 0.8], [0.5, 0.5], [0.95, 0.3]] as const) {
      const settings = { reverbType, roomSize, damping };
      const seconds = Math.min(14, 1.6 * decaySecondsFor(roomSize) + 0.5);
      const measured = decayOf(band(impulseResponse(settings, seconds), 8000, sampleRate), sampleRate);
      within(measured, bandDecaySeconds(settings, sampleRate, 8000), 0.12, `type ${reverbType}, room ${roomSize}, damping ${damping}`);
    }
  }
});

test("the classic reverb's damping is by the sample, so at 96 kHz the highs ring about twice as long", () => {
  const settings = { reverbType: ReverbType.Classic, roomSize: 0.8, damping: 0.8 };
  const at96 = decayOf(band(impulseResponse(settings, 5, 96000), 8000, 96000), 96000);

  within(at96, bandDecaySeconds(settings, 96000, 8000), 0.12, '96 kHz');
  assert.ok(bandDecaySeconds(settings, 96000, 8000) > 1.8 * bandDecaySeconds(settings, 48000, 8000));
});

test('an undamped room rings for its decay', () => {
  for (const roomSize of [0.5, 0.8]) {
    const measured = decayOf(band(impulseResponse({ reverbType: ReverbType.Classic, roomSize, damping: 0 }, 6), 1000, sampleRate), sampleRate);
    within(measured, decaySecondsFor(roomSize), 0.12, `room ${roomSize}`);
  }
});

test("the first echo comes after the delay's time, synced to the tempo or not", () => {
  const firstEcho = (set: Record<string, number>, bpm: number) => {
    const reverb = engine();
    Object.entries({ highpassFreq: 20, delayLevel: 1, mix: 0.5, roomSize: 0, ...set }).forEach(([id, value]) => reverb.set(id, value));
    reverb.engine.setTransport(bpm, false, 0);
    const impulse = new Float32Array(sampleRate);
    impulse[0] = 1;
    const [left] = reverb.processBlocks([impulse, impulse.slice()]);
    let loudest = 0.005 * sampleRate;
    for (let i = loudest; i < left!.length; i++) if (Math.abs(left![i]!) > Math.abs(left![loudest]!)) loudest = i;
    return loudest / sampleRate;
  };

  const synced = { delaySync: 1, delayNote: 2, delayTime: 375 };
  assert.ok(Math.abs(firstEcho(synced, 120) - delaySecondsFor(synced, 120)) < 0.002);
  assert.equal(delaySecondsFor(synced, 120), 0.25);

  const free = { delaySync: 0, delayNote: 2, delayTime: 180 };
  assert.ok(Math.abs(firstEcho(free, 120) - delaySecondsFor(free, 120)) < 0.002);
});
