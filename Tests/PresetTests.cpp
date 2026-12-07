#include <catch2/catch_test_macros.hpp>

#include "TestHelpers.h"

using namespace TestHelpers;

// PresetManager's own behaviour is tested in SampleRealm-Modules; these are Farside's presets

//==============================================================================
TEST_CASE_METHOD (ProcessorFixture, "Every shipped factory preset sets every parameter in range, and loads unmodified", "[presets]")
{
    auto& presets = processor.getPresetManager();
    REQUIRE_FALSE (presets.getFactoryPresets().isEmpty());

    for (const auto& data : AudioPluginAudioProcessor::createPresetConfig().factoryPresets)
    {
        const auto xml = juce::parseXML (data.toString());
        REQUIRE (xml != nullptr);
        const auto* state = xml->getChildByName (processor.getAPVTS().state.getType());
        REQUIRE (state != nullptr);

        for (const auto* spec : ParameterSpecs::all)
        {
            INFO (xml->getStringAttribute ("name") << ": " << spec->id);
            const auto* param = state->getChildByAttribute ("id", spec->id);
            REQUIRE (param != nullptr);
            const auto value = param->getStringAttribute ("value").getFloatValue();
            CHECK (value >= spec->min);
            CHECK (value <= spec->max);
        }
    }

    for (const auto& preset : presets.getFactoryPresets())
    {
        INFO (preset.name);
        CHECK (presets.loadPreset (preset));
        CHECK (presets.getCurrent().name == preset.name);
        CHECK_FALSE (presets.isModified());
    }
}

TEST_CASE_METHOD (ProcessorFixture, "A session reopens showing its preset", "[presets]")
{
    auto& presets = processor.getPresetManager();
    REQUIRE (presets.loadPreset (presets.find ("Slap", true).value()));

    juce::MemoryBlock state;
    processor.getStateInformation (state);

    AudioPluginAudioProcessor reopened;
    reopened.setStateInformation (state.getData(), static_cast<int> (state.getSize()));

    CHECK (reopened.getPresetManager().getCurrent().name == "Slap");
    CHECK_FALSE (reopened.getPresetManager().isModified());
    CHECK (getParameter (reopened, Parameters::delayTimeId) == 110.0f);
}
