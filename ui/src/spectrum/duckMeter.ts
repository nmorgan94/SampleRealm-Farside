// How far the duck holds the wet signal down, from the top: now, the deepest of the last second, and the deepest its
// setting allows
import { FG, PINK } from '../eclipse/colours.ts';

export const DUCK_METER_WIDTH = 9;

// The deepest is held this long, then eases back
const HOLD_MS = 1000;
const EASE_SECONDS = 0.25;

export function createDuckMeter(height: number) {
  let held = 1;
  let heldAt = 0;
  let lastAt = performance.now();

  return {
    // From the context's origin. Gives when the held mark next moves, if it will
    draw(context: CanvasRenderingContext2D, gain: number, duck: number, now: number, still: boolean) {
      const seconds = (now - lastAt) / 1000;
      lastAt = now;
      if (gain <= held) {
        held = gain;
        heldAt = now;
      } else if (now - heldAt > HOLD_MS) {
        held = still ? gain : held + (gain - held) * (1 - Math.exp(-seconds / EASE_SECONDS));
        if (gain - held < 0.002) held = gain;
      }

      context.fillStyle = `rgb(${FG} / 7%)`;
      context.fillRect(2, 0, 5, height);
      if (gain < 1) {
        context.fillStyle = `rgb(${PINK})`;
        context.fillRect(2, 0, 5, height * (1 - gain));
      }
      if (duck > 0) {
        context.fillStyle = `rgb(${FG} / 55%)`;
        context.fillRect(0, Math.min(height - 1, height * duck), DUCK_METER_WIDTH, 1);
      }
      if (held < 0.999) {
        context.fillStyle = `rgb(${PINK})`;
        context.fillRect(1, Math.min(height - 1.5, height * (1 - held)), 7, 1.5);
      }

      return held < gain ? heldAt + HOLD_MS : Infinity;
    },
  };
}
