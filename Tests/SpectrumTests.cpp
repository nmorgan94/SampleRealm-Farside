#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_floating_point.hpp>

#include "TestHelpers.h"
#include "dsp/Effect.h"
#include "dsp/SpectrumFrameSource.h"

using namespace TestHelpers;
using Catch::Matchers::WithinAbs;

//==============================================================================
TEST_CASE_METHOD (ProcessorFixture, "The spectrum tap gets the dry and wet signals as they are in the output, mixed to mono", "[spectrum]")
{
    struct Pulled { std::vector<float> dry, wet; };

    auto pulled = [this]
    {
        Pulled samples;

        processor.getSpectrumTap().pull ([&] (const float* dry, const float* wet, int numSamples)
        {
            samples.dry.insert (samples.dry.end(), dry, dry + numSamples);
            samples.wet.insert (samples.wet.end(), wet, wet + numSamples);
        });

        return samples;
    };

    auto buffer = makeSineBuffer (2, blockSize, 440.0f, 0.5f);
    buffer.applyGain (1, 0, blockSize, 0.5f);
    const auto input = buffer;

    setParameter (processor, ParameterSpecs::mix.id, 0.75f);
    process (processor, buffer);

    const auto samples = pulled();
    REQUIRE (samples.dry.size() == static_cast<size_t> (blockSize));
    REQUIRE (samples.wet.size() == static_cast<size_t> (blockSize));

    for (const auto i : { 0, 100, blockSize - 1 })
    {
        const auto index = static_cast<size_t> (i);
        CHECK_THAT (samples.dry[index], WithinAbs (0.5f * (input.getSample (0, i) + input.getSample (1, i)) / 2.0f, 1.0e-6));
        CHECK_THAT (samples.dry[index] + samples.wet[index], WithinAbs ((buffer.getSample (0, i) + buffer.getSample (1, i)) / 2.0f, 1.0e-6));
    }

    CHECK (pulled().dry.empty());
}

namespace
{
    // A stereo effect with its tap, and the display reading it
    struct DisplayFixture
    {
        DisplayFixture()
        {
            effect.prepare (sampleRate, blockSize, 2, 2);
            effect.setTap (&tap);
        }

        static constexpr double frameSeconds = 1.0 / SpectrumFrame::updateHz;
        static constexpr double bpm = 96.0;

        SpectrumTap tap;
        SpectrumFrameSource source;
        Effect effect;
    };
}

TEST_CASE_METHOD (DisplayFixture, "The tap holds the lowest duck gain until it's read", "[spectrum]")
{
    auto loud = makeSineBuffer (2, blockSize * 8, 440.0f, 0.5f);

    SECTION ("No duck leaves the gain at 1")
    {
        effect.setSettings ({ .duck = 0.0f });
        effect.process (loud, {});
        CHECK_THAT (tap.readLevels().lowestDuckGain, WithinAbs (1.0, 0.0));
    }

    SECTION ("A full duck under a loud dry signal takes it to 0")
    {
        effect.setSettings ({ .duck = 1.0f });
        effect.process (loud, {});
        CHECK_THAT (tap.readLevels().lowestDuckGain, WithinAbs (0.0, 0.01));
        CHECK_THAT (tap.readLevels().lowestDuckGain, WithinAbs (1.0, 0.0));
    }
}

