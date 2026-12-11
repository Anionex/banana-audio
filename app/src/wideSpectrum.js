// Shared calibration for new audio and empty tracks. Saved tracks keep their own options.
export const wideProfile = {
  freq: 5502, db: 67, fftSize: 2048, hop: 204, scale: "linear", invert: false,
};
export const wideWidth = 3456, wideHeight = 1152;

// Match scipy.signal.resample_poly(x, 1, 2) for 44.1 kHz WAVs.
// Symmetric Kaiser FIR, 41 taps, beta 5. Even offsets except the center are zero.
const taps = [0.3167003456803007, -0.10093019739773382, 0.055288283911857014,
  -0.03434017988174492, 0.02202312057407461, -0.013989973238435148,
  0.008556559002481404, -0.004894834339287571, 0.0025089668121477146,
  -0.0010514587726751215];
export function halfRate(input) {
  const output = new Float64Array(Math.ceil(input.length / 2));
  for (let i = 0; i < input.length; i += 2) {
    let sum = input[i] * 0.5002587352980301;
    for (let j = 0; j < taps.length; j++) {
      const offset = 2 * j + 1;
      sum += taps[j] * ((input[i - offset] || 0) + (input[i + offset] || 0));
    }
    output[i / 2] = sum;
  }
  return output;
}

// Pixel-centered bilinear resampling, including a widened filter on reduction.
// Round after each axis as in the reference Pillow grayscale resize.
function resizeRows(input, width, rows, target) {
  const out = new Uint8Array(target * rows);
  const scale = width / target, radius = Math.max(1, scale);
  for (let x = 0; x < target; x++) {
    const center = (x + .5) * scale - .5;
    const start = Math.max(0, Math.ceil(center - radius));
    const stop = Math.min(width - 1, Math.floor(center + radius));
    const weights = [];
    let total = 0;
    for (let j = start; j <= stop; j++) {
      const weight = 1 - Math.abs(j - center) / radius;
      weights.push(weight);
      total += weight;
    }
    // Pillow uses 22 fractional bits for 8-bit filter coefficients.
    const unit = 1 << 22;
    for (let j = 0; j < weights.length; j++) weights[j] = Math.round(weights[j] * unit / total);
    for (let row = 0; row < rows; row++) {
      let sum = 0;
      for (let j = start; j <= stop; j++)
        sum += weights[j - start] * input[row * width + j];
      out[x * rows + row] = Math.round(sum / unit); // transpose for next pass
    }
  }
  return out;
}

export function wideRaster(channels, frames, fft, win) {
  const bins = 512, n = win.length, frame = new Float64Array(n);
  const z = fft.createComplexArray(), power = new Float64Array(bins);
  const gray = new Uint8Array(frames * bins);
  for (let t = 0; t < frames; t++) {
    const start = t * wideProfile.hop - n / 2;
    power.fill(0);
    for (const channel of channels) {
      for (let i = 0; i < n; i++) frame[i] = (channel[start + i] || 0) * win[i];
      fft.realTransform(z, frame);
      for (let k = 0; k < bins; k++) power[k] += z[2*k] ** 2 + z[2*k+1] ** 2;
    }
    for (let k = 0; k < bins; k++) {
      const amplitude = Math.sqrt(power[k] / channels.length) / (n / 2);
      const value = (20 * Math.log10(amplitude + 1e-10) + 88) * 255 / wideProfile.db;
      gray[(bins - 1 - k) * frames + t] = Math.max(0, Math.min(255, value));
    }
  }
  const columns = resizeRows(gray, frames, bins, wideWidth);
  const pixels = resizeRows(columns, bins, wideWidth, wideHeight);
  const im = new Uint8ClampedArray(pixels.length * 4);
  for (let i = 0; i < pixels.length; i++) {
    im[4*i] = im[4*i+1] = im[4*i+2] = pixels[i];
    im[4*i+3] = 255;
  }
  return { im, w: wideWidth, h: wideHeight };
}
