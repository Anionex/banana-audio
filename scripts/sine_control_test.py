"""Reproducible anti-memorization control experiment:
Synthesize three non-musical, harmonic-free pure sine waves (137 Hz, 423 Hz, 1738 Hz),
render an unlabeled 3456 x 1152 linear 0-5502 Hz grayscale spectrogram, and compute
the exact pixel-centroid encoded frequencies.

Optionally query Gemini's image-generation endpoint when GEMINI_API_KEY is set
and --call-api is passed.
"""

import argparse
import base64
import io
import json
import os
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.io import wavfile

SR = 22050
N_FFT = 2048
HOP = 204
N_BINS = 512
F_MAX = (N_BINS - 1) * SR / N_FFT  # 5501.7334 Hz
DB_MIN = -88.0
DB_MAX = -21.0
DUR_S = 9.0

SEGMENTS = [
    (0.3, 2.7, 137.0),
    (3.3, 5.7, 423.0),
    (6.3, 8.7, 1738.0),
]


def synthesize_and_render(out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    n_samples = int(round(DUR_S * SR))
    y = np.zeros(n_samples, dtype=np.float64)
    for t0, t1, freq in SEGMENTS:
        i0, i1 = int(round(t0 * SR)), int(round(t1 * SR))
        t = np.arange(i1 - i0) / SR
        env = np.ones_like(t)
        fade = int(0.03 * SR)
        env[:fade] = np.linspace(0.0, 1.0, fade)
        env[-fade:] = np.linspace(1.0, 0.0, fade)
        y[i0:i1] += 0.65 * env * np.sin(2.0 * np.pi * freq * t)

    wav_path = out_dir / 'sine_137_423_1738.wav'
    wavfile.write(wav_path, SR, (np.clip(y, -1.0, 1.0) * 32767.0).astype(np.int16))

    win = np.hanning(N_FFT)
    win_sum = np.sum(win)
    n_frames = 1 + (len(y) - N_FFT) // HOP
    mag = np.zeros((N_BINS, n_frames), dtype=np.float64)
    for fi in range(n_frames):
        s = fi * HOP
        spec = np.abs(np.fft.rfft(y[s:s + N_FFT] * win)) / (win_sum * 0.5)
        mag[:, fi] = spec[:N_BINS]

    db = 20.0 * np.log10(np.maximum(mag, 1e-12))
    norm = np.clip((db - DB_MIN) / (DB_MAX - DB_MIN), 0.0, 1.0)
    gray = np.round(norm[::-1, :] * 255.0).astype(np.uint8)
    im = Image.fromarray(gray, mode='L').resize((3456, 1152), Image.Resampling.BICUBIC)
    png_path = out_dir / 'input.png'
    im.save(png_path)

    arr = np.asarray(im, dtype=np.float64)
    checks = []
    for t0, t1, freq in SEGMENTS:
        x0, x1 = int((t0 + 0.3) / DUR_S * 3456), int((t1 - 0.3) / DUR_S * 3456)
        prof = arr[:, x0:x1].mean(axis=1)
        py = int(np.argmax(prof))
        lo, hi = max(0, py - 25), min(1152, py + 26)
        ys = np.arange(lo, hi)
        w = np.maximum(prof[lo:hi] - 10.0, 0.0)
        yc = float(np.sum(ys * w) / np.sum(w))
        checks.append({
            'target_hz': freq,
            't_range_s': [t0, t1],
            'centroid_y': round(yc, 2),
            'encoded_hz_from_pixels': round(F_MAX * (1.0 - yc / 1151.0), 2),
        })
    (out_dir / 'ground_truth.json').write_text(json.dumps(checks, indent=2))
    print('Generated sine-wave control:', json.dumps(checks))
    return png_path


def call_gemini(png_path: Path, out_dir: Path, model: str, base_url: str, enable_code: bool) -> None:
    import requests

    api_key = os.environ.get('GEMINI_API_KEY')
    if not api_key:
        raise RuntimeError('Set GEMINI_API_KEY in environment to run --call-api')
    prompt = (
        'This is a 9.00-second grayscale spectrogram (3456 x 1152 pixels) containing three sequential pure sine waves (no harmonics). '
        'Time runs linearly left to right (0 to 9.00 s); frequency runs linearly from 0 Hz at the bottom (y=1151) to 5502 Hz at the top (y=0). '
        'Read the exact frequency in Hz of each of the three horizontal sine-wave lines directly from its vertical position. '
        'Annotate each tone directly on the spectrogram right next to or just above its horizontal line using crisp, legible bright gold labels '
        'showing the exact frequency in Hz (e.g., "XXX Hz") with a small pointer arrow/tick, without obscuring the line itself.'
    )
    req = {
        'contents': [{
            'role': 'user',
            'parts': [
                {'text': prompt},
                {'inlineData': {'mimeType': 'image/png', 'data': base64.b64encode(png_path.read_bytes()).decode()}},
            ],
        }],
        'generationConfig': {
            'responseModalities': ['TEXT', 'IMAGE'],
            'imageConfig': {'imageSize': '2K'},
        },
    }
    if enable_code:
        req['tools'] = [{'codeExecution': {}}]
    url = f'{base_url.rstrip("/")}/models/{model}:generateContent'
    r = requests.post(url, headers={'x-goog-api-key': api_key}, json=req, timeout=300)
    r.raise_for_status()
    parts = r.json()['candidates'][0]['content']['parts']
    imgs = [p['inlineData'] for p in parts if 'inlineData' in p and not p.get('thought')]
    im = Image.open(io.BytesIO(base64.b64decode(imgs[-1]['data'])))
    out_png = out_dir / ('annotated_withcode.png' if enable_code else 'annotated_nocode.png')
    im.save(out_png)
    print(f'Saved model annotation to {out_png} ({im.size})')


def main() -> None:
    ap = argparse.ArgumentParser(description='137 / 423 / 1738 Hz pure sine-wave control benchmark.')
    ap.add_argument('--out', type=Path, default=Path('sine_control_out'))
    ap.add_argument('--call-api', action='store_true')
    ap.add_argument('--enable-code-tool', action='store_true')
    ap.add_argument('--model', default='gemini-nano-banana-3')
    ap.add_argument('--base-url', default='https://generativelanguage.googleapis.com/v1beta')
    args = ap.parse_args()
    png = synthesize_and_render(args.out)
    if args.call_api:
        call_gemini(png, args.out, args.model, args.base_url, args.enable_code_tool)


if __name__ == '__main__':
    main()
