#include <catch2/catch_test_macros.hpp>
#include <catch2/generators/catch_generators.hpp>
#include <catch2/matchers/catch_matchers_floating_point.hpp>

#include "TestHelpers.h"

using namespace TestHelpers;
using Catch::Matchers::WithinAbs;

//==============================================================================
// What hosts and saved sessions see. Change it only on purpose
TEST_CASE_METHOD (ProcessorFixture, "Parameters match the snapshot hosts rely on", "[parameters]")
{
    parametersMatch (processor, {
        { "roomSize",       1, "Room Size",       "",  0.0f,     1.0f, 0.01f, 1.0f,    0.8f, { "0.00", "0.50", "1.00" } },
        { "damping",        1, "Damping",         "",  0.0f,     1.0f, 0.01f, 1.0f,    0.8f, { "0.00", "0.50", "1.00" } },
        { "width",          1, "Width",           "",  0.0f,     1.0f, 0.01f, 1.0f,    0.5f, { "0.00", "0.50", "1.00" } },
        { "mix",            1, "Mix",             "",  0.0f,     1.0f, 0.01f, 1.0f,    0.5f, { "0.00", "0.50", "1.00" } },
        { "highpassFreq",   1, "Highpass Freq",   "", 20.0f,  5000.0f,  1.0f, 0.4f, 250.0f,  { "20", "900", "5000" } },
        { "lowpassFreq",    1, "Lowpass Freq",    "", 500.0f, 20000.0f, 1.0f, 0.4f, 20000.0f, { "500", "3947", "20000" } },
        { "drive",          1, "Drive",           "",  0.0f,     1.0f, 0.01f, 1.0f,    0.0f, { "0.00", "0.50", "1.00" } },
        { "delaySync",      1, "Delay Sync",      "",  0.0f,     1.0f,  1.0f, 1.0f,    1.0f, { "Off", "On", "On" } },
        { "delayNote",      1, "Delay Note",      "",  0.0f,     6.0f,  1.0f, 1.0f,    4.0f, { "1/16", "1/8D", "1/2" } },
        { "delayTime",      1, "Delay Time",      "", 10.0f,  2000.0f,  1.0f, 0.5f,  375.0f, { "10", "508", "2000" } },
        { "delayFeedback",  1, "Delay Feedback",  "",  0.0f,    0.95f, 0.01f, 1.0f,   0.35f, { "0.00", "0.48", "0.95" } },
        { "delayLevel",     1, "Delay Level",     "",  0.0f,     1.0f, 0.01f, 1.0f,    0.0f, { "0.00", "0.50", "1.00" } },
        { "duck",           1, "Duck",            "",  0.0f,     1.0f, 0.01f, 1.0f,    0.0f, { "0.00", "0.50", "1.00" } },
        { "outputGain",     1, "Output Gain",     "", -24.0f,   12.0f,  0.1f, 1.0f,    0.0f, { "-24.0", "-6.0", "12.0" } },
        { "reverbType",     1, "Reverb Type",     "",  0.0f,     2.0f,  1.0f, 1.0f,    0.0f, { "Classic", "Plate", "Hall" }, false },
        { "preDelay",       1, "Pre-Delay",       "",  0.0f,   250.0f,  1.0f, 0.5f,    0.0f, { "0", "63", "250" } },
    });
}

//==============================================================================
TEST_CASE_METHOD (ProcessorFixture, "Output stays finite for any block size, input and parameter setting", "[dsp]")
{
    const auto numSamples = GENERATE (1, 64, blockSize);

    // Silence, denormals, full scale and very loud
    const auto amplitude = GENERATE (0.0f, 1.0e-40f, 1.0f, 1000.0f);

    CAPTURE (numSamples, amplitude);

    // The drive, the delay at its longest feedback and the duck: all off, then all the way up
    const auto extras = GENERATE (0.0f, 1.0f);
    setParameter (processor, ParameterSpecs::drive.id, extras);
    setParameter (processor, ParameterSpecs::delayLevel.id, extras);
    setParameter (processor, ParameterSpecs::delayFeedback.id, extras * ParameterSpecs::delayFeedback.max);
    setParameter (processor, ParameterSpecs::duck.id, extras);
    CAPTURE (extras);

    // Sweeps the send path across its range between blocks, as host automation would
    for (const auto highpassFreq : { 20.0f, 1000.0f, 5000.0f })
    {
        for (const auto mix : { 0.0f, 0.5f, 1.0f })
        {
            CAPTURE (highpassFreq, mix);

            setParameter (processor, ParameterSpecs::highpassFreq.id, highpassFreq);
            setParameter (processor, ParameterSpecs::mix.id, mix);

            auto buffer = makeSineBuffer (2, numSamples, 440.0f, amplitude);
            process (processor, buffer);

            CHECK (allSamplesFinite (buffer));
        }
    }
}

