import { halfRate, wideProfile } from "./wideSpectrum.js";
import { defaults, presets, wav } from "./lib";
import { readSpectrumRaster } from "./spectrumRaster";

export function runWorker(payload, signal, transfer = []) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted)
      return reject(new DOMException("已取消", "AbortError"));
    const worker = new Worker(new URL("./dsp.worker.js", import.meta.url), {
      type: "module",
    });
    function finish(fn, value) {
      signal?.removeEventListener("abort", cancel);
      worker.terminate();
      fn(value);
    }
    function cancel() {
      finish(reject, new DOMException("已取消", "AbortError"));
    }
    signal?.addEventListener("abort", cancel, { once: true });
    worker.onerror = (e) => finish(reject, Error(e.message || "音频处理失败"));
    worker.onmessage = ({ data }) => {
      if (data.error) finish(reject, Error(data.error));
      else if (data.pcm || data.im) finish(resolve, data);
    };
    worker.postMessage(payload, transfer);
  });
}

const cache = new Map();
export async function renderTrack(track, signal) {
  const src =
    track.audition === "before" && track.previous
      ? track.previous
      : track.image;
  const segments = track.audition === "before" && track.previous
    ? track.previousSegments : track.segments;
  let versions = cache.get(track.id);
  if (!versions) {
    versions = { before: [], after: [] };
    cache.set(track.id, versions);
  }
  const entries = track.audition === "before" && track.previous ? versions.before : versions.after;
  entries.length = segments ? segments.length : 1;
  if (segments) {
    const pcm = new Float32Array(Math.round(track.opts.dur * 22050));
    for (const [index, part] of segments.entries()) {
      const start = Math.round(part.start * 22050);
      const end = Math.min(pcm.length, Math.round(part.end * 22050));
      const samples = await renderImage(part.image, { ...track.opts, dur: part.duration },
        track.band, entries, index, signal, track.recording, track.phasePcm);
      pcm.set(samples.subarray(0, end - start), start);
    }
    return pcm;
  }
  return renderImage(src, track.opts, track.band, entries, 0, signal, track.recording, track.phasePcm);
}
async function sourcePcm(src, opts, signal, recording, phasePcm) {
  if (recording?.image === src && recording.pcm.length === Math.round(opts.dur * 22050) &&
      opts.scale === "linear" && !opts.invert &&
      (opts.fftSize ? opts.freq === wideProfile.freq && opts.db === wideProfile.db
                    : opts.freq === 11025 && opts.db === 72))
    return recording.pcm;
  const preset = presets.find(p => p.audio && p.img === src);
  if (preset && opts.dur === preset.dur && opts.freq === preset.freq &&
      opts.scale === defaults.scale && opts.db === defaults.db && !opts.invert) {
    const response = await fetch(preset.audio, { signal });
    if (!response.ok) throw Error("音频处理失败");
    const context = new OfflineAudioContext(1, 1, 22050);
    const audio = await context.decodeAudioData(await response.arrayBuffer());
    signal?.throwIfAborted();
    return audio.getChannelData(0);
  }
  const { pixels, w, h } = await readSpectrumRaster(src, opts);
  if (phasePcm && phasePcm.length === Math.round(opts.dur * 22050) &&
      opts.fftSize === 2048 && opts.hop === 204 && opts.scale === "linear" && !opts.invert) {
    const { pcm } = await runWorker(
      { op: "phaseMask", pixels, w, h, opts, phasePcm },
      signal,
      [pixels.buffer],
    );
    return pcm;
  }
  const { pcm } = await runWorker(
    { pixels, w, h, opts },
    signal,
    [pixels.buffer],
  );
  return pcm;
}

async function renderImage(src, opts, bounds, entries, index, signal, recording, phasePcm) {
  const settings = JSON.stringify(opts);
  let entry = entries[index];
  if (!entry || entry.image !== src || entry.settings !== settings) {
    const pcm = await sourcePcm(src, opts, signal, recording, phasePcm);
    entry = { image: src, settings, pcm };
    entries[index] = entry;
  }
  const [low, high] = bounds;
  if (low === 0 && high >= opts.freq) return entry.pcm;
  const band = low + "-" + high;
  if (entry.band !== band) {
    const { pcm } = await runWorker(
      { op: "band", pcm: entry.pcm, low, high, opts },
      signal,
    );
    entry.band = band;
    entry.filtered = pcm;
  }
  return entry.filtered;
}
export function forgetTrack(id) {
  cache.delete(id);
}
// WAV files may contain JUNK or metadata chunks before the format chunk.
function wavRate(bytes) {
  const view = new DataView(bytes);
  if (bytes.byteLength < 12 || view.getUint32(0) !== 0x52494646 ||
      view.getUint32(8) !== 0x57415645) return;
  for (let i = 12; i + 8 <= bytes.byteLength;) {
    const size = view.getUint32(i + 4, true);
    if (i + 8 + size > bytes.byteLength) return;
    if (view.getUint32(i) === 0x666d7420 && size >= 8) return view.getUint32(i + 12, true);
    i += 8 + size + (size % 2);
  }
}

export async function audioImage(file, signal) {
  const bytes = await file.arrayBuffer();
  const halve = wavRate(bytes) === 44100;
  const decoder = new OfflineAudioContext(1, 1, halve ? 44100 : 22050);
  const decoded = await decoder.decodeAudioData(bytes);
  if (decoded.duration < 0.25 || decoded.duration > 60)
    throw Error("请导入 0.25–60 秒音频");
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => {
    const samples = decoded.getChannelData(i);
    return halve ? halfRate(samples) : samples;
  });
  const pcm = channels.length === 1 ? Float32Array.from(channels[0]) : mixSamples(channels);
  const dur = pcm.length / 22050, freq = wideProfile.freq;
  const { im, w, h } = await runWorker(
    { op: "encode", channels, opts: { ...wideProfile, dur } },
    signal,
  );
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d").putImageData(new ImageData(im, w, h), 0, 0);
  const img = canvas.toDataURL();
  return { img, dur, freq, profile: wideProfile, recording: { image: img, pcm } };
}
export function downloadFile(url, name) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
}
export function downloadWav(pcm, name) {
  const url = URL.createObjectURL(wav(pcm));
  downloadFile(url, name + ".wav");
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function mixSamples(buffers) {
  const mixed = new Float32Array(Math.max(...buffers.map((b) => b.length)));
  for (const buffer of buffers)
    for (let i = 0; i < buffer.length; i++)
      mixed[i] += buffer[i] / buffers.length;
  return mixed;
}
