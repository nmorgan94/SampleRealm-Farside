#include <catch2/catch_test_macros.hpp>
#include <catch2/generators/catch_generators.hpp>

#include "TestHelpers.h"

// Only with PLUGIN_LICENSING=moonbase. The other tests run licensed
#if JUCE_MODULE_AVAILABLE_moonbase

using namespace TestHelpers;

namespace
{
    // Whether a sine comes out of a new processor as it went into the first channel, on every channel
    bool passesItsInput (const juce::AudioChannelSet& input)
    {
        AudioPluginAudioProcessor processor;
        REQUIRE (processor.setBusesLayout ({ { input }, { juce::AudioChannelSet::stereo() } }));
        processor.setRateAndBufferSizeDetails (sampleRate, blockSize);
        processor.prepareToPlay (sampleRate, blockSize);

        auto buffer = makeSineBuffer (2, blockSize, 440.0f, 0.5f);
        const auto sent = buffer;

        // Hosts leave whatever was there in a channel with no input
        for (int channel = input.size(); channel < 2; ++channel)
            juce::FloatVectorOperations::fill (buffer.getWritePointer (channel), 123.0f, blockSize);

        process (processor, buffer);

        for (int channel = 0; channel < 2; ++channel)
            for (int i = 0; i < blockSize; ++i)
                if (! juce::exactlyEqual (buffer.getSample (channel, i), sent.getSample (0, i)))
                    return false;

        return true;
    }
}

//==============================================================================
TEST_CASE ("The input is passed on untouched only without a licence", "[licence]")
{
    const juce::ScopedJuceInitialiser_GUI juceInitialiser;
    const auto input = GENERATE (juce::AudioChannelSet::stereo(), juce::AudioChannelSet::mono());

    CHECK_FALSE (passesItsInput (input));

    const Unlicensed unlicensed;

    CHECK (passesItsInput (input));
}

#endif
