# One AU and one VST3 per Faust sound, from the same sources as the game.
# cmake -S faust/plugin -B <build> -G Ninja -DCMAKE_BUILD_TYPE=Release -DJUCE=<JUCE 9 source> -DFAUST=<faust binary>
cmake_minimum_required(VERSION 3.22)
project(OnpaPlugins VERSION 0.1.0 LANGUAGES C CXX OBJCXX)
set(CMAKE_CXX_STANDARD 20)
add_subdirectory(${JUCE} juce EXCLUDE_FROM_ALL)

function(onpa_plugin sound code name)
  set(dsp ${CMAKE_CURRENT_SOURCE_DIR}/../${sound}.dsp)
  set(header ${CMAKE_CURRENT_BINARY_DIR}/${sound}/sound.h)
  add_custom_command(OUTPUT ${header} COMMAND ${FAUST} -lang cpp -cn FaustSound ${dsp} -o ${header}
    DEPENDS ${dsp} ${CMAKE_CURRENT_SOURCE_DIR}/../onpa.lib)
  file(MAKE_DIRECTORY ${CMAKE_CURRENT_BINARY_DIR}/${sound})
  juce_add_plugin(${sound} PRODUCT_NAME ${name} COMPANY_NAME Onpa BUNDLE_ID io.github.polem.onpa.${sound}
    PLUGIN_MANUFACTURER_CODE Onpa PLUGIN_CODE ${code} FORMATS AU VST3 IS_SYNTH TRUE NEEDS_MIDI_INPUT TRUE COPY_PLUGIN_AFTER_BUILD TRUE)
  target_sources(${sound} PRIVATE Plugin.cpp ${header})
  target_include_directories(${sound} PRIVATE ${CMAKE_CURRENT_BINARY_DIR}/${sound})
  target_compile_definitions(${sound} PUBLIC JUCE_WEB_BROWSER=0 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0)
  target_link_libraries(${sound} PRIVATE juce::juce_audio_utils PUBLIC juce::juce_recommended_config_flags)
endfunction()

onpa_plugin(kick Okik "Onpa Kick")
onpa_plugin(acid Oacd "Onpa Acid")
