// Over the picture: what the touched controls set, measured on the picture. Drawn only when what it shows changes
import { useContext } from 'react';
import { useStillUi } from '@samplerealm/modules/editor/motion.ts';
import { formatValue } from '@samplerealm/modules/editor/params.ts';
import { subscribeAll, valuesOf, type FarsideBackend } from '../backend.ts';
import type { DrawnTogether } from '../pacing.ts';
import { DUCK_GAIN } from '../spectrumFrame.ts';
import { useDrawnCanvas } from '../useDrawnCanvas.ts';
import { FG, PINK } from './colours.ts';
import { bandDecaySeconds, decaySecondsFor } from './decay.ts';
import { duckDb, GAP_PER_MS, pictureBandHz, pointsFor, sampleRateOf } from './scene.ts';
import { DISC_CENTRE, DISC_RADIUS, PICTURE_BANDS, PICTURE_HEIGHT, PICTURE_WIDTH, WIDTH_SPREAD } from './shader.ts';
import { TouchesContext } from './touches.ts';

// What the labels are measured from
const SETTING_IDS = ['preDelay', 'roomSize', 'damping', 'width', 'reverbType'] as const;

// The controls with a label, shown while they're touched
const LABELLED = ['roomSize', 'preDelay', 'width', 'damping', 'duck'] as const;

// All the labels show, so they're drawn again only when it changes
interface Shown {
  settings: Record<(typeof SETTING_IDS)[number], number>;
  // How strongly each control's label shows, from 0 to 1
  touched: Record<(typeof LABELLED)[number], number>;
  sampleRate: number;
  preDelayText: string;
  // The duck's readout, while it shows: now, and the deepest its setting allows
  duck: { now: string; deepest: string } | null;
}

// Marks on the decay scale, in seconds
const DECAY_MARKS = [0.5, 1, 2, 4, 8];

// The pre-delay's bracket, up and to the left
const PRE_DELAY_ANGLE = -0.55;

// The frequency the damping's label gives the decay at
const DAMPING_LABEL_HZ = 8000;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;

// The shader's place for a frequency, from 0 (the lows, at the bottom) to 1 (the highs, at the top)
const placeOf = (hz: number) => Math.log(hz / pictureBandHz(0)) / Math.log(pictureBandHz(PICTURE_BANDS - 1) / pictureBandHz(0));

type Point = [number, number];

// Round the disc's centre, from the top
const pointAt = (angle: number, radius: number): Point => [DISC_CENTRE.x + radius * Math.sin(angle), DISC_CENTRE.y - radius * Math.cos(angle)];

interface Stroke {
  colour?: string;
  dash?: number[];
}

// Each takes how strongly it shows, from 0 to 1, and draws nothing near 0
interface Pen {
  say: (text: string, x: number, y: number, alpha: number, options?: { align?: CanvasTextAlign; colour?: string; size?: number; bold?: boolean }) => void;
  line: (points: Point[], alpha: number, stroke?: Stroke) => void;
  // Round the disc's centre
  arc: (radius: number, fromAngle: number, toAngle: number, alpha: number, stroke?: Stroke) => void;
}

function penFor(context: CanvasRenderingContext2D): Pen {
  const line: Pen['line'] = (points, alpha, { colour = FG, dash = [] } = {}) => {
    if (alpha <= 0.01) return;
    context.globalAlpha = alpha;
    context.strokeStyle = `rgb(${colour})`;
    context.lineWidth = 1;
    context.setLineDash(dash);
    context.beginPath();
    points.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
    context.stroke();
    context.setLineDash([]);
  };

  return {
    say: (text, x, y, alpha, { align = 'left', colour = FG, size = 9, bold = false } = {}) => {
      if (alpha <= 0.01) return;
      context.globalAlpha = alpha;
      context.font = `${bold ? 700 : 400} ${size}px Orbitron`;
      context.fillStyle = `rgb(${colour})`;
      context.textAlign = align;
      context.fillText(text, x, y);
    },
    line,
    arc: (radius, fromAngle, toAngle, alpha, stroke) => {
      const points: Point[] = [];
      for (let i = 0; i <= 40; i++) points.push(pointAt(mix(fromAngle, toAngle, i / 40), radius));
      line(points, alpha, stroke);
    },
  };
}

// What every label is measured from, in the picture's points from the disc's centre
interface Measures {
  // Where the rays start, past the pre-delay's gap
  raysStart: number;
  decaySeconds: number;
  // Where this room's decay ends, straight up
  decayRadius: number;
  // How much further the sides reach than the top and bottom
  sideSpread: number;
}

