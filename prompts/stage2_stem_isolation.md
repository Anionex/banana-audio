# Stage 2 · Independent Stem Isolation Prompt

Run concurrently for each target stem (passing either the Stage 1 color-annotated spectrogram alone, or **dual-image guided** with both the original lossless grayscale spectrogram and the Stage 1 color map):

```text
Using the upper-right legend ({color} = "{target_stem}"), isolate ONLY {target_stem} in pure grayscale on a pure black background.
Reference the original lossless grayscale spectrogram to recover weak harmonics, crisp transient attacks, and natural decay tails belonging to {target_stem}.
Strictly exclude and completely erase {other_stems} — leave pure black wherever only other stems are present.
Remove the legend, add no text or borders, and preserve exact time-frequency pixel coordinates.
```

## Optional Reference-Guided Bleed Removal (At Most 1 Extra Pass)

For hard overlaps (e.g., vocals bleeding into piano harmonics), pass `[target_stem_spectrogram, interfering_stem_spectrogram]` and prompt:

```text
Image 1 is an isolated {target_stem} spectrogram with residual {bleed_stem} bleed. Image 2 is the extracted {bleed_stem} spectrogram from the exact same clip.
Erase every harmonic contour and energy band in Image 1 that corresponds to {bleed_stem} in Image 2, while preserving all {target_stem} notes, attacks, and decay tails intact. Output pure grayscale on a black background with exact coordinate alignment.
```
