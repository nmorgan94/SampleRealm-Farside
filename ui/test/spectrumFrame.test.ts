import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleRate, sine } from '@samplerealm/modules/testing/engine.ts';
import {
  BOTTOM_DB, decodeFrame, DRY_OFFSET, DUCK_GAIN, ECHO_LEFT, ECHO_RIGHT, filtersDb, FRAME_SIZE, HARMONICS_BOTTOM_DB, HARMONICS_DB, MAX_HZ, MIN_HZ,
  NUM_BANDS, silentFrame, UPDATE_HZ, WET_OFFSET,
} from '../src/spectrumFrame.ts';
import { engine } from './engine.ts';

const bandOf = (hz: number) => Math.floor((NUM_BANDS * Math.log(hz / MIN_HZ)) / Math.log(MAX_HZ / MIN_HZ));

const TEMPO = 96;

// The frame after a second of a 1 kHz sine, with one read as often as the display reads one
const frameAfterTone = (set: Record<string, number> = {}, amplitude = 0.5) => {
  const reverb = engine();
  Object.entries(set).forEach(([id, value]) => reverb.set(id, value));
  const exports = reverb.engine;
  exports.setTransport(TEMPO, false, 0);
  const tone = sine(1, amplitude, 1000);
  const perFrame = tone.length / UPDATE_HZ;
  let pointer = 0;

  for (let start = 0; start < tone.length; start += perFrame) {
    const block = tone.subarray(start, start + perFrame);
    reverb.processBlocks([block, block]);
    pointer = exports.frame(1 / UPDATE_HZ);
  }

  return new Float32Array(exports.memory.buffer, pointer, exports.frameSize());
};

test("the frame is laid out as the engine's, and starts silent, with the host's sample rate and tempo", () => {
  const exports = engine().engine;
  exports.setTransport(TEMPO, false, 0);
  const frame = new Float32Array(exports.memory.buffer, exports.frame(0), exports.frameSize());

  assert.equal(exports.frameSize(), FRAME_SIZE);
  assert.deepEqual(Array.from(frame), Array.from(silentFrame(sampleRate, TEMPO)));
});

test('a tone shows in its band of the dry signal, and of the wet one with the mix up', () => {
  const band = bandOf(1000);
  const mixed = frameAfterTone({ mix: 0.5, highpassFreq: 20 });
  const dry = frameAfterTone({ mix: 0 });

  // The dry signal is at unity up to half way: a 0.5 sine is -6 dB
  assert.ok(Math.abs(mixed[DRY_OFFSET + band]! - -6) < 2, `dry ${mixed[DRY_OFFSET + band]}`);
  assert.ok(mixed[WET_OFFSET + band]! > -40, `wet ${mixed[WET_OFFSET + band]}`);
  assert.ok(mixed[DRY_OFFSET + bandOf(100)]! < -60);
  assert.equal(mixed[DUCK_GAIN], 1);

  assert.ok(Math.abs(dry[DRY_OFFSET + band]! - -6) < 2, `dry alone ${dry[DRY_OFFSET + band]}`);
  assert.ok(Array.from(dry.subarray(WET_OFFSET, DRY_OFFSET)).every((db) => db === BOTTOM_DB));
});

test('the duck gain falls while a full duck holds the wet signal down', () => {
  assert.ok(frameAfterTone({ duck: 1 })[DUCK_GAIN]! < 0.05);
});

test("each echo shows on its side, left first, at the delay's level", () => {
  const reverb = engine();
  Object.entries({ highpassFreq: 20, delaySync: 0, delayTime: 100, delayFeedback: 0.5, delayLevel: 0.8, mix: 0.5 }).forEach(([id, value]) => reverb.set(id, value));
  const perFrame = 1600;
  const burst = sine(1, 0.5, 1000).subarray(0, perFrame * UPDATE_HZ);
  burst.fill(0, 480);
  const sides: [number, number][] = [];

  for (let start = 0; start < burst.length; start += perFrame) {
    const block = burst.subarray(start, start + perFrame);
    reverb.processBlocks([block, block]);
    const frame = new Float32Array(reverb.engine.memory.buffer, reverb.engine.frame(1 / UPDATE_HZ), FRAME_SIZE);
    sides.push([frame[ECHO_LEFT]!, frame[ECHO_RIGHT]!]);
  }

  // Frames of 33 ms: the first echo is in the fourth, the second in the seventh
  const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.02, `${actual} against ${expected}`);
  assert.deepEqual(sides.slice(0, 3), [[0, 0], [0, 0], [0, 0]]);
  near(sides[3]![0], 0.4);
  assert.equal(sides[3]![1], 0);
  near(sides[6]![1], 0.2);
});

test("the drive's harmonics show with the drive, and not without it", () => {
  assert.equal(frameAfterTone({ highpassFreq: 20 }, 0.25)[HARMONICS_DB], HARMONICS_BOTTOM_DB);
  assert.ok(frameAfterTone({ highpassFreq: 20, drive: 1 }, 0.25)[HARMONICS_DB]! > -30);
});

test("a tone under the display's bottom leaves the frame silent", () => {
  // -100 dB
  assert.deepEqual(Array.from(frameAfterTone({ mix: 0.5, highpassFreq: 20 }, 1e-5)), Array.from(silentFrame(sampleRate, TEMPO)));
});

test("a frame comes back from the plugin's base64 as the floats it was", () => {
  const frame = silentFrame();
  frame[WET_OFFSET] = -12.5;
  const base64 = Buffer.from(frame.buffer).toString('base64');

  assert.deepEqual(decodeFrame(base64), frame);
});

test("the filters' curve is 6 dB down at the highpass, 3 dB at the lowpass, and falls 24 and 12 dB an octave", () => {
  const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.1, `${actual} against ${expected}`);

  near(filtersDb(250, 250, 0), -6.02);
  near(filtersDb(4000, 0, 4000), -3.01);
  near(filtersDb(25, 400, 0) - filtersDb(50, 400, 0), -24);
  near(filtersDb(16000, 0, 1000) - filtersDb(8000, 0, 1000), -12);
  near(filtersDb(1000, 100, 10000), 0);
  assert.equal(filtersDb(1000, 0, 0), 0);
});
