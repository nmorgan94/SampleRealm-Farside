#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <samplerealm/SpectrumAnalyser.h>

//==============================================================================
/**
 * What the display shows at one moment, as one flat array of floats: the duck's gain, each side's echoes,
 * the drive's harmonics, the host's sample rate and tempo, then the wet signal's bands and the dry signal's,
 * in dB down to the display's bottom. SpectrumFrameSource
 * fills it; the editor only draws it. ui/src/spectrumFrame.ts has the same layout, and the display's scales.
 */
namespace SpectrumFrame
{
    inline constexpr int numBands = 96;

    // 1 with the wet signal untouched, down to 0: the lowest since the frame before
    inline constexpr int duckGain = 0;

    // The loudest echo on each side since the frame before, as gain, as it would be in the output without the duck
    inline constexpr int echoLeft = 1;
    inline constexpr int echoRight = 2;

    // How much of the send the drive turned into harmonics, in dB, held as the bands are
    inline constexpr int harmonicsDb = 3;

    // The host's: the reverbs' damping depends on the one, the synced delay's time on the other. 0 before they're known
    inline constexpr int sampleRate = 4;
    inline constexpr int bpm = 5;

    inline constexpr int wetOffset = 6;
    inline constexpr int dryOffset = wetOffset + numBands;
    inline constexpr int size = dryOffset + numBands;

    using Data = std::array<float, size>;
    using Analyser = SpectrumAnalyser<numBands>;

    inline constexpr float minHz = Analyser::minHz;

    // In dB after the analyser's tilt, which leaves music well under 0. A level under the bottom is the bottom, so changes
    // nobody can see aren't sent
    inline constexpr float bottomDb = -84.0f;

    // As low as the harmonics show
    inline constexpr float harmonicsBottomDb = -60.0f;

    // How fast the harmonics fall, as SpectrumAnalyser's bands do
    inline constexpr float fallDbPerSecond = 24.0f;

    inline constexpr int updateHz = 30;

    /** The frame with nothing heard. */
    constexpr Data silent (float rate = 0.0f, float tempo = 0.0f)
    {
        Data frame {};
        std::fill (frame.begin(), frame.end(), bottomDb);
        frame[duckGain] = 1.0f;
        frame[echoLeft] = frame[echoRight] = 0.0f;
        frame[harmonicsDb] = harmonicsBottomDb;
        frame[sampleRate] = rate;
        frame[bpm] = tempo;
        return frame;
    }
}
