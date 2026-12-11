<div align="center">

# Spectral Press

### Treating Audio as Images: Stem Separation, Direct Pitch & Chord Readout, and Sub-Pixel Frequency Measurement via Pure Image Generators

<p>
  <a href="README.md"><strong>English</strong></a> ·
  <a href="README_zh.md">简体中文</a>
</p>

<p>
  <a href="https://anionex.github.io/spectral-press/"><img src="https://img.shields.io/badge/Live_Workbench-Try_Online-16a34a?style=for-the-badge" alt="Live Workbench" /></a>
  <img src="https://img.shields.io/badge/Audio_Neural_Networks-Zero-111827?style=for-the-badge" alt="Zero Audio NNs" />
  <img src="https://img.shields.io/badge/Workbench-React_19_+_Vite-0f766e?style=for-the-badge" alt="React 19 + Vite" />
  <img src="https://img.shields.io/badge/Sine_Control_Error-%C2%B12--3_Hz_(%3C0.7px)-ca8a04?style=for-the-badge" alt="Sine Control Accuracy" />
  <img src="https://img.shields.io/badge/License-MIT-2563eb?style=for-the-badge" alt="MIT License" />
</p>

<p>
  <a href="#why-this-exists">Motivation</a> •
  <a href="#approach">Approach</a> •
  <a href="#3-anti-memorization-blind-control-137--423--1738-hz-pure-sine-waves">137/423/1738 Hz Control</a> •
  <a href="#the-spectral-press-workbench">Web Workbench</a> •
  <a href="#empirical-findings">Key Findings</a> •
  <a href="#reproduce">Reproduce</a> •
  <a href="#honest-boundaries--limitations">Boundaries</a>
</p>

<br />

<img src="assets/demo-stem-separation.gif" alt="Two-stage semantic coloring and independent stem isolation via pure image generation" width="960" />

<p><sub><em>Zero audio neural networks. A single linear 0–5502 Hz spectrogram enters a general-purpose image generator (Nano Banana 3), gets semantically colored by instrument (Stage 1), split into independent grayscale stems (Stage 2), and reconstructed with original STFT phase + procedural DSP.</em></sub></p>

</div>

---

## Why This Exists

Modern audio AI is deeply siloed: Demucs for source separation, CREPE/Basic Pitch for pitch tracking, specialized speech enhancers for denoising, separate diffusion models for sound-effect insertion.

We started this project with a simpler, slightly rebellious curiosity:

> **If sound is rendered as a clean, linear-frequency grayscale spectrogram (`x = time`, `y = frequency`, `luminance = dB`), how much of audio understanding and editing is already latent inside general-purpose image generators?**

Every acoustic event leaves an unmistakable geometric signature:
- **Vocals** draw continuous, undulating harmonic ribbons with vibrato and formants.
- **Piano & pitched instruments** stack crisp vertical attack transients followed by flat, parallel harmonic ladders.
- **Drums & percussion** strike as broadband vertical pillars and low-frequency decay cones.
- **Pitch & chords** are literally vertical coordinates and harmonic spacing on the pixel grid.

---

## Approach

### 1. Two-Stage Music Stem Separation (`Semantic Coloring → Independent Isolation`)

Directly asking an image model to extract a single stem from a dense mix often drops weak harmonics or bleeds neighboring instruments. Splitting the task into two visual passes dramatically improves structural coherence:

1. **Stage 1 · Semantic Color Annotation**: Trace every visible source in translucent colors (`Gold = Vocals`, `Blue = Piano`, `Cyan = Drums`) with an upper-right legend.
2. **Stage 2 · Concurrent Stem Isolation**: Feed the color map (optionally paired with the original lossless grayscale spectrogram in *dual-image guided* mode) to isolate each stem in pure grayscale on black.
3. **Zero-NN Audio Reconstruction**: Decode with original mix STFT phase + lightweight procedural DSP (Generalized Wiener Mask $M_i(t,f) = \frac{S_i(t,f)^p}{\sum_j S_j(t,f)^p + \epsilon}$ or cross-stem suppression).

