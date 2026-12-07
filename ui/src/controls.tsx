// Farside's knob drawing, its knob, the reverb type's segments and the SYNC switch
import { useId } from 'react';
import { useParam } from '@samplerealm/modules/editor/hooks.ts';
import { arcPath, LabeledSlider, pointAt, ROTARY_END, ROTARY_START, rotaryAngle, type RotaryProps } from '@samplerealm/modules/editor/LabeledSlider.tsx';
import { formatValue } from '@samplerealm/modules/editor/params.ts';
import type { EditorBackend } from './backend.ts';
import { useTouch, useTouched } from './eclipse/touches.ts';

// A dark body lit from the top left, its ring red as far as it's turned: dim, so the picture is the brightest red, and
// bright while the knob is hovered or turned
export function EclipseRotary({ width, height, proportion }: RotaryProps) {
  const gradient = useId();
  const size = Math.min(width, height);
  const centre = size / 2;
  const radius = centre - 2;
  const angle = rotaryAngle(proportion);
  const [x1, y1] = pointAt(centre, centre, radius * 0.22, angle);
  const [x2, y2] = pointAt(centre, centre, radius - 7 * (size / 60), angle);

  return (
    <svg className="overflow-visible" width={size} height={size} aria-hidden>
      <defs>
        <radialGradient id={gradient} cx="0.4" cy="0.3">
          <stop stopColor="var(--color-knob)" />
          <stop offset="1" stopColor="var(--color-knob-edge)" />
        </radialGradient>
      </defs>
      <circle cx={centre} cy={centre} r={radius - 4} fill={`url(#${gradient})`} stroke="rgb(255 255 255 / 7%)" />
      <path d={arcPath(centre, centre, radius, ROTARY_START, ROTARY_END)} fill="none" stroke="rgb(255 255 255 / 9%)" strokeWidth={2} />
      {proportion > 0.004 && (
        <path
          className="opacity-45 group-hover:opacity-100 group-data-active:opacity-100"
          d={arcPath(centre, centre, radius, ROTARY_START, angle)}
          fill="none"
          stroke="var(--color-red)"
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      )}
      <path d={`M ${x1} ${y1} L ${x2} ${y2}`} stroke="var(--color-fg)" strokeWidth={2} strokeLinecap="round" />
    </svg>
  );
}

// 10 pixels of Orbitron
const NAME_HEIGHT = 12.5;
const NAME = 'whitespace-nowrap text-dim group-hover:text-fg';
const NAME_GAP = 22;

interface KnobProps {
  backend: EditorBackend;
  id: string;
  name: string;
  // Its centre
  x: number;
  y: number;
  size: number;
  // Its name's, and what takes the pointer
  width: number;
  unit?: string;
  // Under the knob, for its name: smaller in the header
  nameGap?: number;
  nameHeight?: number;
}

// The value in place of the name while it's hovered or turned, as in the other plugins
export function Knob({ backend, id, name, x, y, size, width, unit, nameGap = NAME_GAP, nameHeight = NAME_HEIGHT }: KnobProps) {
  const active = useTouched(id);
  const touch = useTouch(id);

  return (
    <div className="group absolute" style={{ left: x - width / 2, top: y - size / 2 }} data-active={active || undefined} {...touch}>
      <LabeledSlider
        backend={backend}
        id={id}
        label={name}
        unit={unit}
        width={width}
        height={size + nameGap}
        labelHeight={nameGap}
        nameHeight={nameHeight}
        labelClassName={NAME}
        pixelsForFullDrag={180}
        rotary={EclipseRotary}
        valueOnHover
      />
    </div>
  );
}

// Every choice side by side, the one picked outlined in red
export function Segments({ backend, id, left, top, width }: { backend: EditorBackend; id: string; left: number; top: number; width: number }) {
  const { value, commit, param } = useParam(backend, id);
  const touch = useTouch(id);

  return (
    <div className="absolute flex gap-0.5" style={{ left, top, width }} role="group" aria-label={param.name} {...touch}>
      {param.choices.map((_, choice) => (
        <button
          key={choice}
          type="button"
          className={`h-6.5 flex-1 cursor-pointer rounded-[3px] border text-[9px] leading-none uppercase ${
            choice === value ? 'border-red bg-red/10 text-fg' : 'border-transparent text-dim hover:text-fg'
          }`}
          aria-pressed={choice === value}
          onClick={() => commit(choice)}
        >
          {formatValue(param, choice)}
        </button>
      ))}
    </div>
  );
}

// Text that's red while on. Centred on x
export function Toggle({ backend, id, text, x, y }: { backend: EditorBackend; id: string; text: string; x: number; y: number }) {
  const { value, commit, param } = useParam(backend, id);
  const on = value >= 0.5;
  const touch = useTouch(id);

  return (
    <button
      type="button"
      className={`absolute h-5 -translate-x-1/2 cursor-pointer px-1.5 text-[9px] leading-none ${on ? 'text-red' : 'text-dim hover:text-fg'}`}
      style={{ left: x, top: y }}
      aria-label={param.name}
      aria-pressed={on}
      onClick={() => commit(on ? 0 : 1)}
      {...touch}
    >
      {text}
    </button>
  );
}
