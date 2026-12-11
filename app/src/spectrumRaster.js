import { canvasFor } from "./lib.js";

// Canvas ImageData is straight-alpha sRGB. Use the existing Rec. 709 luma
// weights on the encoded bytes, so an opaque gray pixel keeps its exact value.
export function lumaPlane(rgba, invert = false) {
  const pixels = new Uint8Array(rgba.length / 4);
  const silence = invert ? 255 : 0;
  for (let i = 0, j = 0; i < pixels.length; i++, j += 4) {
    const light = .2126 * rgba[j] + .7152 * rgba[j + 1] + .0722 * rgba[j + 2];
    const alpha = rgba[j + 3];
    pixels[i] = Math.round(alpha === 255 ? light : silence + (light - silence) * (alpha / 255));
  }
  return pixels;
}

// Playback and the grayscale export must use the same decoder resolution and
// alpha treatment. The track itself continues to store the unmodified color image.
export async function readSpectrumRaster(src, opts) {
  const [mw, mh] = opts.fftSize ? [8192, 2048] : [2048, 1024];
  const canvas = await canvasFor(src, mw, mh, null);
  const ctx = canvas.getContext("2d");
  const { width: w, height: h } = canvas;
  return { w, h, pixels: lumaPlane(ctx.getImageData(0, 0, w, h).data, opts.invert) };
}

export async function grayscaleSpectrumPng(src, opts) {
  const { pixels, w, h } = await readSpectrumRaster(src, opts);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(w, h);
  for (let i = 0, j = 0; i < pixels.length; i++, j += 4) {
    image.data[j] = image.data[j + 1] = image.data[j + 2] = pixels[i];
    image.data[j + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
}