| Case | Track | Stems Separated | Pipeline | Key Quantitative Result |
| :--- | :--- | :--- | :--- | :--- |
| **[Case 01](cases/01-stem-separation-love-me-back/)** | *Love Me Back* (20.02 s) | Piano · Vocals · Drums | Stage 1 Color → Stage 2 Split + 1 ref-guided piano vocal-cleanup | 0–5502 Hz linear retains 0–150 Hz kick decay (+4–23 dB vs 11k/22k ceilings); crisp pluck attacks |
| **[Case 02](cases/02-stem-separation-million-day/)** | *Million Days* (12.31 s) | Vocals · Piano | Dual-image guided split + 1 ref-guided vocal-bleed removal on piano | Cross-stem `vocal–piano` correlation drops `0.564 → 0.080`; mix reconstruction correlation `0.982` |

> Full prompt templates: [`prompts/stage1_semantic_coloring.md`](prompts/stage1_semantic_coloring.md) · [`prompts/stage2_stem_isolation.md`](prompts/stage2_stem_isolation.md)

---

### 2. Direct Pitch (`Hz`) & Chord Transcription Straight onto Pixels

Once a clean stem is isolated, can the same image generator read musical pitch and harmony **directly from an unlabeled grayscale spectrogram** — no y-axis ticks, no audio input, no MIDI?

<div align="center">
  <img src="assets/demo-pitch-chord.gif" alt="Direct pitch and chord annotation on isolated Million Days vocal and piano spectrograms" width="960" />
</div>

We audited the model's pixel-drawn annotations against **both published official song charts and 0.25 s high-resolution HPS/FFT ground truth** across three real songs ([`cases/03-direct-pitch-chord/`](cases/03-direct-pitch-chord/)):

| Stem Sample | Official Song & Key | Model Direct Pixel Annotation | 0.25 s FFT / Official Chart Audit |
| :--- | :--- | :--- | :--- |
| **Vocals** (*Million Days*, 12.31 s) | Sabai & Hoang — **C Maj / A Min** | 15 notes + Hz (`C4 263`, `D4 296`, `E4 330`, `B3 249`, `A3 220`) | **≤ 5 Hz error**; even caught the brief 0.25 s passing `A3 (223.4 Hz)` at 11.0 s; missed one short `E4` at 2.75 s |
| **Piano** (*Million Days*, 12.31 s) | Official loop: **`Am → F → C → G`** | `0.09s Am7 → 3.53s Fmaj7 → 6.98s Cmaj7 → 10.39s G7` | **4/4 root chords & exact onsets matched**; only `Am7` truly has a 7th — the last 3 chords had extra 7th suffixes added |
| **Vocals** (*Love Me Back*, 20.02 s) | RITUAL & Tove Styrke — **C# Maj** | `D#4 → C#4`, `B3 → G#3`, `C#4 → F4 → D#4 → C#4` | **~95% pitch accuracy** (`C#4 +0c`, `F4 -3c`, `B3 -14c`, `G#3 +8c` all verified); missed 1 semitone ornament (`F#4` at 18.5 s); dots placed on harmonics 3–4 |
| **Accompaniment** (*Holy Acoustic*, 12.00 s) | Justin Bieber — **F# Maj** (`F# → C#/F → D#m7 → B` ×2) | Bar 1: `F# / F#maj9 → C#/F → D#m9 → B`; Bar 2: 6 extra slash chords | **Nailed the signature `C#/F` bass inversion (`F2 = 87.5 Hz, +3c`)** in bar 1; hallucinated `G#7/C`, `D#7/G` where residual vocal bleed remained in bar 2 |

---

### 3. Anti-Memorization Blind Control: `137 / 423 / 1738 Hz` Pure Sine Waves

Wait — *those were famous songs. Could the model be recognizing patterns from musical priors or quantizing to 12-TET note names?*

To rule that out completely, we synthesized three **non-musical, off-pitch, harmonic-free pure sine waves** (`137.0 Hz`, `423.0 Hz`, `1738.0 Hz`), rendered them onto an **unlabeled** `3456 × 1152` linear `0–5502 Hz` spectrogram, and tested `gemini-nano-banana-3` with **`codeExecution` explicitly disabled** (`nocode`) vs enabled (`withcode`).

<div align="center">
  <img src="assets/demo-sine-control.gif" alt="Anti-memorization blind control on 137, 423, and 1738 Hz pure sine waves" width="960" />
</div>

