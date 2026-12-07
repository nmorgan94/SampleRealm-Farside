// Which controls are being touched: hovered, focused or turned. What each one sets is drawn over the picture while it's
// touched, and fades once it's let go
import { createContext, useContext, useSyncExternalStore, type FocusEvent, type PointerEvent } from 'react';
import { listenerSet } from '../backend.ts';

// After it's let go, held then faded over these
export const HOLD_MS = 500;
export const FADE_MS = 500;

// A turn by the wheel or the keys lets go after this
const TURN_MS = 700;

// What holds a control: it's touched while any of them does
type Reason = 'pointer' | 'focus' | 'turn';

interface Touch {
  reasons: Set<Reason>;
  // When the last of them let go
  at: number;
}

export function createTouches(clock = () => performance.now()) {
  const touches = new Map<string, Touch>();
  const turns = new Map<string, ReturnType<typeof setTimeout>>();
  const listeners = listenerSet<[]>();

  const set = (id: string, reason: Reason, on: boolean) => {
    const touch = touches.get(id) ?? { reasons: new Set<Reason>(), at: -Infinity };
    touches.set(id, touch);
    if (touch.reasons.has(reason) === on) return;
    const was = touch.reasons.size > 0;
    if (on) touch.reasons.add(reason);
    else touch.reasons.delete(reason);
    if (was === touch.reasons.size > 0) return;
    if (was) touch.at = clock();
    listeners.notify();
  };

  const turned = (id: string) => {
    set(id, 'turn', true);
    clearTimeout(turns.get(id));
    turns.set(id, setTimeout(() => set(id, 'turn', false), TURN_MS));
  };

  // 1 while touched, to 0 once let go. A still UI shows it whole until it would have faded half way
  const levelOf = ({ reasons, at }: Touch, now: number, still: boolean) => {
    if (reasons.size > 0) return 1;
    const fading = (now - at - HOLD_MS) / FADE_MS;
    if (still) return fading < 0.5 ? 1 : 0;
    return Math.min(1, Math.max(0, 1 - fading));
  };

  return {
    set,
    turned,
    touched: (id: string) => (touches.get(id)?.reasons.size ?? 0) > 0,
    level: (id: string, now: number, still: boolean) => {
      const touch = touches.get(id);
      return touch ? levelOf(touch, now, still) : 0;
    },
    // When a level of these next changes, while one is let go and not yet gone: after its hold, then in every frame
    nextChange: (ids: readonly string[], now: number, still: boolean) => {
      let next = Infinity;
      for (const id of ids) {
        const touch = touches.get(id);
        if (!touch || touch.reasons.size > 0) continue;
        const gone = touch.at + HOLD_MS + (still ? FADE_MS / 2 : FADE_MS);
        if (gone > now) next = Math.min(next, still ? gone : Math.max(now, touch.at + HOLD_MS));
      }
      return next;
    },
    onChange: listeners.add,
  };
}

export const TouchesContext = createContext(createTouches());

// For a control's element: what touches it
export function useTouch(id: string) {
  const touches = useContext(TouchesContext);

  return {
    onPointerEnter: () => touches.set(id, 'pointer', true),
    onPointerLeave: (e: PointerEvent) => e.buttons === 0 && touches.set(id, 'pointer', false),
    onLostPointerCapture: (e: PointerEvent) => {
      const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect();
      if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) touches.set(id, 'pointer', false);
    },
    onFocus: (e: FocusEvent) => e.target.matches(':focus-visible') && touches.set(id, 'focus', true),
    onBlur: () => touches.set(id, 'focus', false),
    onWheel: () => touches.turned(id),
    onKeyDown: () => touches.turned(id),
  };
}

// Whether it's touched now, for its own drawing
export function useTouched(id: string) {
  const touches = useContext(TouchesContext);
  return useSyncExternalStore(touches.onChange, () => touches.touched(id));
}
