# SampleRealm: FARSIDE

A whole send in one insert. A copy of the input is filtered, driven and echoed into a reverb, and the result is turned down while the input plays, then mixed back with it. The send and the echoes are on the left, the reverb and the output on the right, and the picture in the middle shows what they do.

## Send

- HP FREQ removes the lows from everything that follows, so the reverb and echoes stay out of the low end. The input itself is never filtered.
- LP FREQ removes the highs in the same way, for a darker reverb. Fully right it does nothing.
- DRIVE adds harmonics before the echoes and the reverb, without making the send much louder. At 0 it does nothing.

## Delay

- The echoes bounce between left and right. On a mono output they are a single echo.
- TIME is a note length while SYNC is lit, following the host's tempo, and a time in milliseconds otherwise. Click SYNC to switch.
- The strip above the knobs shows each echo over two seconds, left above the line and right below it, as loud as it will be, and faintly while LEVEL is 0. The time between echoes is beside SYNC.
- FEEDBACK sets how long the echoes repeat.
- LEVEL sets how loud they are, both in the output and going into the reverb. At 0 there are none.

## Reverb

- The three buttons at the top are the kind of reverb: CLASSIC is a plain room, PLATE is bright and dense, HALL is big and smooth and takes a moment to build.
- PRE-DELAY holds the reverb back, so the input is heard clearly before it. The echoes are not held back.
- ROOM SIZE sets how long the reverb rings, the same for all three kinds.
- DAMPING makes the highs die away faster.
- WIDTH goes from mono at 0 to full stereo at 1. On a mono output it does nothing.

## Output

- DUCK turns the reverb and echoes down while the input is playing, and lets them swell back in the gaps. At 0 it does nothing, and at 1 they are silent under the input, however loud or quiet the track is.
- MIX brings the reverb and echoes in under the input, up to half way, where both are at full level. Past half way the input fades out, and at 1 only the reverb and echoes are heard.

## Display

- The dark disc is the input, and the light behind it is the reverb and echoes, the lows at the bottom and the highs at the top, as bright as each is in the output. The flares on the disc's rim are the input's own frequencies.
- The rays reach as far as each frequency rings, on the DECAY scale up the middle, so DAMPING shortens them at the top. PRE-DELAY leaves a gap between the disc and the rays, WIDTH spreads them to the sides, and each kind of reverb has its own rays.
- The echoes flare to the left and right in turn, and DRIVE adds fine bright streaks among the highs, as strong as the harmonics it adds.
- DUCK and MIX dim the light as they turn the reverb down, and the rays draw in while DUCK holds it down. A bright point on the rim marks the reverb coming back.
- Turning or pointing at a knob lights its ring and shows what it sets on the picture: the decay, the pre-delay's gap, the width, the decay at 8 kHz, or the duck's depth now and the deepest it allows.
- The spectrum along the bottom shows the reverb and echoes in red over the input, the grey shape behind, as loud as each is in the output. The curve is what HP FREQ and LP FREQ let through: drag a handle along it to set the cutoff, and double-click it to reset. The bar beside it drops as DUCK holds the reverb down.
- Low power UI, in the ... menu, holds the picture still and draws everything less often.
- GAIN, beside the meter, turns the whole output up or down, in dB.
- The meter in the corner shows the output peak, and its light turns on when the output goes over 0 dB.
- Click a knob's name to type a value.

## Presets

- The arrows step through the presets, and the name opens the full list.
- A * after the name means the sound has changed since the preset was loaded.
- Save overwrites the current user preset. For a factory preset it asks for a name.
- The ... menu has Init Preset, Save As, Rename and Delete. In the plugin it also has Show Preset Folder.
- In the plugin, Check for updates in the ... menu looks for a newer version once a day. When there is one it shows in
  the menu: choose it to read what's new and get the installer.
- Factory presets can't be renamed, deleted or overwritten.
