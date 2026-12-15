// This plugin's factory preset files in the demo. The rest is tested in SampleRealm-Modules
import { test } from 'node:test';
import { factoryPresetsSetEveryParameter, memoryStorage, presetFiles } from '@samplerealm/modules/testing/presets.ts';
import { workletBackend } from '../../src/demo/workletBackend.ts';
import { info } from '../engine.ts';

const factoryPresets = presetFiles(new URL('../../../Assets/Presets/', import.meta.url));

// As Tests/PresetTests.cpp
test('every factory preset sets every parameter in range, and loads unmodified', () =>
  factoryPresetsSetEveryParameter(workletBackend(info, { factoryPresets, storage: memoryStorage() }), info, factoryPresets));