| Segment | Synthesized Ground Truth | Closest Musical Note (Detuning) | Encoded PNG Pixel Centroid (`5502*(1 - y/1151)`) | **Vision-Only (`nocode`, 18.6 s)** | With Code Tool (`withcode`, 47.2 s) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `0.3–2.7 s` | **`137.0 Hz`** | C#3 (`-20 cents`) | `y = 1121.22` → `142.36 Hz` | **`139 Hz`** (`+2 Hz`, `0.7 px`) | **`140 Hz`** (`+3 Hz`) |
| `3.3–5.7 s` | **`423.0 Hz`** | G#4 (`+32 cents`) | `y = 1061.74` → `426.65 Hz` | **`426 Hz`** (`+3 Hz`, `0.1 px`) | **`426 Hz`** (`+3 Hz`) |
| `6.3–8.7 s` | **`1738.0 Hz`** | A6 (`-22 cents`) | `y = 786.35` → `1743.03 Hz` | **`1740 Hz`** (`+2 Hz`, `0.6 px`) | **`1740 Hz`** (`+2 Hz`) |

> **Sub-pixel smoking gun:** Resizing 512 STFT bins to 1152 px introduced a `+3.6 to +5.4 Hz` upward pixel-center shift relative to `5502*(1-y/1151)`. The model systematically read `+2 to +3 Hz` high on all three tones — tracking the **actual pixel centroid** (e.g., `426.65 Hz → 426 Hz`) to within **0.1–0.7 pixels** out of 1152 px height (`< 0.06%` full-scale error) without calling external Python code. Reproduce it yourself with [`scripts/sine_control_test.py`](scripts/sine_control_test.py).

---

### 4. Speech Denoising & Generative Sound Insertion

The same visual editing loop also handles speech restoration and generative sound insertion ([`cases/05-denoise-and-sound-insertion/`](cases/05-denoise-and-sound-insertion/)):

| Task | Model | Objective Metric | Result |
| :--- | :--- | :--- | :--- |
| **Speech White-Noise Removal** | Nano Banana 3 | Pause power `-12.3 dB → -44.0 dB`; **STOI `0.9188`**; speech magnitude cosine `0.9446` | Preserves clean speech formants while erasing broadband noise floor |
| **Generative Birdsong Insertion** | Nano Banana 3 | 5 distinct high-freq chirps (`5.9–7.4 kHz`); `80–4000 Hz` speech cosine `0.9996` | Paints 5 natural birdsongs into empty upper-frequency space without disturbing speech |

---

## The Spectral Press Workbench

