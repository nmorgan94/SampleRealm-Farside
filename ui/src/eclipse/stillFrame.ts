// The frame the picture shows while the UI keeps still: not a moment of the sound but the settings, as a gentle made-up
// sound through them would show, at the duck's deepest
import { centreOf, DRY_OFFSET, DUCK_GAIN, ECHO_LEFT, ECHO_RIGHT, filtersDb, HARMONICS_BOTTOM_DB, HARMONICS_DB, NUM_BANDS, silentFrame, WET_OFFSET, type SpectrumFrame } from '../spectrumFrame.ts';
import type { Settings } from './scene.ts';

// As Drive does to a sine at its reference level, -12 dB: the share that isn't the sine
function driveHarmonicsDb(drive: number) {
  if (drive <= 0) return HARMONICS_BOTTOM_DB;
  const gain = Math.exp(3 * drive);
  const makeup = 0.25 / Math.tanh(gain * 0.25);
  let [clean, cross, driven] = [0, 0, 0];
  for (let i = 0; i < 64; i++) {
    const x = 0.25 * Math.sin((2 * Math.PI * i) / 64);
    const y = x + drive * (Math.tanh(x * gain) * makeup - x);
    [clean, cross, driven] = [clean + x * x, cross + x * y, driven + y * y];
  }
  const share = Math.sqrt(Math.max(0, 1 - (cross * cross) / (clean * driven)));
  return Math.max(HARMONICS_BOTTOM_DB, 20 * Math.log10(share + 1e-9));
}

export function stillFrame(settings: Settings, sampleRate: number): SpectrumFrame {
  const frame = silentFrame(sampleRate);
  const highpass = settings.highpassFreq > 20 ? settings.highpassFreq : 0;
  const lowpass = settings.lowpassFreq < 20000 ? settings.lowpassFreq : 0;

  for (let band = 0; band < NUM_BANDS; band++) {
    const hz = centreOf(band);
    frame[WET_OFFSET + band] = -26 - 3 * Math.abs(Math.log2(hz / 400)) + filtersDb(hz, highpass, lowpass) + 6 * settings.drive;
    frame[DRY_OFFSET + band] = -24 - 2.5 * Math.abs(Math.log2(hz / 300));
  }

  frame[DUCK_GAIN] = 1 - settings.duck;
  frame[HARMONICS_DB] = driveHarmonicsDb(settings.drive);
  frame[ECHO_LEFT] = 0.12 * settings.delayLevel;
  frame[ECHO_RIGHT] = 0.12 * settings.delayLevel * settings.delayFeedback;
  return frame;
}
