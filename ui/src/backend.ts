import { listenerSet, type EditorBackend, type PluginBackend } from '@samplerealm/modules/backend.ts';
import { silentFrame, type SpectrumFrame } from './spectrumFrame.ts';

export * from '@samplerealm/modules/backend.ts';

export interface FarsideBackend extends PluginBackend {
  // The frame as it last came: a new one comes only when it has changed
  spectrum(): SpectrumFrame;
  onSpectrum(listener: () => void): () => void;
}

// Nothing heard until the first frame
export function spectrumFrames() {
  const listeners = listenerSet<[]>();
  let frame = silentFrame();

  return {
    spectrum: () => frame,
    send: (next: SpectrumFrame) => {
      frame = next;
      listeners.notify();
    },
    onSpectrum: listeners.add,
  };
}

export const valuesOf = <Id extends string>(ids: readonly Id[], valueOf: (id: Id) => number) =>
  Object.fromEntries(ids.map((id) => [id, valueOf(id)])) as Record<Id, number>;

export function subscribeAll(backend: Pick<EditorBackend, 'subscribe'>, ids: readonly string[], listener: () => void) {
  const stops = ids.map((id) => backend.subscribe(id, listener));
  return () => stops.forEach((stop) => stop());
}
