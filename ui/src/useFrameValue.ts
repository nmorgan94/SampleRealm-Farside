// One of the frame's values, such as the host's tempo: the component is drawn again only when it changes
import { useSyncExternalStore } from 'react';
import type { FarsideBackend } from './backend.ts';

export const useFrameValue = (backend: FarsideBackend, index: number) =>
  useSyncExternalStore(backend.onSpectrum, () => backend.spectrum()[index]!);
