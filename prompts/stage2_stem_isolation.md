# Stage 2 · Dual-Image Reference-Guided Stem Isolation Prompt

Run concurrently for each target stem, passing **two images** (`Image 1 = original lossless grayscale spectrogram`, `Image 2 = Stage 1 semantic color map`) so the color map acts as a **location guide rather than a rigid mask**, allowing autonomous recovery of uncolored weak harmonics, attacks, and decay tails directly from `Image 1`:

```text
Image 1 is the original clean {duration}-second grayscale music spectrogram (0 Hz at bottom to {freq_max} Hz at top, linear).
Image 2 is a color-annotated reference of the exact same spectrogram with an upper-right legend.
Using Image 2's {color} "{target_stem}" annotation as a location guide—not a rigid mask—extract the complete {target_stem} spectrogram directly from Image 1's original pixels on a black background.
Autonomously recover all derived {target_stem} spectral features even where Image 2 left them uncolored or faint: weak upper harmonics, transients/attacks, resonance, breath/texture, and natural decay tails.
This recording also contains {other_stems_with_colors}; strictly exclude and erase all patterns belonging to those other sources, preserving only {target_stem} where patterns cross.
Output only the extracted grayscale {target_stem} spectrogram with exact original coordinates and brightness. No legend, no text.
```

## Optional Reference-Guided Bleed Removal (At Most 1 Extra Pass)

For hard overlaps (e.g., vocals bleeding into piano harmonics), pass `[target_stem_spectrogram, interfering_stem_spectrogram]` and prompt:

```text
Image 1 is an isolated {target_stem} spectrogram with residual {bleed_stem} bleed. Image 2 is the extracted {bleed_stem} spectrogram from the exact same clip.
Erase every harmonic contour and energy band in Image 1 that corresponds to {bleed_stem} in Image 2, while preserving all {target_stem} notes, attacks, and decay tails intact. Output pure grayscale on a black background with exact coordinate alignment.
```
