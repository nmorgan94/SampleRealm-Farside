// The picture between the controls, drawn from the frame and the settings
import { memo, useMemo } from 'react';
import { useParam, usePixelRatio } from '@samplerealm/modules/editor/hooks.ts';
import { useStillUi } from '@samplerealm/modules/editor/motion.ts';
import { ShaderCanvas, type OnChange, type Uniforms, type UniformValue } from '@samplerealm/modules/editor/ShaderCanvas.tsx';
import { subscribeAll, valuesOf, type FarsideBackend } from '../backend.ts';
import type { DrawnTogether } from '../pacing.ts';
import { SAMPLE_RATE } from '../spectrumFrame.ts';
import { useFrameValue } from '../useFrameValue.ts';
import { createBead } from './bead.ts';
import { eclipseUniforms, SETTING_IDS, stillUniforms } from './scene.ts';
import { PICTURE_FRAGMENT, PICTURE_HEIGHT, PICTURE_MESH, PICTURE_WIDTH } from './shader.ts';

// It's soft enough to be drawn a little coarser than a Retina screen, with about half the pixels
const MAX_PIXEL_RATIO = 1.5;

const same = (a: UniformValue, b: UniformValue | undefined) => {
  if (typeof a === 'number' || typeof b === 'number' || b === undefined) return a === b;
  if (!('length' in a) || !('length' in b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

// Compared in every frame, so without making anything
function sameUniforms(a: Uniforms, b: Uniforms | null) {
  if (!b) return false;
  for (const name in a) if (!same(a[name]!, b[name])) return false;
  return true;
}

function createEclipse(backend: FarsideBackend, drawings: DrawnTogether) {
  let drawn: Uniforms | null = null;
  const bead = createBead();

  const uniforms = (): Uniforms | null => {
    // The labels, the strips and the meter, in this page update
    drawings.drawNow();
    const next = eclipseUniforms(valuesOf(SETTING_IDS, backend.getValue), backend.spectrum(), bead, performance.now());
    if (sameUniforms(next, drawn)) return null;
    drawn = next;
    return next;
  };

  // Called only while it animates: in Low power UI, or without WebGL, the rest keep their own pacing
  const onChange: OnChange = (listener) => {
    const stops = [subscribeAll(backend, SETTING_IDS, listener), drawings.follow(listener), backend.onSpectrum(listener)];
    return () => stops.forEach((stop) => stop());
  };

  return { uniforms, onChange };
}

interface EclipsePictureProps {
  backend: FarsideBackend;
  drawings: DrawnTogether;
  left: number;
  top: number;
}

// Only a UI that keeps still shows the still frame
const NO_UNIFORMS: Uniforms = {};

export const EclipsePicture = memo(function EclipsePicture({ backend, drawings, left, top }: EclipsePictureProps) {
  const eclipse = useMemo(() => createEclipse(backend, drawings), [backend, drawings]);
  const settings = valuesOf(SETTING_IDS, (id) => useParam(backend, id).value);
  const sampleRate = useFrameValue(backend, SAMPLE_RATE);
  const still = useStillUi();
  const shrink = Math.min(1, MAX_PIXEL_RATIO / usePixelRatio());

  return (
    <div className="absolute overflow-hidden" style={{ left, top, width: PICTURE_WIDTH, height: PICTURE_HEIGHT }}>
      <div className="absolute top-0 left-0 origin-top-left" style={{ transform: `scale(${1 / shrink})` }}>
        <ShaderCanvas
          className="block"
          width={PICTURE_WIDTH * shrink}
          height={PICTURE_HEIGHT * shrink}
          mesh={PICTURE_MESH}
          fragment={PICTURE_FRAGMENT}
          uniforms={eclipse.uniforms}
          onChange={eclipse.onChange}
          restingUniforms={still ? stillUniforms(settings, sampleRate) : NO_UNIFORMS}
        />
      </div>
    </div>
  );
});
