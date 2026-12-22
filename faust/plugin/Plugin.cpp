// A mono instrument around one Faust sound: its settings become the plugin's parameters, its freq, gain and gate follow the MIDI notes.
#include <juce_audio_utils/juce_audio_utils.h>

struct Meta { virtual ~Meta() = default; virtual void declare(const char*, const char*) = 0; };
struct UI {
  virtual ~UI() = default;
  void openVerticalBox(const char*) {}
  void openHorizontalBox(const char*) {}
  void closeBox() {}
  virtual void declare(float*, const char*, const char*) = 0;
  virtual void addButton(const char*, float*) = 0;
  virtual void addHorizontalSlider(const char*, float*, float init, float min, float max, float step) = 0;
  virtual void addNumEntry(const char*, float*, float init, float min, float max, float step) = 0;
};
struct dsp { virtual ~dsp() = default; };
#include "sound.h"

struct Settings : UI {
  struct Bound { juce::RangedAudioParameter* parameter; float* zone; };
  juce::AudioProcessorValueTreeState::ParameterLayout layout;
  std::vector<Bound> bound;
  float *freq = nullptr, *gain = nullptr, *gate = nullptr;
  std::map<juce::String, juce::String> hints;

  void declare(float* zone, const char* key, const char* value) override { if (zone) hints[key] = value; }
  void addButton(const char*, float* zone) override { gate = zone; hints.clear(); }
  void addNumEntry(const char* label, float* zone, float init, float min, float max, float step) override { addHorizontalSlider(label, zone, init, min, max, step); }
  void addHorizontalSlider(const char* label, float* zone, float init, float min, float max, float step) override {
    const juce::String name(label);
    if (name == "freq") freq = zone;
    else if (name == "gain") gain = zone;
    else if (hints.contains("style")) add(zone, std::make_unique<juce::AudioParameterChoice>(id(name), name, choices(), int(init)));
    else {
      juce::NormalisableRange<float> range(min, max, step);
      if (hints["scale"] == "log") range.setSkewForCentre(std::sqrt(min * max));
      add(zone, std::make_unique<juce::AudioParameterFloat>(id(name), name, range, init, juce::AudioParameterFloatAttributes().withLabel(hints["unit"])));
    }
    hints.clear();
  }

private:
  static juce::ParameterID id(const juce::String& name) { return { name.replaceCharacter(' ', '_'), 1 }; }
  void add(float* zone, std::unique_ptr<juce::RangedAudioParameter> parameter) { bound.push_back({ parameter.get(), zone }); layout.add(std::move(parameter)); }
  // "menu{'Sine':0;'Triangle':1}" -> Sine, Triangle
  juce::StringArray choices() {
    juce::StringArray names;
    for (auto& entry : juce::StringArray::fromTokens(hints["style"].fromFirstOccurrenceOf("{", false, false), ";", "'")) names.add(entry.fromFirstOccurrenceOf("'", false, false).upToFirstOccurrenceOf("'", false, false));
    return names;
  }
};

class Plugin final : public juce::AudioProcessor {
  FaustSound sound;
  Settings settings;
  juce::AudioProcessorValueTreeState state;
  int held = -1;
  float level = 1;

  static Settings& read(FaustSound& sound, Settings& settings) { sound.buildUserInterface(&settings); return settings; }

  void readSettings() { for (auto& [parameter, zone] : settings.bound) *zone = parameter->convertFrom0to1(parameter->getValue()); }

