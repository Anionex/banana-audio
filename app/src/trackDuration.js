import { wideWidth, wideHeight } from "./wideSpectrum.js";
import { imgLoad } from "./lib";

function imageSlice(image, x, width, fill) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("当前浏览器无法创建这么大的频谱图");
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, canvas.height);
    ctx.clearRect(0, 0, Math.min(width, image.naturalWidth), canvas.height);
  }
  ctx.drawImage(image, -x, 0);
  const url = canvas.toDataURL("image/png");
  if (url === "data:,") throw Error("频谱图超出浏览器支持的尺寸");
  return url;
}

// Older sessions did not record whether a data URL came from a file.
export function hasImageTiming(track) {
  return track.importType === "image" || (!track.importType && !track.defaultName &&
    !track.prompt && !track.previous && track.image?.startsWith("data:image/") &&
    // Legacy audio imports were encoded at Nyquist, while raw images defaulted to 8 kHz.
    (track.opts.freq !== 11025 || filenameDuration(track.name) !== ""));
}

function intactSource(track) {
  const parts = track.segments;
  if (!track.previous && parts?.length === 1) {
    const [part] = parts;
    if (part.start === 0 && part.end === part.duration && part.end < track.opts.dur)
      return part;
  }
}

export function spectrumDuration(track) {
  return intactSource(track)?.duration ?? track.opts.dur;
}

export function retimeSpectrum(track, duration) {
  const original = spectrumDuration(track);
  if (duration === original) return {};
  const source = intactSource(track);
  if (source) return { image: source.image, segments: null, selection: null };
  const ratio = duration / original;
  const scale = parts => parts?.map(part => ({ ...part, start: part.start * ratio,
    end: part.end * ratio, duration: part.duration * ratio }));
  return { segments: scale(track.segments), previousSegments: scale(track.previousSegments) };
}

export function filenameDuration(name) {
  const matches = [...name.matchAll(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(?:秒|seconds?\b|secs?\b|s\b)/gi)];
  const value = Number(matches.at(-1)?.[1]);
  return value >= 0.25 && value <= 60 ? value : "";
}

export async function resizeTrack(track, opts) {
  const original = track.opts.dur;
  if (opts.dur === original) return {};
  // Give an empty track an editable canvas as soon as it gains time.
  if (!track.image && opts.dur > original) {
    const canvas = document.createElement("canvas");
    canvas.width = opts.fftSize ? wideWidth : Math.max(1, Math.round(opts.dur * 150));
    canvas.height = opts.fftSize ? wideHeight : 512;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = opts.invert ? "#fff" : "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return { image: canvas.toDataURL("image/png"), segments: [], selection: null };
  }
  async function resize(image, segments) {
    if (!image) return { image, segments: null };
    const source = await imgLoad(image);
    const width = Math.max(1, Math.round(source.naturalWidth * opts.dur / original));
    const parts = segments ?? [{ start: 0, end: original, image, duration: original }];
    return {
      image: imageSlice(source, 0, width, opts.invert ? "#fff" : "#000"),
      segments: parts.filter(part => part.start < opts.dur)
        .map(part => part.end > opts.dur ? { ...part, end: opts.dur } : part),
    };
  }
  const [current, previous] = await Promise.all([
    resize(track.image, track.segments),
    resize(track.previous, track.previousSegments),
  ]);
  return {
    image: current.image, segments: current.segments,
    previous: previous.image, previousSegments: previous.segments,
    selection: null,
  };
}

// Keep earlier audio rendered from its original image and duration. A missing
// interval is digital silence until a masked generation writes into it.
export async function editedSegments(parts, selection, result, duration) {
  if (!parts || !selection) return null;
  const source = await imgLoad(result);
  const toX = t => Math.round(t / duration * source.naturalWidth);
  const left = Math.floor(selection.x * source.naturalWidth);
  const right = Math.ceil(selection.right * source.naturalWidth);
  const intervals = [];
  let cursor = 0;
  for (const part of parts) {
    if (part.start > cursor) intervals.push({ start: cursor, end: part.start });
    intervals.push(part);
    cursor = part.end;
  }
  if (cursor < duration) intervals.push({ start: cursor, end: duration });
  return intervals.flatMap(part => {
    const x = toX(part.start), end = toX(part.end);
    if (end <= left || x >= right || end <= x) return part.image ? [part] : [];
    // In a silent gap only synthesize the selected time range.
    const first = part.image ? x : Math.max(x, left);
    const last = part.image ? end : Math.min(end, right);
    const startTime = first === x ? part.start : first / source.naturalWidth * duration;
    const endTime = last === end ? part.end : last / source.naturalWidth * duration;
    return [{ start: startTime, end: endTime, duration: endTime - startTime,
      image: imageSlice(source, first, last - first) }];
  });
}
