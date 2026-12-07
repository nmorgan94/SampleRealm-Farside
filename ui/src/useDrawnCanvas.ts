// A canvas drawn with the others that move, in the one page update `drawings` makes for them all
import { useEffect, useRef, type DependencyList } from 'react';
import { usePixelRatio } from '@samplerealm/modules/editor/hooks.ts';
import type { DrawnTogether } from './pacing.ts';

export interface Surface {
  // In points, at the display's scale
  context: CanvasRenderingContext2D;
  // Before a drawing
  clear: () => void;
  // In the next frame that's due
  redraw: () => void;
  // At this time by performance.now(), or as redraw if it has passed. Never, at Infinity
  redrawAt: (time: number) => void;
}

interface Drawn {
  draw: () => void;
  // Ends what was set up
  stop?: () => void;
}

// `setUp` runs when the canvas is made, and again when its size, the display's scale or `deps` change
export function useDrawnCanvas(drawings: DrawnTogether, width: number, height: number, setUp: (surface: Surface) => Drawn, deps: DependencyList) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ratio = usePixelRatio();
  // Does nothing once the canvas has gone, for whatever still holds it
  const redraw = useRef(() => {});

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    element.width = width * ratio;
    element.height = height * ratio;
    let timer: number | undefined;

    const drawn = setUp({
      context,
      clear: () => {
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
      },
      redraw: () => redraw.current(),
      redrawAt: (time) => {
        if (time === Infinity) return;
        const wait = time - performance.now();
        if (wait <= 0) return redraw.current();
        window.clearTimeout(timer);
        timer = window.setTimeout(() => redraw.current(), wait);
      },
    });
    redraw.current = () => drawings.request(drawn.draw);
    redraw.current();

    return () => {
      drawn.stop?.();
      window.clearTimeout(timer);
      drawings.forget(drawn.draw);
      redraw.current = () => {};
    };
  }, [drawings, width, height, ratio, ...deps]);

  return { canvas, redraw: () => redraw.current() };
}
