// Where things fall on the spectrum's strip: frequencies across it, levels up it, and the filters' handles on their curve
import type { FarsideBackend } from '../backend.ts';
import { filtersDb, MAX_HZ, MIN_HZ, proportion, TOP_DB } from '../spectrumFrame.ts';

// Room over the top for the curve's handles
export const TOP_INSET = 4;

// A handle's radius while the pointer is on it
export const NEAR_RADIUS = 5;

export interface Cutoffs {
  highpass: number;
  lowpass: number;
}

// At the end of its range a filter is off, and its side of the curve is flat
export const cutoffsOf = (backend: FarsideBackend, highpassFreq: number, lowpassFreq: number): Cutoffs => ({
  highpass: highpassFreq > backend.param('highpassFreq').min ? highpassFreq : 0,
  lowpass: lowpassFreq < backend.param('lowpassFreq').max ? lowpassFreq : 0,
});

const xOf = (hz: number, width: number) => (width * Math.log(hz / MIN_HZ)) / Math.log(MAX_HZ / MIN_HZ);
export const hzAt = (x: number, width: number) => MIN_HZ * (MAX_HZ / MIN_HZ) ** Math.min(1, Math.max(0, x / width));
export const yOf = (db: number, height: number) => TOP_INSET + (height - TOP_INSET) * (1 - proportion(db));

// What the send's filters pass, against the top of the display
export const filtersY = ({ highpass, lowpass }: Cutoffs, hz: number, height: number) => 0.5 + yOf(TOP_DB + filtersDb(hz, highpass, lowpass), height);

export type Handle = 'highpassFreq' | 'lowpassFreq';

export const handlesOf = (values: Record<Handle, number>, cutoffs: Cutoffs, width: number, height: number) =>
  (['highpassFreq', 'lowpassFreq'] as const).map((id) => ({
    id,
    x: Math.min(Math.max(xOf(values[id], width), NEAR_RADIUS), width - NEAR_RADIUS),
    y: filtersY(cutoffs, values[id], height),
  }));