This repository also includes **Spectral Press** ([`app/`](app/) · **[Try Online →](https://anionex.github.io/spectral-press/)**), a local-first browser spectrogram workstation built with React 19, Vite, Web Workers, and FFT.js for interactive spectrogram editing, region masking, and two-stage stem separation.

<div align="center">
  <img src="assets/hero-workbench.png" alt="Spectral Press multitrack spectrogram web workstation" width="960" />
</div>

See [`app/README.md`](app/README.md) for workbench architecture and usage details, or run locally:

```bash
git clone https://github.com/Anionex/spectral-press.git
cd spectral-press/app
npm ci && npm run dev
```

---

## Empirical Findings

Across 50+ controlled experiments, five engineering rules consistently separated clean results from broken ones:

```mermaid
flowchart LR
    A["Input Mix WAV"] --> B["Linear STFT<br/>0–5502 Hz · 22.05 kHz<br/>Hann 2048 · Hop 204"]
    B --> C["Stage 1: Image Model<br/>Semantic Color Map"]
    B -.->|"Dual-Image Reference"| D["Stage 2: Concurrent<br/>Grayscale Stem Isolation"]
    C --> D
    D --> E["Original Mix STFT Phase<br/>+ Generalized Wiener Mask (p=2)"]
    E --> F["Isolated Stem WAVs"]
    D -.->|"1-Shot Direct Readout"| G["Pitch (Hz) / Chord<br/>Pixel Annotation"]
```

1. **Frequency Ceiling Matters More Than Scale (`0–5502 Hz` Linear Wins)**: Pushing linear ceilings to `11025 Hz` or `22050 Hz` compresses the `0–5.5 kHz` musical core into 25–50% of vertical pixels, collapsing drums into thin vertical stripes (`-4 to -23 dB` kick loss) and causing harmonic mislabeling.
2. **Linear Beats Log/Mel for Drum Stability**: On identical inputs, logarithmic frequency axes improved OpenMIC classification F1 slightly (`18.87%` vs `12.77%`) but suffered catastrophic tail drum dropouts on repeated runs (`-72 dBFS` vs `-18 dBFS`).
3. **Dual-Image Reference > Single-Image Color-to-Gray**: Passing `[original_lossless_spectrogram, stage1_color_map]` in Stage 2 recovers weak decay tails (`+9–10 dB` raw stem fullness), pushes repeat-run consistency to `0.987–0.997`, and raises mix-sum correlation to `0.954–0.982`.
4. **Zero-Cost Generalized Wiener Mask Fixes Cross-Stem Duplication**: Independent Stage 2 generations can duplicate shared transients across stems. Applying $M_i(t,f) = \frac{S_i(t,f)^p}{\sum_j S_j(t,f)^p + \epsilon}$ (`p = 2`) with the original complex STFT phase eliminates duplicate energy at zero API cost while preserving mix reconstruction.
5. **JPEG Default Beats High-Thinking PNG on Transients**: Across blinded listening comparisons, native `3456 × 1152` 2K JPEG + default thinking preserved finger-snap/drum transients better than forced PNG + High thinking.

---

## Reproduce

All Python reference utilities live in [`scripts/`](scripts/) (`numpy`, `scipy`, `pillow`, `requests`):

```bash
# 1. Render any WAV to the standard 3456 x 1152 linear 0-5502 Hz spectrogram
python scripts/render_spectrogram.py input.wav mix_spec.png

# 2. Reconstruct isolated stems with original mix STFT phase + Wiener p=2 mask
python scripts/reconstruct_wiener.py \
  --mix input.wav \
  --stems piano.png vocals.png drums.png \
  --out ./reconstructed \
  --mode wiener2

# 3. Run the 137 / 423 / 1738 Hz pure sine-wave anti-memorization control
python scripts/sine_control_test.py --out ./sine_test
# Add --call-api (with GEMINI_API_KEY set) to reproduce the vision-only readout
```

### Repository Layout

```text
spectral-press/
├── app/                 # Spectral Press browser spectrogram workstation (see app/README.md)
├── assets/              # README showcase GIFs & workbench screenshot
├── cases/               # Curated experiment outputs, spectrograms, ground-truth JSON & control WAV
├── prompts/             # Ready-to-use Stage 1, Stage 2 & direct pitch/chord prompt templates
└── scripts/             # Standalone Python STFT renderer, Wiener decoder & sine-control benchmark
```

---

## Honest Boundaries & Limitations

- **Not every stem is 1-shot**: While most stems succeed in a single Stage 2 pass, heavily overlapping piano tracks used **at most 1 extra reference-guided image edit** (passing the clip's own extracted vocal spectrogram to erase residual vocal bleed). Case 03 pitch/chord readouts and Case 04 sine-wave measurements are strictly **1-shot**.
- **Phase comes from the original mix (for separation)**: Spectrogram magnitude images carry no phase; stem separation borrows the original mix's STFT phase plus lightweight procedural DSP (no neural audio models). Pure generative edits (such as birdsongs) use Griffin–Lim.
- **Blind instrument-count discovery is still noisy**: Without telling the model the ensemble, 4/5 blind runs on 2-stem *Million Days* over-split piano attacks into drums and left-hand bass into a separate bass track.
- **Bleed triggers chord hallucinations**: When an accompaniment stem retains vocal vibrato bleed (*Holy* bar 2), direct chord annotation over-segments and invents out-of-key slash chords (`G#7/C`, `D#7/G`). Clean separation is a prerequisite for clean transcription.
- **Bandwidth cap**: Standard `0–5502 Hz` spectrograms focus on musical fundamentals and mid-range harmonics and intentionally discard ultra-high air above `5.5 kHz`.

---

## License

Released under the [MIT License](LICENSE). Commercial song clips referenced in case studies are short analytical spectrogram visualizations only; full commercial recordings are not redistributed.

---

<div align="center">

<br />

### ~~*Are Image Generators Generalist Audio Learners?*~~

<br />

</div>
