#include <catch2/catch_test_macros.hpp>

#include "TestHelpers.h"

using namespace TestHelpers;

// PresetManager's own behaviour is tested in SampleRealm-Modules; these are Farside's presets

//==============================================================================
TEST_CASE_METHOD (ProcessorFixture, "Every factory preset sets every parameter in range, and loads unmodified", "[presets]")
{
    factoryPresetsSetEveryParameter (processor);
}

TEST_CASE_METHOD (ProcessorFixture, "A session reopens with its preset and every parameter as saved", "[presets][state]")
{
    sessionReopensAsSaved (processor);
}
