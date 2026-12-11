# Stage 1 · Semantic Color Annotation Prompt

Given a single linear grayscale spectrogram (`0 Hz` at bottom to `5502 Hz` at top, black = silence, white = energy):

```text
This is a {duration}-second grayscale music spectrogram (time left to right, linear frequency from 0 Hz at bottom to 5502 Hz at top; black is silence, white is energy).
Annotate every visible sound source using translucent colors:
- {stem_1}: {color_1}
- {stem_2}: {color_2}
- {stem_3}: {color_3}

Trace every visible sound-bearing pattern including fundamentals, weak harmonics, attacks, and decay tails. Blend translucent colors naturally where sources overlap. Preserve exact pixel positions and relative brightness, keep silent background pure black, and add a small clean color legend in the upper-right corner.
```

> **Blind discovery variant**: Replace the stem list with *"Identify all distinct instruments/vocals present in this spectrogram, assign each a distinct translucent color, and add an upper-right legend naming each source."*
