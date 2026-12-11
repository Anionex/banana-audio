# Direct Pitch, Chord & Frequency Annotation Prompts

## 1. Direct Vocal Melody Pitch + Hz Annotation
```text
This is a {duration}-second isolated grayscale Vocals spectrogram (3456 x 1152 pixels).
Time runs linearly left to right (0 to {duration} s); frequency runs linearly from 0 Hz at the bottom (y=1151) to 5502 Hz at the top (y=0).
Identify the sung melody pitches (scientific pitch notation with octave, e.g. A3, C4, D4, E4) and fundamental frequencies (Hz) from the lowest fundamental contour (f0) and harmonic spacing.
Annotate each distinct sung note directly on the spectrogram right next to its fundamental feature using crisp, legible bright gold labels with small pointer ticks, without obscuring the spectrogram.
```

## 2. Direct Piano / Accompaniment Chord Annotation
```text
This is a {duration}-second isolated grayscale Piano spectrogram (3456 x 1152 pixels).
Time runs linearly left to right (0 to {duration} s); frequency runs linearly from 0 Hz at the bottom (y=1151) to 5502 Hz at the top (y=0).
Identify the chord changes and bass/root notes directly from the horizontal harmonic stacks.
Annotate each chord change directly on the spectrogram right above or next to the chord onset using crisp, legible bright cyan/amber labels (e.g., Am7, Fmaj7, C, G) with vertical onset lines, without obscuring the underlying spectrogram.
```

## 3. Vision-Only Off-Pitch Pure Sine-Wave Control (No Code Execution Tool)
```text
This is a 9.00-second grayscale spectrogram (3456 x 1152 pixels) containing three sequential pure sine waves (no harmonics).
Time runs linearly left to right (0 to 9.00 s); frequency runs linearly from 0 Hz at the bottom (y=1151) to 5502 Hz at the top (y=0).
Read the exact frequency in Hz of each of the three horizontal sine-wave lines directly from its vertical position.
Annotate each tone directly on the spectrogram right above its horizontal line using crisp, legible bright gold labels showing the exact frequency in Hz (e.g., "XXX Hz") with a small pointer arrow, without obscuring the line itself.
```
