// The filters' handles on the spectrum: a press near one drags its cutoff along the filters' curve
import { useRef, useSyncExternalStore, type MouseEvent, type PointerEvent } from 'react';
import { useParam } from '@samplerealm/modules/editor/hooks.ts';
import { formatValue, snap } from '@samplerealm/modules/editor/params.ts';
import { listenerSet, type FarsideBackend } from '../backend.ts';
import { cutoffsOf, handlesOf, hzAt, type Handle } from './layout.ts';

// How close to a handle a press takes it
const REACH = { x: 14, y: 28 };

// The handle the pointer is on, which is drawn bigger
export function createHandleHover() {
  let near: Handle | null = null;
  const listeners = listenerSet<[]>();

  return {
    near: () => near,
    set: (next: Handle | null) => {
      if (next === near) return;
      near = next;
      listeners.notify();
    },
    onChange: listeners.add,
  };
}

export type HandleHover = ReturnType<typeof createHandleHover>;

// For the element the spectrum is drawn on, which is `width` wide from that element's left and as tall as it: what that
// element does with the pointer, its cursor, and what to say beside the handle the pointer is on. An element of their
// own over the spectrum costs WebKit a few percent of a core while the spectrum moves
export function useFilterHandles(backend: FarsideBackend, width: number, height: number, hover: HandleHover) {
  const highpass = useParam(backend, 'highpassFreq');
  const lowpass = useParam(backend, 'lowpassFreq');
  const params = { highpassFreq: highpass, lowpassFreq: lowpass };
  const values = { highpassFreq: highpass.value, lowpassFreq: lowpass.value };
  const handles = handlesOf(values, cutoffsOf(backend, highpass.value, lowpass.value), width, height);
  const near = useSyncExternalStore(hover.onChange, hover.near);
  const dragging = useRef<Handle | null>(null);

  // In the spectrum's points, however the page is scaled
  const local = (e: MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const scale = box.height / height;
    return { x: (e.clientX - box.left) / scale, y: (e.clientY - box.top) / scale };
  };

  const find = ({ x, y }: { x: number; y: number }) =>
    (x <= width && handles.find((handle) => Math.abs(x - handle.x) < REACH.x && Math.abs(y - handle.y) < REACH.y)?.id) || null;

  // However the drag ends: let go, cancelled, or the pointer taken away
  const end = (e: PointerEvent) => {
    const id = dragging.current;
    if (!id) return;
    dragging.current = null;
    backend.endGesture(id);
    hover.set(find(local(e)));
  };

  const tipped = handles.find((handle) => handle.id === near);

  return {
    cursor: near ? 'ew-resize' : undefined,
    pointer: {
      onPointerDown: (e: PointerEvent) => {
        const id = find(local(e));
        if (e.button !== 0 || !id) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = id;
        backend.beginGesture(id);
        hover.set(id);
      },
      onPointerMove: (e: PointerEvent) => {
        // A release that was never heard
        if (dragging.current && e.buttons === 0) end(e);
        const at = local(e);
        const id = dragging.current;
        if (!id) return hover.set(find(at));
        const { param, set } = params[id];
        const next = snap(param, hzAt(at.x, width));
        if (next !== values[id]) set(next);
      },
      onPointerUp: end,
      onPointerCancel: end,
      onLostPointerCapture: end,
      onPointerLeave: () => {
        if (!dragging.current) hover.set(null);
      },
      onDoubleClick: (e: MouseEvent) => {
        const id = find(local(e));
        if (id) params[id].commit(params[id].param.defaultValue);
      },
    },
    // Over the handle, kept inside the spectrum's ends
    tip: tipped && {
      x: Math.min(Math.max(tipped.x, 40), width - 40),
      y: tipped.y,
      text: `${tipped.id === 'highpassFreq' ? 'HP' : 'LP'} ${formatValue(params[tipped.id].param, values[tipped.id])} Hz`,
    },
  };
}
