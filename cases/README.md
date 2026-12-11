# Curated Experimental Cases

Each folder contains the exact spectrogram images and ground-truth metrics featured in the README:

- **`01-stem-separation-love-me-back/`** — 3-stem separation (*Piano*, *Vocals*, *Drums & Percussion*) on a 20.02 s pop mix (`0–5502 Hz` linear).
- **`02-stem-separation-million-day/`** — 2-stem dual-image guided separation (*Vocals*, *Piano*) + 1 reference-guided vocal-bleed cleanup pass on piano (`12.31 s`).
- **`03-direct-pitch-chord/`** — 1-shot pixel-level pitch (`Hz`) & chord symbol annotations on isolated *Million Days* vocals/piano and *Holy (Acoustic)* accompaniment.
- **`04-sine-wave-control/`** — Synthetic anti-memorization control (`137 / 423 / 1738 Hz` pure off-pitch sine waves): includes source `sine_137_423_1738.wav`, unlabeled `input.png`, `ground_truth.json`, and both `nocode` (`139 / 426 / 1740 Hz`) & `withcode` (`140 / 426 / 1740 Hz`) outputs.
- **`05-denoise-and-sound-insertion/`** — Speech white-noise removal (`STOI 0.9188`), serial 5-birdsong insertion (`80–4000 Hz` speech cosine `0.9996`), and quantitative metrics JSON.