function measuresOf(settings: Shown['settings']): Measures {
  const raysStart = DISC_RADIUS + settings.preDelay * GAP_PER_MS;
  const decaySeconds = decaySecondsFor(settings.roomSize);
  return {
    raysStart,
    decaySeconds,
    decayRadius: raysStart + pointsFor(decaySeconds),
    sideSpread: mix(WIDTH_SPREAD.narrow, WIDTH_SPREAD.wide, settings.width),
  };
}

// The decay scale up the middle, and where this room's decay falls on it. Faint until the room size is touched
function drawDecayScale({ say, arc }: Pen, { raysStart, decaySeconds, decayRadius }: Measures, roomTouched: number) {
  const { x, y } = DISC_CENTRE;
  const marks = DECAY_MARKS.map((seconds) => ({ seconds, radius: raysStart + pointsFor(seconds) })).filter(({ radius }) => y - radius >= 6);
  for (const { seconds, radius } of marks) {
    arc(radius, -0.05, 0.05, 0.25 + 0.45 * roomTouched);
    if (Math.abs(radius - decayRadius) > 14) say(`${seconds} s`, x + radius * 0.05 + 5, y - radius, 0.28 + 0.5 * roomTouched);
  }
  const highest = Math.max(marks.at(-1)?.radius ?? decayRadius, decayRadius);
  say('DECAY', x, y - highest - 14, 0.5 + 0.4 * roomTouched, { align: 'center', size: 8, bold: true });
  arc(decayRadius, -0.16, 0.16, 0.85);
  say(`${decaySeconds.toFixed(1)} s`, x + decayRadius * 0.16 + 6, y - decayRadius * Math.cos(0.16), 0.9, { colour: PINK, bold: true });
  if (roomTouched > 0) arc(decayRadius, -Math.PI, Math.PI, 0.4 * roomTouched, { dash: [3, 4] });
}

// A bracket across the gap between the disc and the rays, and the ring where the rays start
function drawPreDelayGap({ say, line, arc }: Pen, { raysStart }: Measures, text: string, touched: number) {
  if (touched <= 0) return;
  const discEnd = pointAt(PRE_DELAY_ANGLE, DISC_RADIUS);
  const raysEnd = pointAt(PRE_DELAY_ANGLE, raysStart);
  const tick = ([x, y]: Point) => {
    const across = [4 * Math.cos(PRE_DELAY_ANGLE), 4 * Math.sin(PRE_DELAY_ANGLE)] as const;
    line([[x - across[0], y - across[1]], [x + across[0], y + across[1]]], 0.8 * touched, { colour: PINK });
  };
  line([discEnd, raysEnd], 0.8 * touched, { colour: PINK });
  tick(discEnd);
  tick(raysEnd);
  arc(raysStart, -Math.PI, Math.PI, 0.3 * touched, { dash: [2, 4] });
  const [textX, textY] = pointAt(PRE_DELAY_ANGLE, raysStart + 10);
  say(text, textX - 4, textY, 0.9 * touched, { align: 'right' });
}

// How far the sides reach for the width: a bracket each side
function drawWidthReach({ say, line }: Pen, { raysStart, decaySeconds, sideSpread }: Measures, width: number, touched: number) {
  if (touched <= 0) return;
  const { x: centreX, y } = DISC_CENTRE;
  const reach = raysStart + pointsFor(decaySeconds) * sideSpread;
  const edgeAt = (side: number) => clamp(centreX + side * reach, 8, PICTURE_WIDTH - 8);
  for (const side of [-1, 1]) {
    const x = edgeAt(side);
    line([[x - side * 5, y - 24], [x, y - 24], [x, y + 24], [x - side * 5, y + 24]], 0.7 * touched);
  }
  say(`width ${Math.round(width * 100)}%`, edgeAt(1) - 6, y - 34, 0.85 * touched, { align: 'right' });
}

