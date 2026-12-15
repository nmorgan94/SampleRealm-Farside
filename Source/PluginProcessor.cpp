#include "PluginProcessor.h"
#include "FrameClock.h"
#include "dsp/SpectrumFrameSource.h"
#include "shared/EffectSettings.h"
#include <BinaryData.h>
#include <webview_editor/webview_editor.h>

// As EDITOR_WIDTH and EDITOR_HEIGHT in ui/src/Editor.tsx
static constexpr int editorWidth = 860;
static constexpr int editorHeight = 520;

//==============================================================================
AudioPluginAudioProcessor::AudioPluginAudioProcessor()
     : AudioProcessor (BusesProperties().withInput  ("Input",  juce::AudioChannelSet::stereo(), true)
                                        .withOutput ("Output", juce::AudioChannelSet::stereo(), true))
{
}

AudioPluginAudioProcessor::~AudioPluginAudioProcessor()
{
}

PresetManager::Config AudioPluginAudioProcessor::createPresetConfig()
{
    PresetManager::Config config;
    config.fileExtension = PLUGIN_PRESET_EXTENSION;
    config.userDirectory = PresetManager::getDefaultUserDirectory (JucePlugin_Manufacturer, JucePlugin_Name);
    config.author        = JucePlugin_Manufacturer;
    config.formatVersion = Parameters::versionHint;

    // Factory presets are embedded from Assets/Presets
    for (int i = 0; i < BinaryData::namedResourceListSize; ++i)
    {
        const auto* resource = BinaryData::namedResourceList[i];

        if (! juce::String (BinaryData::getNamedResourceOriginalFilename (resource)).endsWithIgnoreCase (config.fileExtension))
            continue;

        int size = 0;

        if (const auto* data = BinaryData::getNamedResource (resource, size))
            config.factoryPresets.emplace_back (data, (size_t) size);
    }

    return config;
}

//==============================================================================
const juce::String AudioPluginAudioProcessor::getName() const
{
    return JucePlugin_Name;
}

bool AudioPluginAudioProcessor::acceptsMidi() const
{
    return false;
}

bool AudioPluginAudioProcessor::producesMidi() const
{
    return false;
}

bool AudioPluginAudioProcessor::isMidiEffect() const
{
    return false;
}

Effect::Settings AudioPluginAudioProcessor::currentSettings() const
{
    return makeEffectSettings ([this] (const ParameterSpecs::Spec& spec) -> float
    {
        return *apvts.getRawParameterValue (spec.id);
    });
}

double AudioPluginAudioProcessor::getTailLengthSeconds() const
{
    return Effect::tailSecondsFor (currentSettings(), lastBpm);
}

int AudioPluginAudioProcessor::getNumPrograms()
{
    // Some hosts don't cope with 0. The presets are the editor's
    return 1;
}

int AudioPluginAudioProcessor::getCurrentProgram()
{
    return 0;
}

void AudioPluginAudioProcessor::setCurrentProgram (int index)
{
    juce::ignoreUnused (index);
}

const juce::String AudioPluginAudioProcessor::getProgramName (int index)
{
    juce::ignoreUnused (index);
    return {};
}

void AudioPluginAudioProcessor::changeProgramName (int index, const juce::String& newName)
{
    juce::ignoreUnused (index, newName);
}

//==============================================================================
void AudioPluginAudioProcessor::prepareToPlay (double sampleRate, int samplesPerBlock)
{
    effect.prepare (sampleRate, samplesPerBlock, getTotalNumInputChannels(), getTotalNumOutputChannels());
    spectrumTap.reset();
    effect.setTap (&spectrumTap);

   #if JUCE_MODULE_AVAILABLE_moonbase
    licence.prepare (sampleRate, getTotalNumOutputChannels(), samplesPerBlock);
   #endif
}

void AudioPluginAudioProcessor::numChannelsChanged()
{
    outputMeter.setNumChannels (getTotalNumOutputChannels());
}

void AudioPluginAudioProcessor::releaseResources()
{
    effect.reset();
}

