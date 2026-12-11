"""Render any audio WAV file to a linear 0-5502 Hz grayscale spectrogram PNG
matching the Spectral Press experimental standard (22.05 kHz, Hann 2048, hop 204,
512 linear bins, -88..-21 dB, 3456 x 1152 native 3:1 canvas).
"""

import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import signal
from scipy.io import wavfile

SR = 22050
N_FFT = 2048
HOP = 204
N_BINS = 512
DB_MIN = -88.0
DB_MAX = -21.0


def load_mono_22k(wav_path: Path) -> np.ndarray:
    sr, x = wavfile.read(wav_path)
    if x.dtype == np.int16:
        y = x.astype(np.float64) / 32768.0
    elif x.dtype == np.int32:
        y = x.astype(np.float64) / (2 ** 31)
    else:
        y = x.astype(np.float64)
    if y.ndim > 1:
        y = y.mean(axis=1)
    if sr != SR:
        g = np.gcd(sr, SR)
        y = signal.resample_poly(y, SR // g, sr // g)
    return y


def wav_to_spectrogram(wav_path: Path, out_png: Path, width: int = 3456, height: int = 1152) -> None:
    y = load_mono_22k(wav_path)
    win = np.hanning(N_FFT)
    win_sum = np.sum(win)
    n_frames = 1 + max(0, (len(y) - N_FFT) // HOP)
    mag = np.zeros((N_BINS, n_frames), dtype=np.float64)
    for fi in range(n_frames):
        s = fi * HOP
        frame = y[s:s + N_FFT] * win
        spec = np.abs(np.fft.rfft(frame)) / (win_sum * 0.5)
        mag[:, fi] = spec[:N_BINS]

    db = 20.0 * np.log10(np.maximum(mag, 1e-12))
    norm = np.clip((db - DB_MIN) / (DB_MAX - DB_MIN), 0.0, 1.0)
    gray = np.round(norm[::-1, :] * 255.0).astype(np.uint8)  # top = 5502 Hz, bottom = 0 Hz
    im = Image.fromarray(gray, mode='L').resize((width, height), Image.Resampling.BICUBIC)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_png)
    dur_s = len(y) / SR
    f_max = (N_BINS - 1) * SR / N_FFT
    print(f'Rendered {out_png} ({width}x{height}) | duration={dur_s:.2f}s | 0..{f_max:.2f} Hz linear')


def main() -> None:
    ap = argparse.ArgumentParser(description='Render linear 0-5502 Hz grayscale spectrogram PNG.')
    ap.add_argument('input_wav', type=Path)
    ap.add_argument('output_png', type=Path)
    ap.add_argument('--width', type=int, default=3456)
    ap.add_argument('--height', type=int, default=1152)
    args = ap.parse_args()
    wav_to_spectrogram(args.input_wav, args.output_png, args.width, args.height)


if __name__ == '__main__':
    main()
