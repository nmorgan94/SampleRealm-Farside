// What the eclipse's shader is given, from the frame and the settings
import { clamp01 } from '@samplerealm/modules/editor/params.ts';
import type { Uniforms } from '@samplerealm/modules/editor/ShaderCanvas.tsx';
import { centreOf, DRY_OFFSET, DUCK_GAIN, ECHO_LEFT, ECHO_RIGHT, HARMONICS_BOTTOM_DB, HARMONICS_DB, NUM_BANDS, proportion, SAMPLE_RATE, WET_OFFSET, type SpectrumFrame } from '../spectrumFrame.ts';
import type { Bead } from './bead.ts';
import { bandDecaySeconds } from './decay.ts';
import { PICTURE_BANDS } from './shader.ts';
import { stillFrame } from './stillFrame.ts';

export const SETTING_IDS = [
  'mix', 'preDelay', 'roomSize', 'damping', 'width', 'reverbType', 'drive', 'delayLevel', 'delayFeedback', 'duck', 'highpassFreq', 'lowpassFreq',
] as const;
export type Settings = Record<(typeof SETTING_IDS)[number], number>;

// Before the host has said
const USUAL_SAMPLE_RATE = 48000;
export const sampleRateOf = (frame: SpectrumFrame) => frame[SAMPLE_RATE]! || USUAL_SAMPLE_RATE;

// Out from the disc, where a time falls: spread so a tenth of a second and ten seconds both show
export const pointsFor = (seconds: number) => 20 * Math.log2(1 + 4 * seconds);

// The pre-delay's gap, in points for a millisecond
export const GAP_PER_MS = 0.16;

// The rays fade to this share of their light where their band's decay ends
const REACH_SCALE = 1.2;

// As Effect::mixGainsFor
const mixGainsFor = (mix: number) => ({ dry: Math.min(1, 2 * (1 - mix)), wet: Math.min(1, 2 * mix) });

// The harmonics' scale: from as low as the frame holds them to -10 dB
const harmonicsShown = (db: number) => clamp01((db - HARMONICS_BOTTOM_DB) / 50);

// Echoes and the light they flare with: a fifth of full scale is the brightest
const ECHO_SCALE = 5;

// Each picture band takes two of the frame's
const PER_BAND = NUM_BANDS / PICTURE_BANDS;
const bandsOf = (frame: SpectrumFrame, offset: number) => {
  const into = new Float32Array(PICTURE_BANDS);
  for (let band = 0; band < PICTURE_BANDS; band++) {
    let sum = 0;
    for (let i = 0; i < PER_BAND; i++) sum += proportion(frame[offset + band * PER_BAND + i]!);
    into[band] = sum / PER_BAND;
  }
  return into;
};

export const pictureBandHz = (band: number) => Math.sqrt(centreOf(band * PER_BAND) * centreOf(band * PER_BAND + PER_BAND - 1));

// The duck in dB, which takes as much off the tail's reach as it takes off the tail's level against its -60 dB
export const duckDb = (gain: number) => -20 * Math.log10(Math.max(gain, 1e-6));

// Each band's decay, kept until the reverb's settings or the sample rate change: they're asked for in every frame
const decays = { key: '', seconds: new Float32Array(PICTURE_BANDS) };

function bandDecays(settings: Settings, sampleRate: number) {
  const key = `${settings.reverbType} ${settings.roomSize} ${settings.damping} ${sampleRate}`;
  if (key !== decays.key) {
    decays.key = key;
    for (let band = 0; band < PICTURE_BANDS; band++) decays.seconds[band] = bandDecaySeconds(settings, sampleRate, pictureBandHz(band));
  }
  return decays.seconds;
}

function reaches(settings: Settings, sampleRate: number, gain: number) {
  const into = new Float32Array(PICTURE_BANDS);
  const shortened = Math.max(0, 1 - duckDb(gain) / 60);
  const seconds = bandDecays(settings, sampleRate);
  for (let band = 0; band < PICTURE_BANDS; band++) into[band] = pointsFor(seconds[band]! * shortened) / REACH_SCALE;
  return into;
}

function uniformsFor(settings: Settings, frame: SpectrumFrame, bead: { bead: number; beadAngle: number }): Uniforms {
  const gain = Math.max(frame[DUCK_GAIN]!, 1e-6);
  const gains = mixGainsFor(settings.mix);
  const dry = bandsOf(frame, DRY_OFFSET);

  return {
    wet: bandsOf(frame, WET_OFFSET),
    dry,
    reach: reaches(settings, sampleRateOf(frame), gain),
    shine: dry.reduce((most, level) => Math.max(most, level), 0),
    dryGain: gains.dry,
    harmonics: harmonicsShown(frame[HARMONICS_DB]!),
    wetDim: 1 - gain * gains.wet,
    ...bead,
    echoLeft: clamp01(frame[ECHO_LEFT]! * ECHO_SCALE),
    echoRight: clamp01(frame[ECHO_RIGHT]! * ECHO_SCALE),
    width: settings.width,
    gap: settings.preDelay * GAP_PER_MS,
    reverbType: settings.reverbType,
  };
}

export const eclipseUniforms = (settings: Settings, frame: SpectrumFrame, bead: Bead, now: number) =>
  uniformsFor(settings, frame, bead(frame[DUCK_GAIN]!, settings.duck, now));

// While the UI keeps still
export const stillUniforms = (settings: Settings, sampleRate: number) =>
  uniformsFor(settings, stillFrame(settings, sampleRate), { bead: 0, beadAngle: 0 });