TEST_CASE_METHOD (DisplayFixture, "The tap gets each side's echoes, left and then right, at the wet gain and before the duck", "[spectrum]")
{
    // A 10 ms burst into echoes 120 ms apart, read every 5 ms
    constexpr int step = 240;
    constexpr float level = 0.8f;
    auto echoesOf = [this] (Effect::Settings settings)
    {
        settings.highpassFreq = 20.0f;
        settings.delaySync = false;
        settings.delayTimeMs = 120.0f;
        settings.delayFeedback = 0.5f;
        settings.delayLevel = level;
        effect.setSettings (settings);
        effect.reset();
        tap.readLevels();

        auto input = makeSineBuffer (2, step * 80, 1000.0f, 0.5f);
        input.clear (step * 2, input.getNumSamples() - step * 2);
        std::vector<std::pair<float, float>> echoes;

        for (int start = 0; start < input.getNumSamples(); start += step)
        {
            juce::AudioBuffer<float> buffer { input.getArrayOfWritePointers(), 2, start, step };
            effect.process (buffer, {});
            const auto levels = tap.readLevels();
            echoes.emplace_back (levels.echoLeft, levels.echoRight);
        }

        return echoes;
    };

    const auto loudest = [] (const std::vector<std::pair<float, float>>& echoes, int fromMs, int toMs, bool right)
    {
        auto peak = 0.0f;

        for (auto i = static_cast<size_t> (fromMs / 5); i < static_cast<size_t> (toMs / 5); ++i)
            peak = std::max (peak, right ? echoes[i].second : echoes[i].first);

        return peak;
    };

    const auto echoes = echoesOf ({ .mix = 0.5f });

    // The left line takes both sides, half each, and the right one is fed only by the left's echoes
    CHECK (loudest (echoes, 0, 115, false) < 1.0e-4f);
    CHECK_THAT (loudest (echoes, 115, 140, false), WithinAbs (0.5 * level, 0.02));
    CHECK (loudest (echoes, 0, 235, true) < 1.0e-4f);
    CHECK_THAT (loudest (echoes, 235, 260, true), WithinAbs (0.5 * 0.5 * level, 0.02));
    CHECK (loudest (echoes, 150, 355, false) < 1.0e-3f);

    SECTION ("The duck leaves them as they are")
    {
        CHECK (echoesOf ({ .mix = 0.5f, .duck = 1.0f }) == echoes);
    }

    SECTION ("A quarter of the way, the mix's wet gain halves them")
    {
        CHECK_THAT (loudest (echoesOf ({ .mix = 0.25f }), 115, 140, false), WithinAbs (0.25 * level, 0.01));
    }
}

TEST_CASE_METHOD (DisplayFixture, "Mono, each side is the one line's echoes", "[spectrum]")
{
    effect.prepare (sampleRate, blockSize, 1, 1);
    effect.setSettings ({ .highpassFreq = 20.0f, .delaySync = false, .delayTimeMs = 20.0f, .delayLevel = 1.0f });

    auto tone = makeSineBuffer (1, blockSize * 4, 1000.0f, 0.5f);
    effect.process (tone, {});
    const auto levels = tap.readLevels();

    CHECK (levels.echoLeft > 0.4f);
    CHECK_THAT (levels.echoRight, WithinAbs (levels.echoLeft, 0.0));
}

TEST_CASE_METHOD (DisplayFixture, "The display shows the drive's harmonics, which fall at the bands' rate once they stop", "[spectrum]")
{
    constexpr float amount = 1.0f, amplitude = 0.25f;
    effect.setSettings ({ .highpassFreq = 20.0f, .drive = amount });

    // As Drive: the share of a sine, driven, that isn't the sine
    const auto expectedDb = []
    {
        const auto gain = std::exp (3.0 * amount);
        const auto makeup = Drive::referenceLevel / std::tanh (gain * Drive::referenceLevel);
        Drive::Sums sums;

        for (int i = 0; i < 4800; ++i)
        {
            const auto clean = amplitude * std::sin (juce::MathConstants<double>::twoPi * 1000.0 * i / sampleRate);
            const auto driven = clean + amount * (std::tanh (clean * gain) * makeup - clean);
            sums.add ({ clean * clean, clean * driven, driven * driven });
        }

        return 20.0 * std::log10 (sums.harmonics());
    }();

    constexpr int samplesPerFrame = 1600;
    auto frames = [&] (int count, float level)
    {
        auto tone = makeSineBuffer (2, samplesPerFrame * count, 1000.0f, level);

        for (int start = 0; start < tone.getNumSamples(); start += samplesPerFrame)
        {
            juce::AudioBuffer<float> buffer { tone.getArrayOfWritePointers(), 2, start, samplesPerFrame };
            effect.process (buffer, {});
            source.update (tap, frameSeconds, sampleRate, bpm);
        }

        return source.getFrame()[SpectrumFrame::harmonicsDb];
    };

    const auto driven = frames (SpectrumFrame::updateHz, amplitude);
    CHECK (expectedDb > -30.0);
    CHECK_THAT (driven, WithinAbs (expectedDb, 0.5));

    // A third of a second of silence
    CHECK_THAT (frames (10, 0.0f), WithinAbs (driven - 8.0, 0.01));

    SECTION ("To the bottom, and no further")
    {
        CHECK_THAT (frames (SpectrumFrame::updateHz * 4, 0.0f), WithinAbs (SpectrumFrame::harmonicsBottomDb, 0.0));
    }

    SECTION ("With no drive there are none")
    {
        effect.setSettings ({ .highpassFreq = 20.0f, .drive = 0.0f });
        CHECK_THAT (frames (SpectrumFrame::updateHz * 4, amplitude), WithinAbs (SpectrumFrame::harmonicsBottomDb, 0.0));
    }
}