  void render(juce::AudioBuffer<float>& buffer, int from, int to) {
    if (to <= from) return;
    float* out = buffer.getWritePointer(0, from);
    sound.compute(to - from, nullptr, &out);
    juce::FloatVectorOperations::multiply(out, level, to - from);
  }

public:
  Plugin() : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo())),
    state(*this, nullptr, "settings", std::move(read(sound, settings).layout)) {}

  void prepareToPlay(double sampleRate, int blockSize) override {
    sound.init(int(sampleRate));
    held = -1;
    readSettings();
    // The sound glides to its settings from zero: let it settle, or a bounce would open with a fade-in.
    juce::AudioBuffer<float> settling(1, blockSize);
    for (int done = 0; done < 4 * sampleRate; done += blockSize) render(settling, 0, blockSize);
  }
  void releaseResources() override {}
  bool isBusesLayoutSupported(const BusesLayout& layout) const override {
    return layout.getMainOutputChannelSet() == juce::AudioChannelSet::mono() || layout.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
  }

  void processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) override {
    juce::ScopedNoDenormals noDenormals;
    readSettings();
    const int length = buffer.getNumSamples();
    int done = 0;
    for (const auto event : midi) {
      const auto message = event.getMessage();
      const int at = juce::jlimit(done, length, event.samplePosition);
      if (message.isNoteOn()) {
        render(buffer, done, at);
        done = at;
        // One closed sample makes a note that touches the previous one strike again.
        *settings.gate = 0;
        if (done < length) render(buffer, done, done + 1), ++done;
        held = message.getNoteNumber();
        if (settings.freq) *settings.freq = float(juce::MidiMessage::getMidiNoteInHertz(held));
        if (settings.gain) *settings.gain = message.getFloatVelocity(); else level = message.getFloatVelocity();
        *settings.gate = 1;
      } else if ((message.isNoteOff() && message.getNoteNumber() == held) || message.isAllNotesOff() || message.isAllSoundOff()) {
        render(buffer, done, at);
        done = at;
        *settings.gate = 0;
      }
    }
    render(buffer, done, length);
    for (int channel = 1; channel < buffer.getNumChannels(); ++channel) buffer.copyFrom(channel, 0, buffer, 0, 0, length);
  }

  void getStateInformation(juce::MemoryBlock& data) override { copyXmlToBinary(*state.copyState().createXml(), data); }
  void setStateInformation(const void* data, int size) override {
    if (auto xml = getXmlFromBinary(data, size)) state.replaceState(juce::ValueTree::fromXml(*xml));
  }

  // The game reads the exported file as public/tracks/<track>.<sound>.json.
  bool exportSettings(const juce::File& file) {
    auto values = std::make_unique<juce::DynamicObject>();
    for (auto& [parameter, zone] : settings.bound) values->setProperty(parameter->getParameterID(), juce::String(parameter->convertFrom0to1(parameter->getValue()), 4).getDoubleValue());
    return file.replaceWithText(juce::JSON::toString(juce::var(values.release())) + "\n");
  }
  bool importSettings(const juce::File& file) {
    const auto values = juce::JSON::parse(file);
    if (!values.isObject()) return false;
    for (auto& [parameter, zone] : settings.bound)
      if (values.hasProperty(parameter->getParameterID())) parameter->setValueNotifyingHost(parameter->convertTo0to1(float(values[juce::Identifier(parameter->getParameterID())])));
    return true;
  }

  juce::AudioProcessorEditor* createEditor() override;
  bool hasEditor() const override { return true; }
  const juce::String getName() const override { return JucePlugin_Name; }
  bool acceptsMidi() const override { return true; }
  bool producesMidi() const override { return false; }
  double getTailLengthSeconds() const override { return 1; }
  int getNumPrograms() override { return 1; }
  int getCurrentProgram() override { return 0; }
  void setCurrentProgram(int) override {}
  const juce::String getProgramName(int) override { return {}; }
  void changeProgramName(int, const juce::String&) override {}
};

class Editor final : public juce::AudioProcessorEditor {
  Plugin& plugin;
  juce::GenericAudioProcessorEditor sliders;
  juce::TextButton importButton { "Importer" }, exportButton { "Exporter" };
  std::unique_ptr<juce::FileChooser> chooser;
  static constexpr int barHeight = 40;

  void choose(const juce::String& title, int flags, bool (Plugin::*action)(const juce::File&)) {
    chooser = std::make_unique<juce::FileChooser>(title, juce::File(), "*.json");
    chooser->launchAsync(flags, [this, title, action](const juce::FileChooser& done) {
      const auto file = done.getResult();
      if (file != juce::File() && !(plugin.*action)(file))
        juce::AlertWindow::showMessageBoxAsync(juce::MessageBoxIconType::WarningIcon, title, juce::String::fromUTF8("Fichier illisible ou non enregistré : ") + file.getFileName());
    });
  }

public:
  explicit Editor(Plugin& p) : AudioProcessorEditor(p), plugin(p), sliders(p) {
    using Flags = juce::FileBrowserComponent;
    addAndMakeVisible(sliders);
    addAndMakeVisible(importButton);
    addAndMakeVisible(exportButton);
    importButton.onClick = [this] { choose(juce::String::fromUTF8("Importer des réglages"), Flags::openMode | Flags::canSelectFiles, &Plugin::importSettings); };
    exportButton.onClick = [this] { choose(juce::String::fromUTF8("Exporter les réglages"), Flags::saveMode | Flags::canSelectFiles | Flags::warnAboutOverwriting, &Plugin::exportSettings); };
    setSize(sliders.getWidth(), sliders.getHeight() + barHeight);
  }
  void paint(juce::Graphics& g) override { g.fillAll(getLookAndFeel().findColour(juce::ResizableWindow::backgroundColourId)); }
  void resized() override {
    auto area = getLocalBounds();
    auto bar = area.removeFromTop(barHeight).reduced(8, 6);
    importButton.setBounds(bar.removeFromLeft(bar.getWidth() / 2).withTrimmedRight(4));
    exportButton.setBounds(bar.withTrimmedLeft(4));
    sliders.setBounds(area);
  }
};
juce::AudioProcessorEditor* Plugin::createEditor() { return new Editor(*this); }

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Plugin(); }
