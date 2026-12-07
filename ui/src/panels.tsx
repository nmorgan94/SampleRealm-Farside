// The four panels of controls. Each places its own controls, from its top left corner
import type { ReactNode } from 'react';
import { useParam } from '@samplerealm/modules/editor/hooks.ts';
import type { FarsideBackend } from './backend.ts';
import { Knob, Segments, Toggle } from './controls.tsx';
import { EchoStrip, EchoTime } from './eclipse/EchoStrip.tsx';
import type { DrawnTogether } from './pacing.ts';

export const PANEL_WIDTH = 232;
// The send's and the output's height. The delay and the reverb are as tall as the editor leaves them
export const SHORT_PANEL = 148;

const INSET = 14;
const INNER_WIDTH = PANEL_WIDTH - 2 * INSET;

const KNOB_SIZE = 56;
// Its name's, and what takes the pointer
const KNOB_WIDTH = INNER_WIDTH / 3;
// From a short panel's top to its knobs' middle: a knob with its name, centred under the panel's name
const KNOB_DROP = 77;

// The reverb's two rows of knobs, under its type
const REVERB_ROWS = [126, 230] as const;

interface PanelProps {
  name: string;
  left: number;
  top: number;
  height: number;
  children: ReactNode;
}

function Panel({ name, left, top, height, children }: PanelProps) {
  return (
    <div className="absolute" style={{ left, top, width: PANEL_WIDTH, height }}>
      <div className="absolute inset-0 rounded-xl border border-panel-outline bg-panel">
        <span className="absolute top-3 left-3.5 text-[9px] leading-none text-dim">{name}</span>
      </div>
      {children}
    </div>
  );
}

interface KnobRowProps {
  backend: FarsideBackend;
  // The knobs' middle
  y: number;
  knobs: { id: string; name: string; unit?: string }[];
}

// Spread evenly across the panel, inside its inset
function KnobRow({ backend, y, knobs }: KnobRowProps) {
  const slot = INNER_WIDTH / knobs.length;

  return (
    <>
      {knobs.map(({ id, name, unit }, i) => (
        <Knob key={id} backend={backend} id={id} name={name} unit={unit} x={INSET + slot * (i + 0.5)} y={y} size={KNOB_SIZE} width={KNOB_WIDTH} />
      ))}
    </>
  );
}

interface PlacedProps {
  backend: FarsideBackend;
  left: number;
  top: number;
}

export function SendPanel({ backend, left, top }: PlacedProps) {
  return (
    <Panel name="Send" left={left} top={top} height={SHORT_PANEL}>
      <KnobRow
        backend={backend}
        y={KNOB_DROP}
        knobs={[
          { id: 'highpassFreq', name: 'HP Freq', unit: 'Hz' },
          { id: 'lowpassFreq', name: 'LP Freq', unit: 'Hz' },
          { id: 'drive', name: 'Drive' },
        ]}
      />
    </Panel>
  );
}

export function DelayPanel({ backend, drawings, left, top, height }: PlacedProps & { drawings: DrawnTogether; height: number }) {
  const synced = useParam(backend, 'delaySync').value >= 0.5;

  return (
    <Panel name="Delay" left={left} top={top} height={height}>
      <EchoTime backend={backend} right={PANEL_WIDTH - 50} top={7} />
      <Toggle backend={backend} id="delaySync" text="Sync" x={PANEL_WIDTH - 26} y={7} />
      <EchoStrip backend={backend} drawings={drawings} left={INSET} top={46} width={INNER_WIDTH} height={132} />
      <KnobRow
        backend={backend}
        // Level with the knobs of a short panel beside its foot
        y={height - SHORT_PANEL + KNOB_DROP}
        knobs={[
          synced ? { id: 'delayNote', name: 'Time' } : { id: 'delayTime', name: 'Time', unit: 'ms' },
          { id: 'delayFeedback', name: 'Feedback' },
          { id: 'delayLevel', name: 'Level' },
        ]}
      />
    </Panel>
  );
}

export function ReverbPanel({ backend, left, top, height }: PlacedProps & { height: number }) {
  return (
    <Panel name="Reverb" left={left} top={top} height={height}>
      <Segments backend={backend} id="reverbType" left={INSET} top={48} width={INNER_WIDTH} />
      <KnobRow
        backend={backend}
        y={REVERB_ROWS[0]}
        knobs={[
          { id: 'preDelay', name: 'Pre-Delay', unit: 'ms' },
          { id: 'roomSize', name: 'Room Size' },
        ]}
      />
      <KnobRow
        backend={backend}
        y={REVERB_ROWS[1]}
        knobs={[
          { id: 'damping', name: 'Damping' },
          { id: 'width', name: 'Width' },
        ]}
      />
    </Panel>
  );
}

export function OutputPanel({ backend, left, top }: PlacedProps) {
  return (
    <Panel name="Output" left={left} top={top} height={SHORT_PANEL}>
      <KnobRow
        backend={backend}
        y={KNOB_DROP}
        knobs={[
          { id: 'duck', name: 'Duck' },
          { id: 'mix', name: 'Mix' },
        ]}
      />
    </Panel>
  );
}
