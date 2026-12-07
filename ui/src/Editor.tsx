// The editor, in the plugin's WebView and in the demo: the sound comes in on the left (the send, then the echoes), through
// the space in the middle, and out on the right (the reverb, then the duck and the mix)
import { memo, useEffect, useState } from 'react';
import { EditorRootContext } from '@samplerealm/modules/editor/editorRoot.ts';
import { HeaderBar, type HeaderLayout } from '@samplerealm/modules/editor/HeaderBar.tsx';
import { PREFERRED_WIDTH } from '@samplerealm/modules/editor/LevelMeter.tsx';
import { LOW_POWER_TICKS_PER_DRAW, useLowPowerUi } from '@samplerealm/modules/editor/lowPower.ts';
import { useManual } from '@samplerealm/modules/editor/ManualOverlay.tsx';
import { usePrompt } from '@samplerealm/modules/editor/PromptOverlay.tsx';
import manualText from '../../Assets/Manual.md?raw';
import type { FarsideBackend } from './backend.ts';
import { Knob } from './controls.tsx';
import { EclipsePicture } from './eclipse/EclipsePicture.tsx';
import { Labels } from './eclipse/Labels.tsx';
import { PICTURE_HEIGHT, PICTURE_WIDTH } from './eclipse/shader.ts';
import { createTouches, TouchesContext } from './eclipse/touches.ts';
import { Meter } from './Meter.tsx';
import { drawnTogether } from './pacing.ts';
import { DelayPanel, OutputPanel, PANEL_WIDTH, ReverbPanel, SendPanel, SHORT_PANEL } from './panels.tsx';
import { SpectrumStrip } from './spectrum/SpectrumStrip.tsx';
import { UPDATE_HZ } from './spectrumFrame.ts';

export const EDITOR_WIDTH = 860;
export const EDITOR_HEIGHT = 520;

// The output gain and the meter beside it, in the header's meter slot
const GAIN_WIDTH = 48;
const GAIN_NAME_GAP = 12;
const GAIN_NAME_HEIGHT = 10;
const GAIN_GAP = 4;
const METER_INSET = 2;

const METER_SLOT = GAIN_WIDTH + GAIN_GAP + PREFERRED_WIDTH;

// The preset bar and menu over the picture: the title's slot as wide as the meter's centres them on it
const HEADER_LAYOUT: HeaderLayout = {
  height: 52,
  edge: 14,
  titleWidth: METER_SLOT,
  titleHeight: 16,
  gap: 196,
  controlsHeight: 26,
  meterWidth: METER_SLOT,
  meterInset: 8,
};

// A column of panels each side of the picture, the ones on the right mirroring those on the left: a short one and a tall
// one, so the knobs along the bottom line up
const MARGIN = 8;
const PICTURE = { left: MARGIN + PANEL_WIDTH + MARGIN, top: HEADER_LAYOUT.height };
// Along the picture's bottom
const SPECTRUM_HEIGHT = 96;
const LEFT = MARGIN;
const RIGHT = PICTURE.left + PICTURE_WIDTH + MARGIN;
const TOP = HEADER_LAYOUT.height + 4;
const TALL_PANEL = EDITOR_HEIGHT - MARGIN - TOP - SHORT_PANEL - MARGIN;

function Title() {
  return (
    <h1 className="absolute flex items-baseline whitespace-nowrap text-fg" style={{ left: 22, top: 17, height: 18 }}>
      <span className="mr-2 text-[10px] text-dim">SampleRealm</span>
      <span className="text-base font-bold">FARSIDE</span>
    </h1>
  );
}

// What moves with the sound: the picture, its labels, the strips and the meter, so the page is updated once for all of them
function useDrawnTogether() {
  const interval = (1000 * (useLowPowerUi() ? LOW_POWER_TICKS_PER_DRAW : 1)) / UPDATE_HZ;
  const [drawings] = useState(() => drawnTogether(interval));

  useEffect(() => {
    drawings.start(interval);
    return () => drawings.stop();
  }, [drawings, interval]);

  return drawings;
}

export const Editor = memo(function Editor({ backend }: { backend: FarsideBackend }) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const { prompt, overlay } = usePrompt();
  const manual = useManual(manualText);
  const drawings = useDrawnTogether();
  const [touches] = useState(createTouches);

  return (
    <EditorRootContext.Provider value={root}>
      <TouchesContext.Provider value={touches}>
        <div
          ref={setRoot}
          className="relative overflow-hidden bg-space select-none"
          style={{ width: EDITOR_WIDTH, height: EDITOR_HEIGHT }}
          // A text box keeps the browser's menu
          onContextMenu={(e) => e.target instanceof HTMLInputElement || e.preventDefault()}
        >
          <EclipsePicture backend={backend} drawings={drawings} left={PICTURE.left} top={PICTURE.top} />
          <Labels backend={backend} drawings={drawings} left={PICTURE.left} top={PICTURE.top} />
          <SpectrumStrip
            backend={backend}
            drawings={drawings}
            left={PICTURE.left}
            top={PICTURE.top + PICTURE_HEIGHT - SPECTRUM_HEIGHT}
            width={PICTURE_WIDTH}
            height={SPECTRUM_HEIGHT}
          />

          <SendPanel backend={backend} left={LEFT} top={TOP} />
          <DelayPanel backend={backend} drawings={drawings} left={LEFT} top={TOP + SHORT_PANEL + MARGIN} height={TALL_PANEL} />
          <ReverbPanel backend={backend} left={RIGHT} top={TOP} height={TALL_PANEL} />
          <OutputPanel backend={backend} left={RIGHT} top={TOP + TALL_PANEL + MARGIN} />

          <HeaderBar
            title={Title}
            width={EDITOR_WIDTH}
            layout={HEADER_LAYOUT}
            backend={backend}
            prompt={prompt}
            showManual={manual.showManual}
            meter={({ left, top, width, height }) => (
              <>
                <Knob
                  backend={backend}
                  id="outputGain"
                  name="Gain"
                  unit="dB"
                  x={left + GAIN_WIDTH / 2}
                  y={top + (height - GAIN_NAME_GAP) / 2}
                  size={height - GAIN_NAME_GAP}
                  width={GAIN_WIDTH}
                  nameGap={GAIN_NAME_GAP}
                  nameHeight={GAIN_NAME_HEIGHT}
                />
                <Meter
                  backend={backend}
                  drawings={drawings}
                  x={left + width - PREFERRED_WIDTH}
                  y={top + METER_INSET}
                  width={PREFERRED_WIDTH}
                  height={height - 2 * METER_INSET}
                />
              </>
            )}
          />
          {overlay}
          {manual.overlay}
        </div>
      </TouchesContext.Provider>
    </EditorRootContext.Provider>
  );
});
