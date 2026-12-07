// Each echo over two seconds, left up and right down, as loud as it will be: from the delay's settings and the host's tempo.
// And the time between them
import { useParam } from '@samplerealm/modules/editor/hooks.ts';
import { subscribeAll, valuesOf, type FarsideBackend } from '../backend.ts';
import type { DrawnTogether } from '../pacing.ts';
import { BPM } from '../spectrumFrame.ts';
import { useDrawnCanvas } from '../useDrawnCanvas.ts';
import { useFrameValue } from '../useFrameValue.ts';
import { FG, RED } from './colours.ts';
import { delaySecondsFor } from './decay.ts';

const IDS = ['delaySync', 'delayNote', 'delayTime', 'delayFeedback', 'delayLevel'] as const;

const SPAN_SECONDS = 2;
const LEFT = 10;
const QUIETEST = 0.004;
// Under the axis: its times
const SCALE_HEIGHT = 14;

type Values = Record<(typeof IDS)[number], number>;

function draw(context: CanvasRenderingContext2D, width: number, height: number, values: Values, bpm: number) {
  // Synced, there are no echoes to place until the host's tempo is known
  const seconds = values.delaySync >= 0.5 && bpm <= 0 ? Infinity : delaySecondsFor(values, bpm);
  const x = (time: number) => LEFT + ((width - 14) * time) / SPAN_SECONDS;
  const middle = Math.round((height - SCALE_HEIGHT) / 2);

  context.fillStyle = `rgb(${FG} / 13%)`;
  context.fillRect(x(0), middle, x(SPAN_SECONDS) - x(0), 1);
  for (const time of [0, 1, 2]) context.fillRect(x(time), middle - 2, 1, 5);

  context.font = '400 8px Orbitron';
  context.fillStyle = `rgb(${FG} / 42%)`;
  context.textBaseline = 'middle';
  context.textAlign = 'left';
  context.fillText('L', 0, middle - 10);
  context.fillText('R', 0, middle + 11);
  context.textBaseline = 'top';
  for (const [time, text, align] of [[0, '0', 'left'], [1, '1 s', 'center'], [2, '2 s', 'right']] as const) {
    context.textAlign = align;
    context.fillText(text, align === 'right' ? x(time) + 2 : x(time), height - 9);
  }

  // With no level, where the echoes would be, faintly
  const off = values.delayLevel <= 0;
  const full = off ? 1 : values.delayLevel;
  for (let n = 1; n * seconds <= SPAN_SECONDS + 1e-6; n++) {
    const level = full * values.delayFeedback ** (n - 1);
    if (level < QUIETEST) break;
    const at = x(n * seconds);
    const tall = 1 + (middle - 5) * level;
    const up = n % 2 === 1;
    context.fillStyle = off ? `rgb(${FG} / ${4 + 10 * level}%)` : `rgb(${RED} / ${0.4 + (0.6 * level) / full})`;
    context.fillRect(at - 0.6, up ? middle - tall : middle + 1, 1.2, tall);
    context.beginPath();
    context.arc(at, up ? middle - tall : middle + 1 + tall, 1.6 + 1.8 * level, 0, 2 * Math.PI);
    context.fill();
  }
}

// The time between echoes, synced or not
export function EchoTime({ backend, right, top }: { backend: FarsideBackend; right: number; top: number }) {
  const delaySync = useParam(backend, 'delaySync').value;
  const delayNote = useParam(backend, 'delayNote').value;
  const delayTime = useParam(backend, 'delayTime').value;
  const bpm = useFrameValue(backend, BPM);
  // Synced, it's nothing until the host's tempo is known
  if (delaySync >= 0.5 && bpm <= 0) return null;
  const seconds = delaySecondsFor({ delaySync, delayNote, delayTime }, bpm);

  return (
    <span className="absolute -translate-x-full text-[9px] leading-5 whitespace-nowrap text-dim" style={{ left: right, top }}>
      {Math.round(seconds * 1000)} ms
    </span>
  );
}

interface EchoStripProps {
  backend: FarsideBackend;
  drawings: DrawnTogether;
  left: number;
  top: number;
  width: number;
  height: number;
}

export function EchoStrip({ backend, drawings, left, top, width, height }: EchoStripProps) {
  const { canvas } = useDrawnCanvas(
    drawings,
    width,
    height,
    ({ context, clear, redraw }) => {
      let bpm = backend.spectrum()[BPM]!;

      const stops = [
        subscribeAll(backend, IDS, redraw),
        // Frames come with the sound: only the tempo matters here
        backend.onSpectrum(() => {
          const next = backend.spectrum()[BPM]!;
          if (next === bpm) return;
          bpm = next;
          if (backend.getValue('delaySync') >= 0.5) redraw();
        }),
      ];
      // Text drawn before its font arrived
      void document.fonts.ready.then(redraw);

      return {
        draw: () => {
          clear();
          draw(context, width, height, valuesOf(IDS, backend.getValue), bpm);
        },
        stop: () => stops.forEach((stop) => stop()),
      };
    },
    [backend]
  );

  return <canvas ref={canvas} className="pointer-events-none absolute" style={{ left, top, width, height }} aria-hidden />;
}
