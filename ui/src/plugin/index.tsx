import { getNativeFunction } from '@juce-framework/webview';
import { createRoot } from 'react-dom/client';
import { onEvent, pluginBackend } from '@samplerealm/modules/plugin/pluginBackend.ts';
import { spectrumFrames, type FarsideBackend } from '../backend.ts';
import { Editor } from '../Editor.tsx';
import { decodeFrame } from '../spectrumFrame.ts';
import './styles.css';

// As createEditor sends it in Source/PluginProcessor.cpp, when it changes. The first went before this page had loaded,
// so it's asked for as it stands
const frames = spectrumFrames();
onEvent<string>('spectrum', (frame) => frames.send(decodeFrame(frame)));
void getNativeFunction('spectrum')().then((frame: unknown) => typeof frame === 'string' && frames.send(decodeFrame(frame)));

const farsideBackend = (): FarsideBackend => ({ ...pluginBackend(), spectrum: frames.spectrum, onSpectrum: frames.onSpectrum });

const root = createRoot(document.getElementById('root')!);

try {
  root.render(<Editor backend={farsideBackend()} />);
} catch (error) {
  console.error(error);
  root.render(<pre className="p-5 text-fg">{`The editor couldn't connect to the plugin.\n${error}`}</pre>);
}
