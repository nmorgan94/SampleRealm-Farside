// The output meter, its bars filled on a canvas drawn with the spectrum
import { useRef } from 'react';
import { LevelMeter } from '@samplerealm/modules/editor/LevelMeter.tsx';
import type { FarsideBackend } from './backend.ts';
import type { DrawnTogether } from './pacing.ts';
import { useDrawnCanvas } from './useDrawnCanvas.ts';

interface MeterProps {
  backend: FarsideBackend;
  drawings: DrawnTogether;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function Meter({ backend, drawings, x, y, width, height }: MeterProps) {
  // The shared meter's, as it last gave it
  const paint = useRef<(context: CanvasRenderingContext2D) => void>(undefined);

  const { canvas, redraw } = useDrawnCanvas(
    drawings,
    width,
    height,
    ({ context, clear }) => ({
      draw: () => {
        clear();
        paint.current?.(context);
      },
    }),
    []
  );

  return (
    <>
      <LevelMeter
        backend={backend}
        x={x}
        y={y}
        width={width}
        height={height}
        onPaint={(next) => {
          paint.current = next;
          redraw();
        }}
      />
      <canvas ref={canvas} className="pointer-events-none absolute" style={{ left: x, top: y, width, height }} aria-hidden />
    </>
  );
}
