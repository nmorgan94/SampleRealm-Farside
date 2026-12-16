#pragma once

#include <juce_audio_processors/juce_audio_processors.h>
#include <samplerealm/PeakMeter.h>
#include "shared/ParameterSpecs.h"
#include "dsp/Effect.h"
#include "dsp/SpectrumTap.h"
#include <editor/editor.h>
#include <updates/updates.h>

// Only with PLUGIN_LICENSING=moonbase
#if JUCE_MODULE_AVAILABLE_moonbase
 #include <moonbase/moonbase.h>
#endif

//==============================================================================
class AudioPluginAudioProcessor final : public juce::AudioProcessor
{
public:
    //==============================================================================
    AudioPluginAudioProcessor();
    ~AudioPluginAudioProcessor() override;

    //==============================================================================
    void prepareToPlay (double sampleRate, int samplesPerBlock) override;
    void releaseResources() override;

    bool isBusesLayoutSupported (const BusesLayout& layouts) const override;
    void numChannelsChanged() override;

    void processBlock (juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    using AudioProcessor::processBlock;

    //==============================================================================
    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override;

    //==============================================================================
    const juce::String getName() const override;

    bool acceptsMidi() const override;
    bool producesMidi() const override;
    bool isMidiEffect() const override;
    double getTailLengthSeconds() const override;

    //==============================================================================
    int getNumPrograms() override;
    int getCurrentProgram() override;
    void setCurrentProgram (int index) override;
    const juce::String getProgramName (int index) override;
    void changeProgramName (int index, const juce::String& newName) override;

    //==============================================================================
    void getStateInformation (juce::MemoryBlock& destData) override;
    void setStateInformation (const void* data, int sizeInBytes) override;
    
    //==============================================================================
    juce::AudioProcessorValueTreeState& getAPVTS() { return apvts; }
    
    PresetManager& getPresetManager() { return presetManager; }

    static PresetManager::Config createPresetConfig();

    SpectrumTap& getSpectrumTap() { return spectrumTap; }

    // Made on first use, which reads its file: an editor's, never the host's scan
    updates::UpdateCheck& getUpdateCheck();

private:
    Effect::Settings currentSettings() const;

    //==============================================================================
    juce::AudioProcessorValueTreeState apvts { *this, nullptr, "Parameters",
                                               createParameterLayout (ParameterSpecs::all) };
    const ParameterValues parameterValues { apvts, ParameterSpecs::all };
    PresetManager presetManager { apvts, createPresetConfig() };

    Effect effect;

    // The last the host gave, for the tail
    std::atomic<double> lastBpm { Transport().bpm };

    SpectrumTap spectrumTap;
    PeakMeter outputMeter { getTotalNumOutputChannels() };

   #if JUCE_MODULE_AVAILABLE_moonbase
    MoonbaseLicence licence;
   #endif

    std::unique_ptr<updates::UpdateCheck> updateCheck;

    //==============================================================================
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (AudioPluginAudioProcessor)
};
