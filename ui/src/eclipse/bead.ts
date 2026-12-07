// The diamond ring: a flash on the disc's rim, once a duck
import { clamp01 } from '@samplerealm/modules/editor/params.ts';

// The duck's gain is back
const RECOVERED = 0.999;

// It flashes as the gain comes half way back from a dip at least half as deep as the setting allows
export function createBead() {
  let lastGain = 1;
  let deepest = 1;
  let armed = true;
  let level = 0;
  let angle = 0;
  let count = 0;
  let lastAt: number | null = null;

  return (gain: number, duck: number, now: number) => {
    const seconds = lastAt === null ? 0 : Math.min(0.25, (now - lastAt) / 1000);
    lastAt = now;
    level *= Math.exp(-seconds / 0.18);
    if (level < 0.002) level = 0;

    if (duck <= 0.001) {
      level = 0;
    } else {
      if (!armed && gain < lastGain - 0.005) {
        armed = true;
        deepest = gain;
      }
      if (armed) {
        deepest = Math.min(deepest, gain);
        const dip = (1 - deepest) / duck;
        if (dip >= 0.5 && gain >= (1 + deepest) / 2) {
          level = clamp01(dip);
          // The golden angle, so each lands away from the last
          angle = (count++ * 2.39996) % (2 * Math.PI);
          armed = false;
        } else if (gain >= RECOVERED) {
          // A dip too shallow to flash is over
          deepest = 1;
        }
      }
    }

    lastGain = gain;
    return { bead: level, beadAngle: angle };
  };
}

export type Bead = ReturnType<typeof createBead>;