bool AudioPluginAudioProcessor::isBusesLayoutSupported (const BusesLayout& layouts) const
{
    if (layouts.getMainOutputChannelSet() != juce::AudioChannelSet::mono()
     && layouts.getMainOutputChannelSet() != juce::AudioChannelSet::stereo())
        return false;

    // The input matches the output, or is mono into stereo
    if (layouts.getMainOutputChannelSet() != layouts.getMainInputChannelSet()
     && layouts.getMainInputChannelSet() != juce::AudioChannelSet::mono())
        return false;

    return true;
}

void AudioPluginAudioProcessor::processBlock (juce::AudioBuffer<float>& buffer,
                                              juce::MidiBuffer& midiMessages)
{
    juce::ignoreUnused (midiMessages);

    juce::ScopedNoDenormals noDenormals;

    effect.setSettings (currentSettings());

    const auto transport = Transport::from (getPlayHead());
    lastBpm = transport.bpm;

   #if JUCE_MODULE_AVAILABLE_moonbase
    licence.keepInput (buffer, getTotalNumInputChannels());
   #endif

    effect.process (buffer, transport);

   #if JUCE_MODULE_AVAILABLE_moonbase
    licence.restoreInput (buffer);
   #endif

    outputMeter.process (buffer);
}

//==============================================================================
bool AudioPluginAudioProcessor::hasEditor() const
{
    return true;
}

juce::AudioProcessorEditor* AudioPluginAudioProcessor::createEditor()
{
    static_assert (WebViewEditor::updateHz == SpectrumFrame::updateHz, "onTick is the spectrum's timer");

    const auto source = std::make_shared<SpectrumFrameSource>();

    // As its bytes in base64. The page side is ui/src/plugin/index.tsx
    const auto encoded = [source]
    {
        const auto& frame = source->getFrame();
        return juce::Base64::toBase64 (frame.data(), frame.size() * sizeof (float));
    };

    auto sendSpectrum = [this, source, encoded, clock = FrameClock()] (const WebViewEditor::EmitEvent& emit) mutable
    {
        if (source->update (spectrumTap, clock.seconds(), getSampleRate(), lastBpm))
            emit ("spectrum", encoded());
    };

    // The frame is sent when it changes, which the first does before the page has loaded: the page asks for it as it stands
    auto withSpectrum = [encoded] (juce::WebBrowserComponent::Options options)
    {
        return options.withNativeFunction ("spectrum", [encoded] (const juce::Array<juce::var>&, juce::WebBrowserComponent::NativeFunctionCompletion complete)
        {
            complete (encoded());
        });
    };

    WebViewEditor::Plugin plugin { .specs = ParameterSpecs::all,
                                   .parameters = apvts,
                                   .presets = &presetManager,
                                   .meter = &outputMeter,
                                   .updates = &getUpdateCheck(),
                                   .width = editorWidth,
                                   .height = editorHeight,
                                   // --color-background in ui/src/styles.css
                                   .background = juce::Colour (0xff070506),
                                   .onTick = sendSpectrum,
                                   .withOptions = withSpectrum };

   #if JUCE_MODULE_AVAILABLE_moonbase
    licence.addTo (plugin);
   #endif

    return new WebViewEditor (*this, plugin);
}

updates::UpdateCheck& AudioPluginAudioProcessor::getUpdateCheck()
{
    if (updateCheck == nullptr)
        updateCheck = std::make_unique<updates::UpdateCheck> (PLUGIN_UPDATE_PAGE);

    return *updateCheck;
}

//==============================================================================
void AudioPluginAudioProcessor::getStateInformation (juce::MemoryBlock& destData)
{
    auto state = apvts.copyState();
    presetManager.addPresetInfoTo (state);

    if (const auto xml = state.createXml())
        copyXmlToBinary (*xml, destData);
}

void AudioPluginAudioProcessor::setStateInformation (const void* data, int sizeInBytes)
{
    const auto xml = getXmlFromBinary (data, sizeInBytes);

    if (xml != nullptr && xml->hasTagName (apvts.state.getType()))
        presetManager.restoreState (juce::ValueTree::fromXml (*xml));
}

//==============================================================================
juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    return new AudioPluginAudioProcessor();
}
