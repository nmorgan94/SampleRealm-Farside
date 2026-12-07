// How long the reverb rings, as a whole and at each frequency, and when its echoes come: from the settings and the host's
// sample rate and tempo, as Source/dsp works them out

// In the order of ParameterSpecs::reverbTypes
export const ReverbType = { Classic: 0, Plate: 1, Hall: 2 } as const;
export type ReverbType = (typeof ReverbType)[keyof typeof ReverbType];

// juce::Reverb's combs average this long
const COMB_SECONDS = 1378 / 44100;

// As ReverbParts::decaySecondsFor: to -60 dB with no damping
export const decaySecondsFor = (roomSize: number) => (-3 * COMB_SECONDS) / Math.log10(0.7 + 0.28 * roomSize);

// As ReverbParts::dampingCoefficientFor
const dampingCoefficientFor = (damping: number, sampleRate: number) =>
  Math.exp((-2 * Math.PI * Math.min(20000 * (1500 / 20000) ** damping, 0.45 * sampleRate)) / sampleRate);

// What a one-pole lowpass keeping `kept` of its last output does to a frequency, in log10
const onePole = (kept: number, omega: number) => Math.log10((1 - kept) / Math.sqrt(1 - 2 * kept * Math.cos(omega) + kept * kept));

// A delay read between two samples, at every point between them in turn as its length swings: what it keeps of a
// frequency on average, in log10
const SWING_POINTS = 16;
const swingingRead = (omega: number) => {
  const loss = 2 * (1 - Math.cos(omega));
  let sum = 0;
  for (let i = 0; i < SWING_POINTS; i++) {
    const fraction = (i + 0.5) / SWING_POINTS;
    sum += 0.5 * Math.log10(1 - loss * fraction * (1 - fraction));
  }
  return sum / SWING_POINTS;
};

// Once round each reverb's loop: how long it takes, and how many damping filters and swinging reads it passes
interface Loop {
  seconds: number;
  dampings: number;
  reads: number;
  kept: (damping: number, sampleRate: number) => number;
}

const LOOPS: Record<ReverbType, Loop> = {
  // Its combs, each damped by 0.4 x Damping a sample, whatever the rate
  [ReverbType.Classic]: { seconds: COMB_SECONDS, dampings: 1, reads: 0, kept: (damping) => 0.4 * damping },
  // PlateReverb's tank: both halves, each damped once and with a swinging allpass
  [ReverbType.Plate]: {
    seconds: (672 + 4453 + 1800 + 3720 + 908 + 4217 + 2656 + 3163) / 29761,
    dampings: 2,
    reads: 2,
    kept: dampingCoefficientFor,
  },
  // HallReverb's delays, on average, each damped once and swinging
  [ReverbType.Hall]: {
    seconds: [43.3, 51.7, 59.9, 67.1, 73.9, 83.3, 91.7, 101.9].reduce((sum, ms) => sum + ms, 0) / 8 / 1000,
    dampings: 1,
    reads: 1,
    kept: dampingCoefficientFor,
  },
};

export interface ReverbSettings {
  reverbType: number;
  roomSize: number;
  damping: number;
}

// To -60 dB at a frequency: the room's decay, shortened by what each pass round the loop takes of it
export function bandDecaySeconds({ reverbType, roomSize, damping }: ReverbSettings, sampleRate: number, hz: number) {
  const loop = LOOPS[Math.round(reverbType) as ReverbType] ?? LOOPS[ReverbType.Classic];
  const whole = decaySecondsFor(roomSize);
  const omega = (2 * Math.PI * Math.min(hz, 0.49 * sampleRate)) / sampleRate;
  const lost = loop.dampings * onePole(loop.kept(damping, sampleRate), omega) + loop.reads * swingingRead(omega);
  return whole / (1 - (whole * lost) / (3 * loop.seconds));
}

// As Effect::delayNoteBeats and delaySecondsFor, with PingPongDelay's range
const DELAY_NOTE_BEATS = [0.25, 1 / 3, 0.5, 0.75, 1, 1.5, 2];
const DELAY_SECONDS = { min: 0.01, max: 4 };

export interface DelaySettings {
  delaySync: number;
  delayNote: number;
  delayTime: number;
}

export function delaySecondsFor({ delaySync, delayNote, delayTime }: DelaySettings, bpm: number) {
  const beats = DELAY_NOTE_BEATS[Math.min(Math.max(Math.round(delayNote), 0), DELAY_NOTE_BEATS.length - 1)]!;
  const seconds = delaySync >= 0.5 ? (beats * 60) / Math.max(1, bpm) : delayTime / 1000;
  return Math.min(Math.max(seconds, DELAY_SECONDS.min), DELAY_SECONDS.max);
}
