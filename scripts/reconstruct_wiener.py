"""Reconstruct isolated stem WAVs from image-generated grayscale spectrograms
using the original mix STFT phase + Generalized Wiener Mask normalization
(no neural audio separator required).

Modes:
  - direct : Direct mask (uses each stem's generated linear magnitude ratio)
  - norm   : Mask normalization (Wiener p=1)
  - wiener2: Generalized Wiener Mask (p=2) — crisp separation, preserves mix sum
  - wiener4: Generalized Wiener Mask (p=4) — stronger stem dominance
  - cap1   : Only normalize time-frequency cells where sum_j(g_j) > 1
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


def stft_complex(y: np.ndarray) -> np.ndarray:
    win = np.hanning(N_FFT)
    n_frames = 1 + max(0, (len(y) - N_FFT) // HOP)
    Z = np.zeros((N_FFT // 2 + 1, n_frames), dtype=np.complex128)
    for fi in range(n_frames):
        s = fi * HOP
        Z[:, fi] = np.fft.rfft(y[s:s + N_FFT] * win)
    return Z


def istft_ola(Z: np.ndarray, n_samples: int) -> np.ndarray:
    win = np.hanning(N_FFT)
    out = np.zeros(n_samples, dtype=np.float64)
    wsum = np.zeros(n_samples, dtype=np.float64)
    for fi in range(Z.shape[1]):
        s = fi * HOP
        frame = np.fft.irfft(Z[:, fi], n=N_FFT) * win
        end = min(n_samples, s + N_FFT)
        out[s:end] += frame[:end - s]
        wsum[s:end] += win[:end - s] ** 2
    return out / np.maximum(wsum, 1e-8)


def image_to_linear_mag(img_path: Path, n_frames: int) -> np.ndarray:
    im = Image.open(img_path).convert('L').resize((n_frames, N_BINS), Image.Resampling.BICUBIC)
    norm = np.asarray(im, dtype=np.float64)[::-1, :] / 255.0
    db = DB_MIN + norm * (DB_MAX - DB_MIN)
    mag = 10.0 ** (db / 20.0)
    # Mute pure black pixels (< 2/255)
    mag[norm < (2.0 / 255.0)] = 0.0
    return mag


def reconstruct(mix_wav: Path, stem_imgs: list[Path], out_dir: Path, mode: str = 'wiener2') -> None:
    y = load_mono_22k(mix_wav)
    Z_mix = stft_complex(y)
    n_frames = Z_mix.shape[1]
    mix_mag = np.abs(Z_mix[:N_BINS, :])
    eps = 1e-10

    raw_mags = [image_to_linear_mag(p, n_frames) for p in stem_imgs]
    # Soft gain estimates relative to mix magnitude
    gains = [np.clip(m / (mix_mag + eps), 0.0, 1.5) for m in raw_mags]

    if mode == 'direct':
        masks = [np.clip(g, 0.0, 1.0) for g in gains]
    elif mode in ('norm', 'wiener2', 'wiener4'):
        p = {'norm': 1.0, 'wiener2': 2.0, 'wiener4': 4.0}[mode]
        gp = [np.power(np.maximum(g, 0.0), p) for g in gains]
        denom = np.sum(gp, axis=0) + eps
        active = np.sum(gains, axis=0) > 1e-4
        masks = [np.where(active, g_i / denom, 0.0) for g_i in gp]
    elif mode == 'cap1':
        s = np.sum(gains, axis=0)
        scale = np.where(s > 1.0, 1.0 / (s + eps), 1.0)
        masks = [g * scale for g in gains]
    else:
        raise ValueError(f'Unknown mode: {mode}')

    out_dir.mkdir(parents=True, exist_ok=True)
    for stem_path, mask in zip(stem_imgs, masks):
        Z_stem = np.zeros_like(Z_mix)
        Z_stem[:N_BINS, :] = Z_mix[:N_BINS, :] * mask
        y_stem = istft_ola(Z_stem, len(y))
        out_wav = out_dir / f'{stem_path.stem}_{mode}.wav'
        wavfile.write(out_wav, SR, np.clip(y_stem, -1.0, 1.0).astype(np.float32))
        print(f'Wrote {out_wav}')


def main() -> None:
    ap = argparse.ArgumentParser(description='Reconstruct stems with original mix phase + Generalized Wiener Mask.')
    ap.add_argument('--mix', type=Path, required=True, help='Original mix WAV')
    ap.add_argument('--stems', type=Path, nargs='+', required=True, help='Generated grayscale stem PNG/JPG files')
    ap.add_argument('--out', type=Path, required=True, help='Output directory')
    ap.add_argument('--mode', choices=['direct', 'norm', 'wiener2', 'wiener4', 'cap1'], default='wiener2')
    args = ap.parse_args()
    reconstruct(args.mix, args.stems, args.out, args.mode)


if __name__ == '__main__':
    main()
