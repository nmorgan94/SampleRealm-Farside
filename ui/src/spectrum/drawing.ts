// The wet signal's spectrum over the dry one's, with what the send's filters pass and their handles
import { SIDE_FADE } from '../eclipse/shader.ts';
import { centreOf, DRY_OFFSET, NUM_BANDS, WET_OFFSET, type SpectrumFrame } from '../spectrumFrame.ts';
import { filtersY, handlesOf, NEAR_RADIUS, TOP_INSET, yOf, type Cutoffs, type Handle } from './layout.ts';

const HANDLE_RADIUS = 3.5;

// Drawn smoother towards the highs, where the bands are busiest: twice through [k, 1 - 2k, k], k rising to this
const SMOOTHEST = 0.25;
const once = new Float32Array(NUM_BANDS);
const twice = new Float32Array(NUM_BANDS);

function smoothPass(from: ArrayLike<number>, start: number, into: Float32Array) {
  for (let band = 0; band < NUM_BANDS; band++) {
    const k = (SMOOTHEST * band) / (NUM_BANDS - 1);
    const below = from[start + Math.max(band - 1, 0)]!;
    const above = from[start + Math.min(band + 1, NUM_BANDS - 1)]!;
    into[band] = (1 - 2 * k) * from[start + band]! + k * (below + above);
  }
}

// Into the same array each time, as it's drawn in every frame
function smoothed(frame: SpectrumFrame, offset: number) {
  smoothPass(frame, offset, once);
  smoothPass(once, 0, twice);
  return twice;
}

// Onto the context's path, through the middle of each pair of points, bending at the points themselves
function traceCurve(context: CanvasRenderingContext2D, levels: Float32Array, width: number, height: number) {
  const xAt = (band: number) => (width * (band + 0.5)) / NUM_BANDS;
  let x = xAt(0);
  let y = yOf(levels[0]!, height);
  context.moveTo(0, y);
  context.lineTo(x, y);

  for (let band = 1; band < NUM_BANDS; band++) {
    const nextX = xAt(band);
    const nextY = yOf(levels[band]!, height);
    context.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
    x = nextX;
    y = nextY;
  }

  context.lineTo(width, y);
}

// Kept until the cutoffs or the size change
const filters = { key: '', path: new Path2D() };

function filtersCurve(cutoffs: Cutoffs, width: number, height: number) {
  const key = `${cutoffs.highpass} ${cutoffs.lowpass} ${width} ${height}`;
  if (key !== filters.key) {
    filters.key = key;
    filters.path = new Path2D();
    for (let band = 0; band < NUM_BANDS; band++) filters.path.lineTo((width * (band + 0.5)) / NUM_BANDS, filtersY(cutoffs, centreOf(band), height));
  }
  return filters.path;
}

const GUIDE_DASH = [2, 3];
const NO_DASH: number[] = [];

interface SpectrumColours {
  red: string;
  fg: string;
  background: string;
  wetFill: CanvasGradient;
  // A mask: the wet line fades out over its lowest part
  lineFade: CanvasGradient;
  filtersLine: CanvasGradient;
  ends: CanvasGradient;
}