//==============================================================================
TEST_CASE_METHOD (ProcessorFixture, "Mono or stereo out is supported, from as many channels or from mono", "[buses]")
{
    using Set = juce::AudioChannelSet;

    // Each layout is { { input bus }, { output bus } }
    CHECK (processor.isBusesLayoutSupported ({ { Set::mono() },   { Set::mono() } }));
    CHECK (processor.isBusesLayoutSupported ({ { Set::stereo() }, { Set::stereo() } }));

    CHECK (processor.isBusesLayoutSupported ({ { Set::mono() },   { Set::stereo() } }));

    CHECK_FALSE (processor.isBusesLayoutSupported ({ { Set::stereo() }, { Set::mono() } }));
    CHECK_FALSE (processor.isBusesLayoutSupported ({ { Set::create5point1() }, { Set::create5point1() } }));
}

TEST_CASE_METHOD (ProcessorFixture, "A mono track into stereo gets its input on both sides, even when prepared with no block", "[buses]")
{
    using Set = juce::AudioChannelSet;
    const auto preparedBlock = GENERATE (blockSize, 0);
    CAPTURE (preparedBlock);

    AudioPluginAudioProcessor monoIntoStereo;
    REQUIRE (monoIntoStereo.setBusesLayout ({ { Set::mono() }, { Set::stereo() } }));
    monoIntoStereo.setRateAndBufferSizeDetails (sampleRate, preparedBlock);
    monoIntoStereo.prepareToPlay (sampleRate, preparedBlock);
    setParameter (monoIntoStereo, ParameterSpecs::mix.id, 0.0f);

    // Hosts leave whatever was there in the second channel
    auto buffer = makeSineBuffer (2, blockSize, 440.0f, 0.5f);
    const auto input = buffer;
    juce::FloatVectorOperations::fill (buffer.getWritePointer (1), 123.0f, blockSize);
    process (monoIntoStereo, buffer);

    for (int channel = 0; channel < 2; ++channel)
        for (int i = 0; i < blockSize; ++i)
            REQUIRE (juce::exactlyEqual (buffer.getSample (channel, i), input.getSample (0, i)));
}

TEST_CASE_METHOD (ProcessorFixture, "The tail of a synced delay is at the host's last tempo", "[tail]")
{
    struct PlayHead : juce::AudioPlayHead
    {
        juce::Optional<PositionInfo> getPosition() const override
        {
            PositionInfo info;
            info.setBpm (60.0);
            return info;
        }
    };

    setParameter (processor, ParameterSpecs::delaySync.id, 1.0f);
    setParameter (processor, ParameterSpecs::delayNote.id, 4.0f);
    setParameter (processor, ParameterSpecs::delayFeedback.id, 0.0f);
    setParameter (processor, ParameterSpecs::delayLevel.id, 1.0f);
    const auto atTheDefaultTempo = processor.getTailLengthSeconds();

    PlayHead playHead;
    processor.setPlayHead (&playHead);
    auto buffer = makeSineBuffer (2, blockSize, 440.0f, 0.5f);
    process (processor, buffer);
    processor.setPlayHead (nullptr);

    // One quarter note, at 60 BPM and at the transport's 174
    CHECK_THAT (processor.getTailLengthSeconds() - atTheDefaultTempo, WithinAbs (1.0 - 60.0 / Transport().bpm, 1.0e-6));
}

//==============================================================================
// As pluginval checks it
TEST_CASE_METHOD (ProcessorFixture, "State puts each parameter back where a host left it", "[state]")
{
    juce::Random random (1);

    const auto hostSets = [&random] (juce::AudioProcessorParameter& parameter)
    {
        const auto value = random.nextFloat();
        parameter.setValue (value);
        parameter.sendValueChangedMessageToListeners (value);
    };

    for (auto* parameter : processor.getParameters())
        hostSets (*parameter);

    juce::MemoryBlock state;
    processor.getStateInformation (state);

    for (auto* parameter : processor.getParameters())
    {
        if (! parameter->isAutomatable())
            continue;

        const auto original = parameter->getValue();
        hostSets (*parameter);
        processor.setStateInformation (state.getData(), static_cast<int> (state.getSize()));

        INFO (parameter->getName (64));
        CHECK_THAT (parameter->getValue(), WithinAbs (original, 0.1));
    }
}

TEST_CASE_METHOD (ProcessorFixture, "Invalid state is ignored", "[state]")
{
    invalidStateIsIgnored (processor);
}
