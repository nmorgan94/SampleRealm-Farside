// Along the picture's bottom: the spectrum with the filters' handles, and the duck's meter at its right. Drawn with the sound
import { useState } from 'react';
import { useStillUi } from '@samplerealm/modules/editor/motion.ts';
import { subscribeAll, valuesOf, type FarsideBackend } from '../backend.ts';
import type { DrawnTogether } from '../pacing.ts';
import { DUCK_GAIN } from '../spectrumFrame.ts';
import { useDrawnCanvas } from '../useDrawnCanvas.ts';
import { drawSpectrum, spectrumColours } from './drawing.ts';
import { createDuckMeter, DUCK_METER_WIDTH } from './duckMeter.ts';
import { createHandleHover, useFilterHandles } from './filterHandles.ts';
import { cutoffsOf } from './layout.ts';

const IDS = ['duck', 'highpassFreq', 'lowpassFreq'] as const;

const METER_GAP = 1;

interface SpectrumStripProps {
  backend: FarsideBackend;
  drawings: DrawnTogether;
  left: number;
  top: number;
  width: number;
  height: number;
}

export function SpectrumStrip({ backend, drawings, left, top, width, height }: SpectrumStripProps) {
  const still = useStillUi();
  const [hover] = useState(createHandleHover);
  const spectrumWidth = width - METER_GAP - DUCK_METER_WIDTH;
  const handles = useFilterHandles(backend, spectrumWidth, height, hover);

  const { canvas } = useDrawnCanvas(
    drawings,
    width,
    height,
    ({ context, clear, redraw, redrawAt }) => {
      const colours = spectrumColours(context, spectrumWidth, height);
      const meter = createDuckMeter(height);
      const stops = [subscribeAll(backend, IDS, redraw), backend.onSpectrum(redraw), hover.onChange(redraw)];

      return {
        draw: () => {
          const frame = backend.spectrum();
          const values = valuesOf(IDS, backend.getValue);
          const cutoffs = cutoffsOf(backend, values.highpassFreq, values.lowpassFreq);

          clear();
          drawSpectrum(context, frame, values, cutoffs, hover.near(), colours, spectrumWidth, height);
          context.translate(spectrumWidth + METER_GAP, 0);
          redrawAt(meter.draw(context, frame[DUCK_GAIN]!, values.duck, performance.now(), still));
        },
        stop: () => stops.forEach((stop) => stop()),
      };
    },
    [backend, still, hover]
  );

  return (
    <>
      <canvas
        ref={canvas}
        className="absolute touch-none"
        style={{ left, top, width, height, cursor: handles.cursor }}
        aria-hidden
        {...handles.pointer}
      />
      {handles.tip && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-[130%] rounded-[3px] bg-black/70 px-1.5 py-[3px] leading-none whitespace-nowrap text-fg"
          style={{ left: left + handles.tip.x, top: top + handles.tip.y, fontSize: 9 }}
        >
          {handles.tip.text}
        </div>
      )}
    </>
  );
}