TEST_CASE_METHOD (DisplayFixture, "The display's frame shows a tone in the dry and wet bands", "[spectrum]")
{
    effect.setSettings ({ .mix = 0.5f, .highpassFreq = 20.0f, .drive = 0.5f, .delayLevel = 0.5f });

    // Three decades from 20 Hz
    const auto band = static_cast<size_t> (std::floor (SpectrumFrame::numBands * std::log10 (1000.0f / SpectrumFrame::minHz) / 3.0f));

    // A second, a frame's worth at a time
    constexpr int samplesPerFrame = 1600;
    auto tone = makeSineBuffer (2, samplesPerFrame * SpectrumFrame::updateHz, 1000.0f, 0.5f);

    for (int start = 0; start < tone.getNumSamples(); start += samplesPerFrame)
    {
        juce::AudioBuffer<float> buffer { tone.getArrayOfWritePointers(), 2, start, samplesPerFrame };
        effect.process (buffer, {});
        source.update (tap, frameSeconds, sampleRate, bpm);
    }

    const auto& frame = source.getFrame();

    // At half way the dry signal is at unity: a 0.5 sine is -6 dB
    CHECK_THAT (frame[SpectrumFrame::dryOffset + band], WithinAbs (-6.0, 2.0));
    CHECK (frame[SpectrumFrame::wetOffset + band] > -40.0f);
    CHECK (frame[SpectrumFrame::dryOffset] < -60.0f);
    CHECK_THAT (frame[SpectrumFrame::duckGain], WithinAbs (1.0, 0.0));
    CHECK (frame[SpectrumFrame::echoLeft] > 0.1f);
    CHECK (frame[SpectrumFrame::echoRight] > 0.05f);
    CHECK (frame[SpectrumFrame::harmonicsDb] > SpectrumFrame::harmonicsBottomDb);

    SECTION ("With no more audio it falls to the floor")
    {
        for (int i = 0; i < SpectrumFrame::updateHz * 10; ++i)
            source.update (tap, frameSeconds, sampleRate, bpm);

        CHECK (source.getFrame() == SpectrumFrame::silent (static_cast<float> (sampleRate), static_cast<float> (bpm)));
    }
}

TEST_CASE_METHOD (DisplayFixture, "A tone under the display's bottom changes nothing", "[spectrum]")
{
    effect.setSettings ({ .mix = 0.5f, .highpassFreq = 20.0f });

    // -100 dB, a frame's worth at a time for a second
    constexpr int samplesPerFrame = 1600;
    auto quiet = makeSineBuffer (2, samplesPerFrame * SpectrumFrame::updateHz, 1000.0f, 1.0e-5f);

    // The first gives the sample rate
    CHECK (source.update (tap, frameSeconds, sampleRate, bpm));

    for (int start = 0; start < quiet.getNumSamples(); start += samplesPerFrame)
    {
        juce::AudioBuffer<float> buffer { quiet.getArrayOfWritePointers(), 2, start, samplesPerFrame };
        effect.process (buffer, {});
        CHECK_FALSE (source.update (tap, frameSeconds, sampleRate, bpm));
    }

    CHECK (source.getFrame() == SpectrumFrame::silent (static_cast<float> (sampleRate), static_cast<float> (bpm)));
}

TEST_CASE_METHOD (DisplayFixture, "The display keeps the duck between blocks, and drops what was played while nothing read it", "[spectrum]")
{
    effect.setSettings ({ .duck = 1.0f });

    auto loud = makeSineBuffer (2, blockSize * 8, 1000.0f, 0.5f);

    SECTION ("A frame with no block since the last one shows the same duck")
    {
        source.update (tap, frameSeconds, sampleRate, bpm);
        effect.process (loud, {});
        source.update (tap, frameSeconds, sampleRate, bpm);
        const auto ducked = source.getFrame()[SpectrumFrame::duckGain];
        CHECK (ducked < 0.05f);

        source.update (tap, frameSeconds, sampleRate, bpm);
        CHECK_THAT (source.getFrame()[SpectrumFrame::duckGain], WithinAbs (ducked, 0.0));
    }

    SECTION ("Played before the first frame")
    {
        effect.process (loud, {});
        source.update (tap, frameSeconds, sampleRate, bpm);
        CHECK (source.getFrame() == SpectrumFrame::silent (static_cast<float> (sampleRate), static_cast<float> (bpm)));
    }

    SECTION ("Played during a long gap between frames")
    {
        source.update (tap, frameSeconds, sampleRate, bpm);
        effect.process (loud, {});
        CHECK_FALSE (source.update (tap, 2.0, sampleRate, bpm));
    }
}
