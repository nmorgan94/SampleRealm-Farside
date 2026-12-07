// The diamond ring's flash on the disc's rim
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBead } from '../../src/eclipse/bead.ts';

const FRAME_MS = 1000 / 30;

// The flash's level after each gain, a frame apart
function flashes(bead: ReturnType<typeof createBead>, duck: number, gains: number[], from = 0) {
  return gains.map((gain, i) => bead(gain, duck, from + i * FRAME_MS).bead);
}

test('a duck flashes once, as the gain comes half way back', () => {
  const levels = flashes(createBead(), 1, [1, 0.4, 0.3, 0.5, 0.7, 0.9, 1]);
  assert.deepEqual(levels.slice(0, 4), [0, 0, 0, 0]);
  assert.ok(levels[4]! > 0.5, 'half way back from 0.3');
  assert.ok(levels[6]! < levels[4]!, 'and it fades, with no second flash');
});

test('a dip too shallow to flash is over once the gain is back: DUCK turned down later flashes nothing', () => {
  const bead = createBead();
  assert.deepEqual(flashes(bead, 1, [1, 0.9, 0.95, 1]), [0, 0, 0, 0]);
  assert.deepEqual(flashes(bead, 0.15, [1, 1], 1000), [0, 0]);
});
