#pragma once

#include <array>
#include <juce_audio_basics/juce_audio_basics.h>
#include "Drive.h"

//==============================================================================
/** Hands the dry and the wet signals, each mixed to mono, and what each chunk measured from the audio thread
    to the spectrum display without locking. With no reader it fills up, and the rest is dropped. */
class SpectrumTap
{
public:
    static constexpr int capacity = 48000;

    // Pushes held at once: a quarter of a second, the longest the display waits, in chunks of 32 at 192 kHz
    static constexpr int levelsCapacity = 2048;

    /** What a chunk measured, or several together. */
    struct Levels
    {
        // The lowest gain the duck gave the wet signal
        float lowestDuckGain = 1.0f;

        // Each side's loudest echo, as it would be in the output without the duck
        float echoLeft = 0.0f, echoRight = 0.0f;

        Drive::Sums drive;

        void add (const Levels& other)
        {
            lowestDuckGain = std::min (lowestDuckGain, other.lowestDuckGain);
            echoLeft = std::max (echoLeft, other.echoLeft);
            echoRight = std::max (echoRight, other.echoRight);
            drive.add (other.drive);
        }
    };

    SpectrumTap() = default;

    void reset() noexcept
    {
        fifo.reset();
        levelsFifo.reset();
    }

    /** The next samples of each, in as many channels as the dry signal has, and what was measured over them. */
    void push (const juce::AudioBuffer<float>& dry, const juce::AudioBuffer<float>& wet, int numSamples, const Levels& measured) noexcept
    {
        const auto scope = fifo.write (numSamples);
        const auto numChannels = dry.getNumChannels();
        const auto gain = 1.0f / static_cast<float> (numChannels);

        const auto mix = [&] (int destination, const juce::AudioBuffer<float>& source, int fifoStart, int sourceStart, int length)
        {
            if (length == 0)
                return;

            samples.copyFrom (destination, fifoStart, source.getReadPointer (0, sourceStart), length, gain);

            for (int channel = 1; channel < numChannels; ++channel)
                samples.addFrom (destination, fifoStart, source, channel, sourceStart, length, gain);
        };

        for (const auto [destination, source] : { std::pair { 0, &dry }, std::pair { 1, &wet } })
        {
            mix (destination, *source, scope.startIndex1, 0, scope.blockSize1);
            mix (destination, *source, scope.startIndex2, scope.blockSize1, scope.blockSize2);
        }

        levelsFifo.write (1).forEach ([&] (int index) { levels[static_cast<size_t> (index)] = measured; });
    }

    /** Calls consume (const float* dry, const float* wet, int) with everything pushed since the last pull, in order. */
    template <typename Consume>
    void pull (Consume&& consume)
    {
        const auto scope = fifo.read (fifo.getNumReady());

        if (scope.blockSize1 > 0) consume (samples.getReadPointer (0, scope.startIndex1), samples.getReadPointer (1, scope.startIndex1), scope.blockSize1);
        if (scope.blockSize2 > 0) consume (samples.getReadPointer (0, scope.startIndex2), samples.getReadPointer (1, scope.startIndex2), scope.blockSize2);
    }

    /** Everything measured since the last call, together. */
    Levels readLevels() noexcept
    {
        Levels together;
        levelsFifo.read (levelsFifo.getNumReady()).forEach ([&] (int index) { together.add (levels[static_cast<size_t> (index)]); });
        return together;
    }

private:
    juce::AbstractFifo fifo { capacity };
    juce::AudioBuffer<float> samples { 2, capacity };

    juce::AbstractFifo levelsFifo { levelsCapacity };
    std::array<Levels, levelsCapacity> levels {};

    JUCE_DECLARE_NON_COPYABLE (SpectrumTap)
};