// Each a gradient from the top down, so what lies along the bottom fades away
export function spectrumColours(context: CanvasRenderingContext2D, width: number, height: number): SpectrumColours {
  const style = getComputedStyle(context.canvas);
  // As the canvas writes it back, #rrggbb, to add an alpha to
  const token = (name: string) => {
    context.fillStyle = style.getPropertyValue(name).trim();
    return `${context.fillStyle}`;
  };
  const alpha = (colour: string, amount: number) => colour + Math.round(amount * 255).toString(16).padStart(2, '0');
  const downwards = (stops: [number, string][]) => {
    const gradient = context.createLinearGradient(0, TOP_INSET, 0, height);
    stops.forEach(([at, colour]) => gradient.addColorStop(at, colour));
    return gradient;
  };
  const red = token('--color-red');
  const fg = token('--color-fg');

  // The ends fade as the picture's sides do
  const ends = context.createLinearGradient(0, 0, width, 0);
  const fade = SIDE_FADE / width;
  ends.addColorStop(0, '#00000000');
  ends.addColorStop(fade, '#000000');
  ends.addColorStop(1 - fade, '#000000');
  ends.addColorStop(1, '#00000000');

  return {
    red,
    fg,
    background: token('--color-space'),
    wetFill: downwards([[0, alpha(red, 0.22)], [1, alpha(red, 0)]]),
    lineFade: downwards([[0, '#000000'], [0.6, '#000000'], [1, '#00000000']]),
    // Faint where it's flat at the top, clearest where the filters cut
    filtersLine: downwards([[0, alpha(fg, 0.06)], [0.13, alpha(fg, 0.42)], [0.85, alpha(fg, 0.3)], [1, alpha(fg, 0)]]),
    ends,
  };
}

// From the context's origin. `near` is the handle the pointer is on
export function drawSpectrum(
  context: CanvasRenderingContext2D,
  frame: SpectrumFrame,
  values: Record<Handle, number>,
  cutoffs: Cutoffs,
  near: Handle | null,
  colours: SpectrumColours,
  width: number,
  height: number
) {
  const fillUnder = (levels: Float32Array) => {
    context.beginPath();
    traceCurve(context, levels, width, height);
    context.lineTo(width, height);
    context.lineTo(0, height);
    context.closePath();
    context.fill();
  };

  // The wet line first, onto nothing, in a plain colour that a mask fades: a gradient stroke costs several times as
  // much. What lies under the line is drawn afterwards, beneath what's there
  const wet = smoothed(frame, WET_OFFSET);
  context.beginPath();
  traceCurve(context, wet, width, height);
  context.strokeStyle = colours.red;
  // A wide faint stroke under the line, for its glow
  context.globalAlpha = 0.14;
  context.lineWidth = 6;
  context.stroke();
  context.globalAlpha = 1;
  context.lineWidth = 1.8;
  context.stroke();
  context.globalCompositeOperation = 'destination-in';
  context.fillStyle = colours.lineFade;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'source-over';

  context.strokeStyle = colours.filtersLine;
  context.lineWidth = 1;
  context.stroke(filtersCurve(cutoffs, width, height));

  context.globalCompositeOperation = 'destination-over';
  context.fillStyle = colours.wetFill;
  fillUnder(wet);
  // The dry signal is a shape with no outline, to tell it from the filters' curve
  context.fillStyle = colours.fg;
  context.globalAlpha = 0.11;
  fillUnder(smoothed(frame, DRY_OFFSET));
  context.globalAlpha = 1;

  context.globalCompositeOperation = 'destination-in';
  context.fillStyle = colours.ends;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'source-over';

  // Dim until pointed at or dragged, then red, with a line down to where the cutoff falls
  for (const { id, x, y } of handlesOf(values, cutoffs, width, height)) {
    const shown = id === near;
    if (shown) {
      context.beginPath();
      context.moveTo(x, y + NEAR_RADIUS);
      context.lineTo(x, height);
      context.setLineDash(GUIDE_DASH);
      context.strokeStyle = colours.red;
      context.globalAlpha = 0.55;
      context.lineWidth = 1;
      context.stroke();
      context.setLineDash(NO_DASH);
      context.globalAlpha = 1;
    }
    context.beginPath();
    context.arc(x, y, shown ? NEAR_RADIUS : HANDLE_RADIUS, 0, 2 * Math.PI);
    context.fillStyle = shown ? colours.red : colours.background;
    context.fill();
    context.strokeStyle = shown ? colours.red : colours.fg;
    context.globalAlpha = shown ? 1 : 0.5;
    context.lineWidth = 1.3;
    context.stroke();
    context.globalAlpha = 1;
  }
}