// Where each band's rays end, all round: the decay at every frequency. Clearer while the room size or the damping is
// touched, and the damping's label gives the highs' decay
function drawBandReach({ say, line }: Pen, { settings, touched, sampleRate }: Shown, { raysStart, sideSpread }: Measures) {
  const angleOf = (place: number) => Math.PI - place * Math.PI;
  const reachAt = (place: number, hz: number) => {
    const towardsSide = Math.sin(place * Math.PI) ** 2;
    return raysStart + pointsFor(bandDecaySeconds(settings, sampleRate, hz)) * mix(1, sideSpread, towardsSide);
  };
  const bands = Array.from({ length: PICTURE_BANDS }, (_, band) => {
    const place = band / (PICTURE_BANDS - 1);
    return { angle: angleOf(place), reach: reachAt(place, pictureBandHz(band)) };
  });
  // Up the right side, then back down the left
  const outline = [...bands.map(({ angle, reach }) => pointAt(angle, reach)), ...bands.reverse().map(({ angle, reach }) => pointAt(-angle, reach))];
  outline.push(outline[0]!);
  line(outline, 0.13 + 0.45 * Math.max(touched.roomSize, touched.damping), { dash: [1, 3] });

  if (touched.damping <= 0) return;
  const place = placeOf(DAMPING_LABEL_HZ);
  const [x, y] = pointAt(-angleOf(place), reachAt(place, DAMPING_LABEL_HZ) + 4);
  const seconds = bandDecaySeconds(settings, sampleRate, DAMPING_LABEL_HZ);
  say(`${DAMPING_LABEL_HZ / 1000} kHz ${seconds.toFixed(1)} s`, x - 3, y, 0.95 * touched.damping, { align: 'right' });
}

// Under the disc
function drawDuckReadout({ say }: Pen, { now, deepest }: NonNullable<Shown['duck']>, touched: number) {
  const { x, y } = DISC_CENTRE;
  say(now, x, y + DISC_RADIUS + 17, 0.95 * touched, { align: 'center', size: 10, bold: true });
  say(deepest, x, y + DISC_RADIUS + 31, 0.6 * touched, { align: 'center', size: 8 });
}

function drawLabels(context: CanvasRenderingContext2D, pen: Pen, shown: Shown) {
  const { settings, touched } = shown;
  const measures = measuresOf(settings);
  context.textBaseline = 'middle';

  drawDecayScale(pen, measures, touched.roomSize);
  drawPreDelayGap(pen, measures, shown.preDelayText, touched.preDelay);
  drawWidthReach(pen, measures, settings.width, touched.width);
  drawBandReach(pen, shown, measures);
  if (shown.duck) drawDuckReadout(pen, shown.duck, touched.duck);

  context.globalAlpha = 1;
}

const duckReadout = (setting: number, gain: number) => {
  const now = duckDb(gain);
  const deepest = 1 - setting;
  return {
    now: now < 0.05 ? '0.0 dB' : `−${now.toFixed(1)} dB`,
    deepest: deepest > 0 ? `deepest −${duckDb(deepest).toFixed(1)} dB` : 'deepest silent',
  };
};

interface LabelsProps {
  backend: FarsideBackend;
  drawings: DrawnTogether;
  left: number;
  top: number;
}

export function Labels({ backend, drawings, left, top }: LabelsProps) {
  const still = useStillUi();
  const touches = useContext(TouchesContext);

  const { canvas } = useDrawnCanvas(
    drawings,
    PICTURE_WIDTH,
    PICTURE_HEIGHT,
    ({ context, clear, redraw, redrawAt }) => {
      const pen = penFor(context);
      const preDelay = backend.param('preDelay');
      let drawnKey = '';

      const shownAt = (now: number): Shown => {
        const frame = backend.spectrum();
        const settings = valuesOf(SETTING_IDS, backend.getValue);
        const touched = valuesOf(LABELLED, (id) => touches.level(id, now, still));
        const duck = backend.getValue('duck');
        return {
          settings,
          touched,
          sampleRate: sampleRateOf(frame),
          preDelayText: `${formatValue(preDelay, settings.preDelay)} ms`,
          duck: duck > 0.001 && touched.duck > 0 ? duckReadout(duck, frame[DUCK_GAIN]!) : null,
        };
      };

      const stops = [subscribeAll(backend, [...SETTING_IDS, 'duck'], redraw), backend.onSpectrum(redraw), touches.onChange(redraw)];
      // Text drawn before its font arrived
      void document.fonts.ready.then(() => {
        drawnKey = '';
        redraw();
      });

      return {
        draw: () => {
          const now = performance.now();
          const shown = shownAt(now);
          const key = JSON.stringify(shown);
          if (key !== drawnKey) {
            drawnKey = key;
            clear();
            drawLabels(context, pen, shown);
          }
          // A label that was let go fades
          redrawAt(touches.nextChange(LABELLED, now, still));
        },
        stop: () => stops.forEach((stop) => stop()),
      };
    },
    [backend, still, touches]
  );

  return <canvas ref={canvas} className="pointer-events-none absolute" style={{ left, top, width: PICTURE_WIDTH, height: PICTURE_HEIGHT }} aria-hidden />;
}
