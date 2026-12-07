#pragma once

#include "SpectrumTap.h"
#include "../shared/SpectrumFrame.h"

//==============================================================================
/** Turns what SpectrumTap collects into the frame the display draws. One thread uses it. */
class SpectrumFrameSource
{
public:
    // After a longer gap, as while an editor was closed, what the tap holds is too old to show
    static constexpr double maxSeconds = 0.25;

    // With no audio for this long the host has stopped. Longer than any block it might send
    static constexpr double idleSeconds = 1.0;

    /** Reads the tap and moves the display on by a time, at the host's sample rate and tempo. Returns true when getFrame() has changed. */
    bool update (SpectrumTap& tap, double seconds, double sampleRate, double bpm)
    {
        const auto last = frame;
        frame[SpectrumFrame::bpm] = static_cast<float> (bpm);

        if (seconds > maxSeconds)
            discard (tap);

        if (sampleRate <= 0.0)
        {
            discard (tap);
            rate = 0.0;
            frame = SpectrumFrame::silent (0.0f, static_cast<float> (bpm));
            return frame != last;
        }

        if (! juce::exactlyEqual (sampleRate, rate))
        {
            // The first frame, or the first at a new rate
            discard (tap);
            rate = sampleRate;
            wet.setSampleRate (rate);
            dry.setSampleRate (rate);
            frame[SpectrumFrame::sampleRate] = static_cast<float> (rate);
        }

        seconds = std::clamp (seconds, 0.0, maxSeconds);
        auto heard = false;

        tap.pull ([&] (const float* drySamples, const float* wetSamples, int numSamples)
        {
            dry.push (drySamples, numSamples);
            wet.push (wetSamples, numSamples);
            heard = true;
        });

        idleFor = heard ? 0.0 : idleFor + seconds;

        auto harmonicsDb = SpectrumFrame::harmonicsBottomDb;

        if (heard)
        {
            const auto levels = tap.readLevels();
            frame[SpectrumFrame::duckGain] = levels.lowestDuckGain;
            frame[SpectrumFrame::echoLeft] = audible (levels.echoLeft);
            frame[SpectrumFrame::echoRight] = audible (levels.echoRight);
            harmonicsDb = static_cast<float> (20.0 * std::log10 (std::max (levels.drive.harmonics(), 1.0e-9)));
        }

        const auto fallen = frame[SpectrumFrame::harmonicsDb] - SpectrumFrame::fallDbPerSecond * static_cast<float> (seconds);
        frame[SpectrumFrame::harmonicsDb] = std::max ({ harmonicsDb, fallen, SpectrumFrame::harmonicsBottomDb });

        // The host has stopped sending audio, so everything falls away as if through silence
        if (idleFor > idleSeconds)
        {
            frame[SpectrumFrame::duckGain] = 1.0f;
            frame[SpectrumFrame::echoLeft] = frame[SpectrumFrame::echoRight] = 0.0f;
            const std::array<float, 512> silence {};
            const auto numSamples = std::min (juce::roundToInt (seconds * rate), static_cast<int> (silence.size()));
            dry.push (silence.data(), numSamples);
            wet.push (silence.data(), numSamples);
        }

        wet.update (seconds);
        dry.update (seconds);

        const auto shown = [] (float db) { return std::max (db, SpectrumFrame::bottomDb); };
        std::transform (wet.getBands().begin(), wet.getBands().end(), frame.begin() + SpectrumFrame::wetOffset, shown);
        std::transform (dry.getBands().begin(), dry.getBands().end(), frame.begin() + SpectrumFrame::dryOffset, shown);
        return frame != last;
    }

    const SpectrumFrame::Data& getFrame() const noexcept   { return frame; }

private:
    static void discard (SpectrumTap& tap)
    {
        tap.pull ([] (const float*, const float*, int) {});
        tap.readLevels();
    }

    // Under the display's bottom is nothing, so changes nobody can see aren't sent
    static float audible (float gain)
    {
        return gain < juce::Decibels::decibelsToGain (SpectrumFrame::bottomDb) ? 0.0f : gain;
    }

    SpectrumFrame::Analyser wet, dry;
    double rate = 0.0;
    double idleFor = 0.0;
    SpectrumFrame::Data frame = SpectrumFrame::silent();
};
